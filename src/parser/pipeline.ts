/**
 * Orchestrates ZIP streaming -> XML scan -> dedup -> analytics.
 * Runs inside the Web Worker, and directly in unit tests (no DOM needed).
 */
import { Unzip, UnzipInflate, UnzipPassThrough } from 'fflate';
import { SCHEMA_VERSION, type AuditReport, type WrappedData, type YearAudit } from '../types/health';
import { HealthXmlScanner, isCandidateXmlEntry, isIgnoredClinicalEntry, type RawActivitySummary, type RawWorkout } from './streaming-xml';
import { addQuantity, dedupeWorkouts, indexActivitySummaries, newQuantityStore, summarizeSources } from './dedup';
import { buildAnnualSummaries } from './analytics';

export type Phase = 'unzip' | 'scan' | 'dedup' | 'analytics';

export interface Progress {
  phase: Phase;
  /** 0-100 of input bytes read */
  percent: number;
  bytesRead: number;
  totalBytes: number;
  recordsScanned: number;
  workoutsFound: number;
}

export type ErrorCode = 'wrong-type' | 'empty-zip' | 'corrupt-zip' | 'no-health-xml' | 'no-workouts' | 'worker-failed';

export class ParseError extends Error {
  constructor(public readonly code: ErrorCode) {
    super(code);
  }
}

export interface ParseOptions {
  fileName: string;
  onProgress?: (p: Progress) => void;
  signal?: { aborted: boolean };
}

class Collector {
  workouts: RawWorkout[] = [];
  activity: RawActivitySummary[] = [];
  steps = newQuantityStore();
  distance = newQuantityStore();
  exportDate: string | null = null;
  scanner: HealthXmlScanner;
  constructor() {
    this.scanner = new HealthXmlScanner({
      onWorkout: (w) => this.workouts.push(w),
      onActivitySummary: (a) => this.activity.push(a),
      onSteps: (q) => addQuantity(this.steps, q),
      onDistance: (q) => addQuantity(this.distance, q),
      onExportDate: (v) => { this.exportDate = v; },
    });
  }
}

function checkAbort(o: ParseOptions) {
  if (o.signal?.aborted) throw new ParseError('worker-failed');
}

const yieldToLoop = () => new Promise<void>((r) => setTimeout(r, 0));

// 256 KB keeps peak memory low on iOS Safari (blob.stream() can return the whole
// 45+ MB archive in a single chunk, stalling progress at 0% and spiking RAM).
const READ_CHUNK = 256 * 1024;
const PROGRESS_BYTES = 512 * 1024;
const PROGRESS_MS = 120;

async function* readBlobChunks(blob: Blob, o: ParseOptions): AsyncGenerator<Uint8Array> {
  for (let offset = 0; offset < blob.size; offset += READ_CHUNK) {
    checkAbort(o);
    const ab = await blob.slice(offset, Math.min(blob.size, offset + READ_CHUNK)).arrayBuffer();
    yield new Uint8Array(ab);
  }
}

