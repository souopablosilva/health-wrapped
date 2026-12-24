// Generates 100% synthetic Apple Health exports for tests and benchmarks.
// Nothing here comes from a real person.
import { zipSync, strToU8 } from 'fflate';
import { writeFileSync, mkdirSync } from 'node:fs';


function mulberry32(a: number) {
  return () => {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const pad = (n: number) => String(n).padStart(2, '0');
const TYPES = ['Running', 'Walking', 'TraditionalStrengthTraining', 'FunctionalStrengthTraining', 'Cycling', 'Yoga', 'HighIntensityIntervalTraining', 'Swimming', 'Hiking'];

export function syntheticXml(o: Record<string, any> = {}): { xml: string; stats: { workouts: number; duplicates: number; records: number } } {
  const rnd = mulberry32(o.seed ?? 42);
  const years = o.years ?? [2025, 2026];
  const wpy = o.workoutsPerYear ?? 260;
  const hrPerDay = o.hrRecordsPerDay ?? 40;
  const dupRatio = o.duplicateRatio ?? 0.3;
  const out: string[] = [];
  out.push('<?xml version="1.0" encoding="UTF-8"?>\n<!DOCTYPE HealthData [\n<!ELEMENT HealthData ((ExportDate,Me,(Record|Workout|ActivitySummary)*))>\n]>\n<HealthData locale="pt_BR">\n');
  out.push(` <ExportDate value="${o.exportDate ?? '2026-12-24 10:00:00 -0300'}"/>\n`);
  out.push(' <Me HKCharacteristicTypeIdentifierBiologicalSex="HKBiologicalSexNotSet"/>\n');
  let workouts = 0, duplicates = 0, records = 0;
  for (const year of years) {
    const lastDay = year === 2026 ? 358 : 365; // 2026-12-24 is day 358
    const days: number[] = [];
    for (let i = 0; i < wpy; i++) days.push(1 + Math.floor(rnd() * lastDay));
    days.sort((a, b) => a - b);
    for (const doy of days) {
      const d = new Date(Date.UTC(year, 0, doy));
      const date = `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`;
      const hour = rnd() < 0.55 ? 6 + Math.floor(rnd() * 3) : 17 + Math.floor(rnd() * 4);
      const minute = Math.floor(rnd() * 60);
      const dur = 20 + Math.floor(rnd() * 70);
      const type = TYPES[Math.floor(rnd() * TYPES.length)]!;
      const startMin = hour * 60 + minute;
      const endMin = startMin + dur;
      const st = `${date} ${pad(hour)}:${pad(minute)}:00 -0300`;
      const en = `${date} ${pad(Math.floor(endMin / 60) % 24)}:${pad(endMin % 60)}:00 -0300`;
      const kcal = Math.round(dur * (5 + rnd() * 5));
      const fp = type === 'FunctionalStrengthTraining' && rnd() < 0.5;
      out.push(` <Workout workoutActivityType="HKWorkoutActivityType${type}" duration="${dur}" durationUnit="min" totalEnergyBurned="${kcal}" totalEnergyBurnedUnit="kcal" sourceName="Apple Watch de Marina" sourceVersion="11.0" device="&lt;&lt;HKDevice: 0x1&gt;, name:Apple Watch, manufacturer:Apple Inc.&gt;" creationDate="${en}" startDate="${st}" endDate="${en}">\n`);
      if (fp) out.push('  <MetadataEntry key="HKMetadataKeyWorkoutBrandName" value="Fitness+"/>\n');
      out.push(`  <WorkoutStatistics type="HKQuantityTypeIdentifierHeartRate" startDate="${st}" endDate="${en}" average="${120 + Math.floor(rnd() * 40)}" unit="count/min"/>\n`);
      out.push(' </Workout>\n');
      workouts++;
      if (rnd() < dupRatio) {
        const s2 = startMin + 1;
        const e2 = endMin - 1;
        const st2 = `${date} ${pad(Math.floor(s2 / 60))}:${pad(s2 % 60)}:10 -0300`;
        const en2 = `${date} ${pad(Math.floor(e2 / 60) % 24)}:${pad(e2 % 60)}:00 -0300`;
        out.push(` <Workout workoutActivityType="HKWorkoutActivityType${type}" duration="${dur - 2}" durationUnit="min" sourceName="Google Health" sourceVersion="1.0" creationDate="${en2}" startDate="${st2}" endDate="${en2}">\n </Workout>\n`);
        duplicates++;
      }
    }
    for (let doy = 1; doy <= lastDay; doy++) {
      const d = new Date(Date.UTC(year, 0, doy));
      const date = `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`;
      const ae = 200 + Math.floor(rnd() * 600);
      out.push(` <ActivitySummary dateComponents="${date}" activeEnergyBurned="${ae}" activeEnergyBurnedGoal="500" activeEnergyBurnedUnit="kcal" appleExerciseTime="${10 + Math.floor(rnd() * 70)}" appleExerciseTimeGoal="30" appleStandHours="${6 + Math.floor(rnd() * 8)}" appleStandHoursGoal="12"/>\n`);
      const steps = 3000 + Math.floor(rnd() * 9000);
      for (let h = 0; h < 6; h++) {
        const part = Math.round(steps / 6);
        out.push(` <Record type="HKQuantityTypeIdentifierStepCount" sourceName="Apple Watch de Marina" unit="count" startDate="${date} ${pad(8 + h * 2)}:00:00 -0300" endDate="${date} ${pad(8 + h * 2)}:30:00 -0300" value="${part}"/>\n`);
        out.push(` <Record type="HKQuantityTypeIdentifierStepCount" sourceName="iPhone de Marina" unit="count" startDate="${date} ${pad(8 + h * 2)}:00:00 -0300" endDate="${date} ${pad(8 + h * 2)}:30:00 -0300" value="${Math.round(part * (o.divergentSteps === false ? 0.95 : 0.62))}"/>\n`);
        out.push(` <Record type="HKQuantityTypeIdentifierDistanceWalkingRunning" sourceName="Apple Watch de Marina" unit="km" startDate="${date} ${pad(8 + h * 2)}:00:00 -0300" endDate="${date} ${pad(8 + h * 2)}:30:00 -0300" value="${(part * 0.00075).toFixed(3)}"/>\n`);
        records += 3;
      }
      for (let h = 0; h < hrPerDay; h++) {
        out.push(` <Record type="HKQuantityTypeIdentifierHeartRate" sourceName="Apple Watch de Marina" unit="count/min" startDate="${date} ${pad(h % 24)}:10:00 -0300" endDate="${date} ${pad(h % 24)}:10:05 -0300" value="${60 + Math.floor(rnd() * 80)}"/>\n`);
        records++;
      }
    }
  }
  out.push('</HealthData>\n');
  return { xml: out.join(''), stats: { workouts, duplicates, records } };
}

export function syntheticZip(o: Record<string, any> = {}): { zip: Uint8Array; stats: { workouts: number; duplicates: number; records: number } } {
  const { xml, stats } = syntheticXml(o);
  const folder = o.folder ?? 'exportação_de_saúde_da_apple';
  const xmlName = o.xmlName ?? 'exportar.xml';
  const files: Record<string, Uint8Array> = { [`${folder}/${xmlName}`]: strToU8(xml) };
  if (o.includeCda !== false) {
    files[`${folder}/export_cda.xml`] = strToU8('<?xml version="1.0"?><ClinicalDocument><HealthData/></ClinicalDocument>');
  }
  return { zip: zipSync(files, { level: 6 }), stats };
}

if (process.argv[1] && process.argv[1].endsWith('make-fixture.ts')) {
  mkdirSync('tests/fixtures/generated', { recursive: true });
  const { zip, stats } = syntheticZip();
  writeFileSync('tests/fixtures/generated/synthetic-pt.zip', zip);
  console.log('wrote tests/fixtures/generated/synthetic-pt.zip', stats, zip.length, 'bytes');
}
