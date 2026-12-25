/**
 * Pure streaming scanner for Apple Health export XML.
 *
 * - Never builds a DOM and never holds the full XML string: it keeps only the
 *   unparsed tail of the current chunk (bounded by the largest single element).
 * - Works across arbitrary chunk boundaries, including splits inside tag names,
 *   attribute values and multi-byte UTF-8 sequences.
 * - Keeps only Workout, ActivitySummary and a few small Record types. Everything
 *   else (heart-rate samples, clinical records, routes...) is skipped.
 */

export interface RawWorkout {
  activityType: string;
  sourceName: string;
  device: string;
  startDate: string;
  endDate: string;
  duration: number | null;
  durationUnit: string;
  energyKcal: number | null;
  distanceKm: number | null;
  avgHeartRate: number | null;
  fitnessPlus: boolean;
  indoor: boolean;
}

export interface RawActivitySummary {
  /** YYYY-MM-DD */
  date: string;
  activeEnergy: number | null;
  activeEnergyGoal: number | null;
  exerciseMin: number | null;
  exerciseGoal: number | null;
  standHours: number | null;
  standGoal: number | null;
  moveMin: number | null;
}

export interface RawQuantity {
  sourceName: string;
  /** YYYY-MM-DD local */
  day: string;
  value: number;
  unit: string;
}

export interface ScanSink {
  onWorkout(w: RawWorkout): void;
  onActivitySummary(a: RawActivitySummary): void;
  onSteps(r: RawQuantity): void;
  onDistance(r: RawQuantity): void;
  onExportDate?(value: string): void;
}

export interface ScanStats {
  recordsScanned: number;
  workoutsScanned: number;
  activitySummariesScanned: number;
  sawHealthData: boolean;
}

const KEEP_RECORDS = new Set([
  'HKQuantityTypeIdentifierStepCount',
  'HKQuantityTypeIdentifierDistanceWalkingRunning',
]);

const DETACH_ENC = new TextEncoder();
const DETACH_DEC = new TextDecoder();

/**
 * Copies a string into a standalone backing store so short retained fields
 * (workout metadata, Map keys, unparsed tail) never pin a giant XML chunk
 * via V8 SlicedStrings or WebKit JSC substrings.
 */
export function detachString(s: string): string {
  if (s.length === 0) return '';
  return DETACH_DEC.decode(DETACH_ENC.encode(s));
}

const NAMED: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };

export function decodeEntities(s: string): string {
  if (s.indexOf('&') === -1) return s;
  return s.replace(/&(#x[0-9a-fA-F]+|#[0-9]+|[a-zA-Z]+);/g, (m, body: string) => {
    if (body[0] === '#') {
      const code = body[1] === 'x' || body[1] === 'X' ? parseInt(body.slice(2), 16) : parseInt(body.slice(1), 10);
      if (Number.isFinite(code) && code > 0 && code <= 0x10ffff) {
        try { return String.fromCodePoint(code); } catch { return m; }
      }
      return m;
    }
    return NAMED[body] ?? m;
  });
}

const ATTR_RE = /([A-Za-z_:][\w:.-]*)\s*=\s*(?:"([^"]*)"|'([^']*)')/g;

export function parseAttributes(tag: string): Record<string, string> {
  const out: Record<string, string> = {};
  ATTR_RE.lastIndex = 0;
  let m: RegExpExecArray | null;
  while ((m = ATTR_RE.exec(tag))) {
    const v = m[2] ?? m[3] ?? '';
    out[m[1]!] = decodeEntities(v);
  }
  return out;
}

function num(v: string | undefined): number | null {
  if (v === undefined || v === '') return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
}

export function toKcal(v: number | null, unit: string | undefined): number | null {
  if (v === null) return null;
  const raw = (unit ?? 'kcal').trim();
  // HealthKit writes large dietary Calories (1 kcal) as "Cal" (capital C)
  // and small thermochemical calories (0.001 kcal) as "cal" (lowercase).
  if (raw === 'Cal') return v;
  const u = raw.toLowerCase();
  if (u === 'kj') return v / 4.184;
  if (u === 'cal') return v / 1000;
  return v;
}

function toKm(v: number | null, unit: string | undefined): number | null {
  if (v === null) return null;
  const u = (unit ?? 'km').toLowerCase();
  if (u === 'mi') return v * 1.609344;
  if (u === 'm') return v / 1000;
  if (u === 'yd') return v * 0.0009144;
  return v;
}

function toMinutes(v: number | null, unit: string | undefined): number | null {
  if (v === null) return null;
  const u = (unit ?? 'min').toLowerCase();
  if (u === 'sec' || u === 's') return v / 60;
  if (u === 'hr' || u === 'h') return v * 60;
  return v;
}

/** Finds the index of the '>' that closes the tag starting at lt, respecting quotes. -1 if not complete. */
function findTagEnd(buf: string, lt: number): number {
  let quote = '';
  for (let i = lt + 1; i < buf.length; i++) {
    const c = buf[i]!;
    if (quote) {
      if (c === quote) quote = '';
    } else if (c === '"' || c === "'") {
      quote = c;
    } else if (c === '>') {
      return i;
    }
  }
  return -1;
}