/** Parses a .zip Blob by streaming its bytes. */
export async function parseZipBlob(blob: Blob, o: ParseOptions): Promise<WrappedData> {
  const total = blob.size;
  if (total === 0) throw new ParseError('empty-zip');


  let collector: Collector | null = null;
  let chosenName = '';
  let chosenBytes = 0;
  let chosenPriority = 99;
  const ignoredClinical: string[] = [];
  let entries = 0;
  let bytesRead = 0;
  let zipError: unknown = null;
  let headerChecked = false;

  const priority = (name: string) => {
    const base = (name.split('/').pop() ?? '').toLowerCase();
    if (base === 'export.xml' || base === 'exportar.xml' || base === 'exportation.xml') return 0;
    return 1;
  };

  const unzip = new Unzip((file) => {
    entries++;
    const name = file.name;
    if (isIgnoredClinicalEntry(name)) ignoredClinical.push(name);
    if (!isCandidateXmlEntry(name)) return;
    const pr = priority(name);
    // Only stream candidates; a lower priority file is skipped if a better one was already parsed.
    if (collector && pr >= chosenPriority) return;
    const mine = new Collector();
    let bytes = 0;
    let decided = false;
    let reject = false;
    const headDecoder = new TextDecoder('utf-8');
    let head = '';
    file.ondata = (err, chunk, final) => {
      if (err) { zipError = err; return; }
      if (reject) return;
      if (!decided) {
        head += headDecoder.decode(chunk, { stream: true });
        if (head.length >= 4096 || final) {
          decided = true;
          if (!HealthXmlScanner.looksLikeHealthExport(head)) { reject = true; return; }
          // Better candidate found later replaces the previous one.
          if (!collector || pr < chosenPriority) {
            collector = mine;
            chosenName = name;
            chosenBytes = 0;
            chosenPriority = pr;
          } else { reject = true; return; }
        }
      }
      if (collector === mine) {
        mine.scanner.pushBytes(chunk);
        bytes += chunk.length;
        chosenBytes = bytes;
        if (final) mine.scanner.end();
      }
    };
    try { file.start(); } catch (e) { zipError = e; }
  });
  unzip.register(UnzipInflate);
  unzip.register(UnzipPassThrough);

  let lastReportBytes = 0;
  let lastReportAt = 0;
  for await (const value of readBlobChunks(blob, o)) {
    if (!headerChecked) {
      headerChecked = true;
      if (!(value.length >= 2 && value[0] === 0x50 && value[1] === 0x4b)) throw new ParseError('wrong-type');
    }
    bytesRead += value.length;
    try { unzip.push(value, false); } catch (e) { zipError = e; }
    if (zipError) break;
    const now = Date.now();
    if (lastReportAt === 0 || bytesRead - lastReportBytes >= PROGRESS_BYTES || now - lastReportAt >= PROGRESS_MS) {
      lastReportBytes = bytesRead;
      lastReportAt = now;
      const c = collector as Collector | null;
      o.onProgress?.({
        phase: c ? 'scan' : 'unzip', percent: Math.min(99, Math.round((bytesRead / total) * 100)), bytesRead, totalBytes: total,
        recordsScanned: c ? c.scanner.stats.recordsScanned : 0, workoutsFound: c ? c.workouts.length : 0,
      });
      await yieldToLoop();
    }
  }
  if (!zipError) {
    try { unzip.push(new Uint8Array(0), true); } catch (e) { zipError = e; }
  }
  if (zipError) {
    if (!collector) throw new ParseError('corrupt-zip');
  }
  if (entries === 0) throw new ParseError('corrupt-zip');
  const c = collector as Collector | null;
  if (!c) throw new ParseError('no-health-xml');
  return finish(c, o, { fileName: o.fileName, xmlEntryName: chosenName, xmlBytes: chosenBytes, ignoredClinicalFiles: ignoredClinical });
}

/** Parses a plain .xml export Blob by streaming. */
export async function parseXmlBlob(blob: Blob, o: ParseOptions): Promise<WrappedData> {
  if (blob.size === 0) throw new ParseError('empty-zip');
  const c = new Collector();
  let bytesRead = 0;
  let checked = false;
  const headDecoder = new TextDecoder('utf-8');
  let head = '';
  let lastReportBytes = 0;
  let lastReportAt = 0;
  for await (const value of readBlobChunks(blob, o)) {
    if (!checked) {
      head += headDecoder.decode(value, { stream: true });
      if (head.length >= 4096) {
        checked = true;
        if (!HealthXmlScanner.looksLikeHealthExport(head)) throw new ParseError('no-health-xml');
      }
    }
    c.scanner.pushBytes(value);
    bytesRead += value.length;
    const now = Date.now();
    if (lastReportAt === 0 || bytesRead - lastReportBytes >= PROGRESS_BYTES || now - lastReportAt >= PROGRESS_MS) {
      lastReportBytes = bytesRead;
      lastReportAt = now;
      o.onProgress?.({ phase: 'scan', percent: Math.min(99, Math.round((bytesRead / blob.size) * 100)), bytesRead, totalBytes: blob.size, recordsScanned: c.scanner.stats.recordsScanned, workoutsFound: c.workouts.length });
      await yieldToLoop();
    }
  }
  c.scanner.end();
  if (!checked && !HealthXmlScanner.looksLikeHealthExport(head)) throw new ParseError('no-health-xml');
  return finish(c, o, { fileName: o.fileName, xmlEntryName: o.fileName, xmlBytes: bytesRead, ignoredClinicalFiles: [] });
}

