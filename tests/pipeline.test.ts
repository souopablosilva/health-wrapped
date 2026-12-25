import { describe, expect, it } from 'vitest';
import { zipSync, strToU8 } from 'fflate';
import { ParseError, parseXmlBlob, parseZipBlob } from '../src/parser/pipeline';
import { syntheticZip, syntheticXml } from '../scripts/make-fixture.ts';

describe('pipeline (zip streaming)', () => {
  it('parses a synthetic localized zip, ignores export_cda.xml and dedups overlaps', async () => {
    const { zip, stats } = syntheticZip({ workoutsPerYear: 60, hrRecordsPerDay: 10 });
    const progress: number[] = [];
    const data = await parseZipBlob(new Blob([zip as BlobPart]), { fileName: 'exportação.zip', onProgress: (p) => progress.push(p.percent) });
    expect(data.schemaVersion).toBe(1);
    expect(data.audit.xmlEntryName).toBe('exportação_de_saúde_da_apple/exportar.xml');
    expect(data.audit.ignoredClinicalFiles).toContain('exportação_de_saúde_da_apple/export_cda.xml');
    expect(data.years).toEqual([2025, 2026]);
    expect(data.audit.workoutsScanned).toBe(stats.workouts + stats.duplicates);
    const removed = data.audit.years.reduce((s, y) => s + y.duplicatesRemoved, 0);
    const shortWalks = data.audit.years.reduce((s, y) => s + (y.shortWalksIgnored ?? 0), 0);
    // Same-day synthetic workouts can also overlap each other, so removed >= injected duplicates.
    expect(removed).toBeGreaterThanOrEqual(stats.duplicates);
    expect(data.workouts).toHaveLength(data.audit.workoutsScanned - removed - shortWalks);
    expect(data.workouts.every((w) => w.sourceName === 'Apple Watch de Marina')).toBe(true);
    expect(data.summaries['2026']!.steps!.divergent).toBe(true);
    expect(data.summaries['2026']!.energySource).toBe('activity-summary');
    expect(progress.at(-1)).toBe(100);
  });

  it('emits intermediate progress ticks when reading multi-chunk zips', async () => {
    const { xml } = syntheticXml({ workoutsPerYear: 10, hrRecordsPerDay: 2, years: [2026] });
    // Store an uncompressible >1 MB dummy non-XML entry so the zip spans several 256 KB slices.
    const pad = new Uint8Array(1_100_000);
    let seed = 0x12345678;
    for (let i = 0; i < pad.length; i++) { seed = (seed * 1664525 + 1013904223) >>> 0; pad[i] = seed & 0xff; }
    const multiZip = zipSync({
      'apple_health_export/export.xml': [strToU8(xml), { level: 0 }],
      'apple_health_export/routes/route.gpx': [pad, { level: 0 }],
    });
    const ticks: number[] = [];
    const data = await parseZipBlob(new Blob([multiZip as BlobPart]), {
      fileName: 'large.zip',
      onProgress: (p) => ticks.push(p.percent),
    });
    expect(data.years).toEqual([2026]);
    expect(ticks.some((pct) => pct > 0 && pct < 100)).toBe(true);
    expect(ticks.at(-1)).toBe(100);
  });

  it('parses a direct xml file', async () => {
    const { xml } = syntheticXml({ workoutsPerYear: 20, hrRecordsPerDay: 2, years: [2026] });
    const data = await parseXmlBlob(new Blob([xml]), { fileName: 'exportar.xml' });
    expect(data.years).toEqual([2026]);
  });

  it('reports clear error codes', async () => {
    const code = async (p: Promise<unknown>) => { try { await p; return 'ok'; } catch (e) { return e instanceof ParseError ? e.code : String(e); } };
    expect(await code(parseZipBlob(new Blob(['hello world, not a zip']), { fileName: 'a.zip' }))).toBe('wrong-type');
    expect(await code(parseZipBlob(new Blob([]), { fileName: 'a.zip' }))).toBe('empty-zip');
    const noXml = zipSync({ 'readme.txt': strToU8('hi') });
    expect(await code(parseZipBlob(new Blob([noXml]), { fileName: 'a.zip' }))).toBe('no-health-xml');
    const cdaOnly = zipSync({ 'apple_health_export/export_cda.xml': strToU8('<ClinicalDocument/>') });
    expect(await code(parseZipBlob(new Blob([cdaOnly]), { fileName: 'a.zip' }))).toBe('no-health-xml');
    const noWorkouts = zipSync({ 'apple_health_export/export.xml': strToU8('<HealthData><Record type="HKQuantityTypeIdentifierStepCount" sourceName="x" startDate="2026-01-01 00:00:00 -0300" value="1"/></HealthData>') });
    expect(await code(parseZipBlob(new Blob([noWorkouts]), { fileName: 'a.zip' }))).toBe('no-workouts');
    const truncated = syntheticZip({ workoutsPerYear: 5, hrRecordsPerDay: 1 }).zip.slice(0, 40);
    expect(await code(parseZipBlob(new Blob([truncated as BlobPart]), { fileName: 'a.zip' }))).not.toBe('ok');
    expect(await code(parseXmlBlob(new Blob(['<html></html>']), { fileName: 'a.xml' }))).toBe('no-health-xml');
  });
});