function tagName(buf: string, lt: number, end: number): string {
  let i = lt + 1;
  if (buf[i] === '/') i++;
  let j = i;
  while (j < end && !/[\s/>]/.test(buf[j]!)) j++;
  return buf.slice(i, j);
}

export class HealthXmlScanner {
  private buf = '';
  private readonly decoder = new TextDecoder('utf-8');
  private workout: { attrs: Record<string, string>; meta: Record<string, string>; stats: Record<string, string>[] } | null = null;
  readonly stats: ScanStats = { recordsScanned: 0, workoutsScanned: 0, activitySummariesScanned: 0, sawHealthData: false };

  constructor(private readonly sink: ScanSink) {}

  /** Feed raw bytes (preferred: handles UTF-8 split across chunks). */
  pushBytes(chunk: Uint8Array): void {
    this.pushText(this.decoder.decode(chunk, { stream: true }));
  }

  pushText(text: string): void {
    this.buf += text;
    this.scan(false);
  }

  end(): void {
    this.buf += this.decoder.decode();
    this.scan(true);
    this.buf = '';
  }

  /** First bytes check: is this XML an Apple Health export? */
  static looksLikeHealthExport(head: string): boolean {
    return head.includes('<HealthData');
  }

  private scan(final: boolean): void {
    let buf = this.buf;
    let pos = 0;
    for (;;) {
      const lt = buf.indexOf('<', pos);
      if (lt === -1) {
        pos = buf.length;
        break;
      }
      // comments, doctype, processing instructions
      if (buf.startsWith('<!--', lt)) {
        const e = buf.indexOf('-->', lt + 4);
        if (e === -1) { pos = lt; break; }
        pos = e + 3;
        continue;
      }
      if (buf.startsWith('<![CDATA[', lt)) {
        const e = buf.indexOf(']]>', lt + 9);
        if (e === -1) { pos = lt; break; }
        pos = e + 3;
        continue;
      }
      const end = findTagEnd(buf, lt);
      if (end === -1) {
        if (final) { pos = buf.length; break; }
        pos = lt;
        // Guard against pathological input without '>': drop if absurdly large.
        if (buf.length - lt > 1_000_000) pos = buf.length;
        break;
      }
      // Zero-allocation fast path for the ~95% of <Record> tags we skip (heart rate, etc.).
      if (!this.workout && buf.startsWith('<Record type="', lt)) {
        const valStart = lt + 14;
        const keep =
          buf.startsWith('HKQuantityTypeIdentifierStepCount"', valStart) ||
          buf.startsWith('HKQuantityTypeIdentifierDistanceWalkingRunning"', valStart);
        if (!keep) {
          this.stats.recordsScanned++;
          pos = end + 1;
          continue;
        }
      }
      const name = tagName(buf, lt, end);
      const closing = buf[lt + 1] === '/';
      const selfClosing = buf[end - 1] === '/';
      pos = end + 1;
      this.handleTag(name, closing, selfClosing, buf.slice(lt, end + 1));
    }
    const tail = buf.slice(pos);
    this.buf = tail.length > 0 && tail.length < 4096 ? detachString(tail) : tail;
    buf = '';
  }

  private handleTag(name: string, closing: boolean, selfClosing: boolean, raw: string): void {
    const s = this.stats;
    if (this.workout) {
      if (closing) {
        if (name === 'Workout') {
          this.finishWorkout();
        }
        return;
      }
      if (name === 'MetadataEntry') {
        const a = parseAttributes(raw);
        if (a.key) this.workout.meta[a.key] = a.value ?? '';
      } else if (name === 'WorkoutStatistics') {
        this.workout.stats.push(parseAttributes(raw));
      }
      return;
    }
    if (closing) return;
    switch (name) {
      case 'HealthData':
        s.sawHealthData = true;
        return;
      case 'ExportDate': {
        const a = parseAttributes(raw);
        if (a.value) this.sink.onExportDate?.(detachString(a.value));
        return;
      }
      case 'Record': {
        s.recordsScanned++;
        // Fast path: check the type attribute without parsing every attribute.
        const t = typeOfRecord(raw);
        if (!KEEP_RECORDS.has(t)) return;
        const a = parseAttributes(raw);
        const value = num(a.value);
        const day = (a.startDate ?? '').slice(0, 10);
        if (value === null || day.length !== 10) return;
        const q: RawQuantity = { sourceName: a.sourceName ?? '', day, value, unit: a.unit ?? '' };
        if (t === 'HKQuantityTypeIdentifierStepCount') this.sink.onSteps(q);
        else this.sink.onDistance(q);
        return;
      }
      case 'Workout': {
        s.workoutsScanned++;
        const attrs = parseAttributes(raw);
        if (selfClosing) {
          this.workout = { attrs, meta: {}, stats: [] };
          this.finishWorkout();
        } else {
          this.workout = { attrs, meta: {}, stats: [] };
        }
        return;
      }
      case 'ActivitySummary': {
        s.activitySummariesScanned++;
        const a = parseAttributes(raw);
        const date = (a.dateComponents ?? '').slice(0, 10);
        if (date.length !== 10) return;
        const energyUnit = a.activeEnergyBurnedUnit;
        this.sink.onActivitySummary({
          date: detachString(date),
          activeEnergy: toKcal(num(a.activeEnergyBurned), energyUnit),
          activeEnergyGoal: toKcal(num(a.activeEnergyBurnedGoal), energyUnit),
          exerciseMin: toMinutes(num(a.appleExerciseTime), 'min'),
          exerciseGoal: toMinutes(num(a.appleExerciseTimeGoal), 'min'),
          standHours: num(a.appleStandHours),
          standGoal: num(a.appleStandHoursGoal),
          moveMin: num(a.appleMoveTime),
        });
        return;
      }
      default:
        return;
    }
  }

