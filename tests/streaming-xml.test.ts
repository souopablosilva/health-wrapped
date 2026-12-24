import { describe, expect, it } from 'vitest';
import { HealthXmlScanner, decodeEntities, isCandidateXmlEntry, parseHealthTimestamp, toKcal, type RawActivitySummary, type RawWorkout, type ScanSink } from '../src/parser/streaming-xml';

function collect(xml: string, chunkSize: number) {
  const workouts: RawWorkout[] = [];
  const steps: { sourceName: string; day: string; value: number }[] = [];
  const summaries: string[] = [];
  const rawSummaries: RawActivitySummary[] = [];
  const sink: ScanSink = {
    onWorkout: (w) => workouts.push(w),
    onActivitySummary: (a) => { summaries.push(a.date); rawSummaries.push(a); },
    onSteps: (q) => steps.push(q),
    onDistance: () => {},
  };
  const s = new HealthXmlScanner(sink);
  const bytes = new TextEncoder().encode(xml);
  for (let i = 0; i < bytes.length; i += chunkSize) s.pushBytes(bytes.subarray(i, i + chunkSize));
  s.end();
  return { workouts, steps, summaries, rawSummaries, stats: s.stats };
}

const XML = `<?xml version="1.0" encoding="UTF-8"?>
<HealthData locale="pt_BR">
 <ExportDate value="2026-12-24 10:00:00 -0300"/>
 <Record type="HKQuantityTypeIdentifierHeartRate" sourceName="Relógio" unit="count/min" startDate="2026-03-01 10:00:00 -0300" endDate="2026-03-01 10:01:00 -0300" value="70"/>
 <Record type="HKQuantityTypeIdentifierStepCount" sourceName="iPhone de Jo\u00e3o &amp; cia" unit="count" startDate="2026-03-01 10:00:00 -0300" endDate="2026-03-01 10:30:00 -0300" value="321"/>
 <Workout workoutActivityType="HKWorkoutActivityTypeRunning" duration="30" durationUnit="min" totalDistance="5" totalDistanceUnit="km" sourceName="Apple Watch" device="&lt;&lt;HKDevice&gt;, name:Apple Watch&gt;" startDate="2026-03-01 23:30:00 -0300" endDate="2026-03-02 00:00:00 -0300">
  <MetadataEntry key="HKIndoorWorkout" value="0"/>
  <WorkoutStatistics type="HKQuantityTypeIdentifierActiveEnergyBurned" startDate="2026-03-01 23:30:00 -0300" endDate="2026-03-02 00:00:00 -0300" sum="300" unit="kcal"/>
  <WorkoutStatistics type="HKQuantityTypeIdentifierHeartRate" startDate="2026-03-01 23:30:00 -0300" endDate="2026-03-02 00:00:00 -0300" average="150" unit="count/min"/>
 </Workout>
 <Workout workoutActivityType="HKWorkoutActivityTypeFunctionalStrengthTraining" duration="45" durationUnit="min" sourceName="Apple Watch" startDate="2026-03-03 07:00:00 -0300" endDate="2026-03-03 07:45:00 -0300">
  <MetadataEntry key="HKMetadataKeyWorkoutBrandName" value="Fitness+"/>
 </Workout>
 <ActivitySummary dateComponents="2026-03-01" activeEnergyBurned="500" activeEnergyBurnedGoal="400" activeEnergyBurnedUnit="kcal" appleExerciseTime="40" appleExerciseTimeGoal="30" appleStandHours="12" appleStandHoursGoal="12"/>
</HealthData>`;