function finish(c: Collector, o: ParseOptions, meta: { fileName: string; xmlEntryName: string; xmlBytes: number; ignoredClinicalFiles: string[] }): WrappedData {
  o.onProgress?.({ phase: 'dedup', percent: 99, bytesRead: meta.xmlBytes, totalBytes: meta.xmlBytes, recordsScanned: c.scanner.stats.recordsScanned, workoutsFound: c.workouts.length });
  const dd = dedupeWorkouts(c.workouts);
  const activity = indexActivitySummaries(c.activity);
  o.onProgress?.({ phase: 'analytics', percent: 99, bytesRead: meta.xmlBytes, totalBytes: meta.xmlBytes, recordsScanned: c.scanner.stats.recordsScanned, workoutsFound: dd.kept.length });
  const { years, summaries } = buildAnnualSummaries({ workouts: dd.kept, activity, steps: c.steps, distance: c.distance, exportDate: c.exportDate });
  if (dd.kept.length === 0 || years.length === 0) throw new ParseError('no-workouts');

  const sourcesMap = new Map<string, number>();
  for (const w of c.workouts) sourcesMap.set(w.sourceName, (sourcesMap.get(w.sourceName) ?? 0) + 1);

  const yearAudits: YearAudit[] = years.map((y) => {
    const s = summaries[String(y)]!;
    let covered = 0;
    for (const d of activity.keys()) if (d.startsWith(String(y)) && d <= s.periodEnd) covered++;
    const kept = dd.kept.filter((w) => w.year === y).length;
    return {
      year: y,
      rawWorkouts: dd.rawByYear[y] ?? kept,
      keptWorkouts: kept,
      duplicatesRemoved: dd.removedByYear[y] ?? 0,
      shortWalksIgnored: dd.shortWalksIgnoredByYear[y] ?? 0,
      overlapPairs: dd.pairsByYear[y] ?? [],
      sources: dd.sourcesByYear[y] ?? [],
      activitySummaryDaysCovered: covered,
      daysInPeriod: s.daysInPeriod,
      steps: summarizeSources(c.steps, y, s.periodEnd),
    };
  });

  const audit: AuditReport = {
    schemaVersion: SCHEMA_VERSION,
    fileName: meta.fileName,
    xmlEntryName: meta.xmlEntryName,
    xmlBytes: meta.xmlBytes,
    recordsScanned: c.scanner.stats.recordsScanned,
    workoutsScanned: c.scanner.stats.workoutsScanned,
    activitySummariesScanned: c.scanner.stats.activitySummariesScanned,
    ignoredClinicalFiles: meta.ignoredClinicalFiles,
    sources: [...sourcesMap].map(([sourceName, workouts]) => ({ sourceName, workouts })).sort((a, b) => b.workouts - a.workouts),
    years: yearAudits,
    medicalRecordsIgnored: true,
    heartRateSamplesIgnored: true,
  };
  o.onProgress?.({ phase: 'analytics', percent: 100, bytesRead: meta.xmlBytes, totalBytes: meta.xmlBytes, recordsScanned: c.scanner.stats.recordsScanned, workoutsFound: dd.kept.length });
  return { schemaVersion: SCHEMA_VERSION, demo: false, exportDate: c.exportDate, years, summaries, workouts: dd.kept, audit };
}