  private finishWorkout(): void {
    const w = this.workout!;
    this.workout = null;
    const a = w.attrs;
    if (!a.startDate || !a.endDate) return;
    let energy = toKcal(num(a.totalEnergyBurned), a.totalEnergyBurnedUnit);
    let distance = toKm(num(a.totalDistance), a.totalDistanceUnit);
    let hr: number | null = null;
    for (const st of w.stats) {
      const t = st.type ?? '';
      if (energy === null && t === 'HKQuantityTypeIdentifierActiveEnergyBurned') energy = toKcal(num(st.sum), st.unit);
      if (distance === null && (t === 'HKQuantityTypeIdentifierDistanceWalkingRunning' || t === 'HKQuantityTypeIdentifierDistanceCycling' || t === 'HKQuantityTypeIdentifierDistanceSwimming')) {
        distance = toKm(num(st.sum), st.unit);
      }
      if (t === 'HKQuantityTypeIdentifierHeartRate') hr = num(st.average);
    }
    const metaText = Object.keys(w.meta).join(' ') + ' ' + Object.values(w.meta).join(' ');
    const fitnessPlus = /fitness\s*\+|fitnessplus/i.test(metaText) || /fitness\+/i.test(a.sourceName ?? '');
    this.sink.onWorkout({
      activityType: detachString(a.workoutActivityType ?? 'HKWorkoutActivityTypeOther'),
      sourceName: detachString(a.sourceName ?? ''),
      device: detachString(a.device ?? ''),
      startDate: detachString(a.startDate),
      endDate: detachString(a.endDate),
      duration: toMinutes(num(a.duration), a.durationUnit),
      durationUnit: detachString(a.durationUnit ?? 'min'),
      energyKcal: energy,
      distanceKm: distance,
      avgHeartRate: hr,
      fitnessPlus,
      indoor: w.meta.HKIndoorWorkout === '1',
    });
  }
}

const TYPE_RE = /\stype\s*=\s*(?:"([^"]*)"|'([^']*)')/;
function typeOfRecord(raw: string): string {
  const m = TYPE_RE.exec(raw);
  return m ? (m[1] ?? m[2] ?? '') : '';
}

const TS_RE = /^(\d{4})-(\d{2})-(\d{2}) (\d{2}):(\d{2}):(\d{2})\s*([+-]\d{2}):?(\d{2})?$/;

export interface LocalTimestamp {
  /** YYYY-MM-DD as written (local wall clock) */
  day: string;
  year: number;
  month: number;
  hour: number;
  /** 0 = Monday ... 6 = Sunday, in local wall clock */
  weekday: number;
  /** absolute epoch ms */
  epochMs: number;
}

/** Parses "YYYY-MM-DD HH:mm:ss -0300" keeping the local calendar day and hour. */
export function parseHealthTimestamp(s: string): LocalTimestamp | null {
  const m = TS_RE.exec(s.trim());
  if (!m) return null;
  const [, y, mo, d, h, mi, se, offH, offM] = m;
  const year = +y!, month = +mo!, day = +d!, hour = +h!;
  const sign = offH![0] === '-' ? -1 : 1;
  const offsetMin = sign * (Math.abs(+offH!) * 60 + (offM ? +offM : 0));
  const utc = Date.UTC(year, month - 1, day, hour, +mi!, +se!) - offsetMin * 60_000;
  const wd = (new Date(Date.UTC(year, month - 1, day)).getUTCDay() + 6) % 7;
  return { day: `${y}-${mo}-${d}`, year, month, hour, weekday: wd, epochMs: utc };
}

const IGNORED_XML = /(^|\/)(export_cda\.xml|export_cda\.xml)$/i;

/** Decides from the entry name whether a ZIP entry can be the main export XML. */
export function isCandidateXmlEntry(name: string): boolean {
  const base = name.split('/').pop() ?? name;
  if (!/\.xml$/i.test(base)) return false;
  if (name.startsWith('__MACOSX/')) return false;
  if (/cda/i.test(base)) return false;
  if (/(^|\/)clinical/i.test(name)) return false;
  if (IGNORED_XML.test(name)) return false;
  return true;
}

export function isIgnoredClinicalEntry(name: string): boolean {
  const base = name.split('/').pop() ?? name;
  return /\.xml$/i.test(base) && !name.startsWith('__MACOSX/') && !isCandidateXmlEntry(name);
}