describe('streaming xml scanner', () => {
  it('parses the same result for every chunk size, including splits inside tags and attributes', () => {
    const ref = collect(XML, XML.length);
    expect(ref.workouts).toHaveLength(2);
    for (const size of [1, 2, 3, 5, 7, 13, 64, 999]) {
      const r = collect(XML, size);
      expect(r.workouts).toEqual(ref.workouts);
      expect(r.steps).toEqual(ref.steps);
      expect(r.summaries).toEqual(ref.summaries);
    }
  });

  it('decodes XML entities in attributes', () => {
    const r = collect(XML, 9);
    expect(r.steps[0]!.sourceName).toBe('iPhone de João & cia');
    expect(decodeEntities('a &lt;b&gt; &#65; &#x42; &quot;')).toBe('a <b> A B "');
  });

  it('reads workout statistics (energy, heart rate) and skips heart-rate records', () => {
    const r = collect(XML, 11);
    expect(r.workouts[0]!.energyKcal).toBe(300);
    expect(r.workouts[0]!.avgHeartRate).toBe(150);
    expect(r.workouts[0]!.distanceKm).toBe(5);
    expect(r.stats.recordsScanned).toBe(2);
    expect(r.steps).toHaveLength(1);
  });

  it('flags Fitness+ from metadata without inventing a class name', () => {
    const r = collect(XML, 5);
    expect(r.workouts[1]!.fitnessPlus).toBe(true);
    expect(r.workouts[0]!.fitnessPlus).toBe(false);
  });

  it('handles multi-byte UTF-8 split across chunks', () => {
    const r = collect(XML, 1);
    expect(r.steps[0]!.sourceName).toContain('João');
  });

  it('ignores export_cda.xml and clinical files, accepts localized names', () => {
    expect(isCandidateXmlEntry('apple_health_export/export.xml')).toBe(true);
    expect(isCandidateXmlEntry('exportação_de_saúde_da_apple/exportar.xml')).toBe(true);
    expect(isCandidateXmlEntry('exportation_de_santé/exportation.xml')).toBe(true);
    expect(isCandidateXmlEntry('apple_health_export/export_cda.xml')).toBe(false);
    expect(isCandidateXmlEntry('apple_health_export/clinical-records/foo.xml')).toBe(false);
    expect(isCandidateXmlEntry('__MACOSX/apple_health_export/._export.xml')).toBe(false);
    expect(isCandidateXmlEntry('apple_health_export/workout-routes/route.gpx')).toBe(false);
  });

  it('detects HealthData header', () => {
    expect(HealthXmlScanner.looksLikeHealthExport('<?xml version="1.0"?><HealthData locale="en_US">')).toBe(true);
    expect(HealthXmlScanner.looksLikeHealthExport('<?xml version="1.0"?><ClinicalDocument>')).toBe(false);
  });
});

describe('local timestamps', () => {
  it('keeps local calendar day and hour for -0300', () => {
    const t = parseHealthTimestamp('2026-03-01 23:30:00 -0300')!;
    expect(t.day).toBe('2026-03-01');
    expect(t.hour).toBe(23);
    expect(t.weekday).toBe(6); // Sunday
    expect(new Date(t.epochMs).toISOString()).toBe('2026-03-02T02:30:00.000Z');
  });
  it('handles positive offsets and offset without colon variants', () => {
    const t = parseHealthTimestamp('2026-01-05 00:15:00 +0900')!;
    expect(t.day).toBe('2026-01-05');
    expect(t.hour).toBe(0);
    expect(t.weekday).toBe(0);
    expect(parseHealthTimestamp('2026-01-05 00:15:00 +09:00')!.epochMs).toBe(t.epochMs);
  });
  it('rejects garbage', () => {
    expect(parseHealthTimestamp('yesterday')).toBeNull();
  });
});

describe('energy unit conversion', () => {
  it('treats HealthKit Cal (capital C) as kcal, not small calories', () => {
    expect(toKcal(750, 'Cal')).toBe(750);
    expect(toKcal(750, ' Cal ')).toBe(750);
    expect(toKcal(500, 'kcal')).toBe(500);
    expect(toKcal(500, 'kCal')).toBe(500);
    expect(toKcal(418.4, 'kJ')).toBeCloseTo(100, 3);
    expect(toKcal(5000, 'cal')).toBe(5);
  });

  it('parses WorkoutStatistics and ActivitySummary with unit="Cal" as kcal', () => {
    const calXml = `<HealthData><Workout workoutActivityType="HKWorkoutActivityTypeHiking" duration="60" durationUnit="min" sourceName="Apple Watch" startDate="2026-06-09 10:00:00 -0300" endDate="2026-06-09 11:00:00 -0300"><WorkoutStatistics type="HKQuantityTypeIdentifierActiveEnergyBurned" sum="420" unit="Cal"/></Workout><ActivitySummary dateComponents="2026-06-09" activeEnergyBurned="610" activeEnergyBurnedGoal="500" activeEnergyBurnedUnit="Cal" appleExerciseTime="60" appleExerciseTimeGoal="30" appleStandHours="12" appleStandHoursGoal="12"/></HealthData>`;
    const r = collect(calXml, 23);
    expect(r.workouts[0]!.energyKcal).toBe(420);
    expect(r.rawSummaries[0]!.activeEnergy).toBe(610);
    expect(r.rawSummaries[0]!.activeEnergyGoal).toBe(500);
  });
});
