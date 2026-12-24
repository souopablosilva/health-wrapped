/**
 * Demo dataset: 100% FICTIONAL. Generated deterministically from a fixed seed,
 * with invented sources ("Apple Watch", "iPhone", "Google Health") so visitors
 * can see every story card and the deduplication audit without a file.
 * It never contains data from a real person.
 */
import { SCHEMA_VERSION, type AuditReport, type WrappedData, type YearAudit } from '../types/health';
import type { RawActivitySummary, RawWorkout } from '../parser/streaming-xml';
import { addQuantity, dedupeWorkouts, indexActivitySummaries, newQuantityStore } from '../parser/dedup';
import { buildAnnualSummaries } from '../parser/analytics';

function mulberry32(a: number) {
  return () => {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const pad = (n: number) => String(n).padStart(2, '0');

const WATCH = 'Apple Watch';
const PHONE = 'iPhone';
const THIRD = 'Google Health';

const PLAN: Record<number, { type: string; weight: number; fp?: boolean }[]> = {
  2025: [
    { type: 'Running', weight: 30 }, { type: 'Walking', weight: 22 }, { type: 'TraditionalStrengthTraining', weight: 18 },
    { type: 'Cycling', weight: 10 }, { type: 'Yoga', weight: 8 }, { type: 'FunctionalStrengthTraining', weight: 6, fp: true },
    { type: 'HighIntensityIntervalTraining', weight: 6 },
  ],
  2026: [
    { type: 'Running', weight: 26 }, { type: 'TraditionalStrengthTraining', weight: 22 }, { type: 'Walking', weight: 14 },
    { type: 'Cycling', weight: 10 }, { type: 'FunctionalStrengthTraining', weight: 9, fp: true }, { type: 'Yoga', weight: 6, fp: true },
    { type: 'HighIntensityIntervalTraining', weight: 5 }, { type: 'Swimming', weight: 4 }, { type: 'Hiking', weight: 4 },
  ],
};

function pick<T extends { weight: number }>(rnd: () => number, list: T[]): T {
  const total = list.reduce((s, x) => s + x.weight, 0);
  let r = rnd() * total;
  for (const x of list) { r -= x.weight; if (r <= 0) return x; }
  return list[list.length - 1]!;
}

export function buildDemoData(): WrappedData {
  const rnd = mulberry32(2026);
  const raw: RawWorkout[] = [];
  const activity: RawActivitySummary[] = [];
  const steps = newQuantityStore();
  const distance = newQuantityStore();
  let duplicatesInjected = 0;

  for (const year of [2025, 2026]) {
    const lastDoy = year === 2026 ? 358 : 365;
    for (let doy = 1; doy <= lastDoy; doy++) {
      const d = new Date(Date.UTC(year, 0, doy));
      const date = `${year}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`;
      const wd = (d.getUTCDay() + 6) % 7;
      const month = d.getUTCMonth();
      // seasonality: stronger from March to June and September to November
      const season = 0.55 + 0.35 * Math.sin(((month - 1) / 12) * Math.PI * 2) ** 2 + (month >= 8 && month <= 10 ? 0.15 : 0);
      const weekend = wd >= 5;
      const p = (year === 2026 ? 0.62 : 0.5) * season * (weekend ? 1.1 : 1);
      const n = rnd() < p ? (rnd() < 0.12 ? 2 : 1) : 0;
      let dayKcal = 180 + rnd() * 200;
      let dayExercise = 5 + rnd() * 15;
      for (let k = 0; k < n; k++) {
        const plan = pick(rnd, PLAN[year]!);
        const morning = rnd() < (year === 2026 ? 0.66 : 0.5);
        const hour = morning ? 5 + Math.floor(rnd() * 4) : rnd() < 0.5 ? 12 + Math.floor(rnd() * 5) : 18 + Math.floor(rnd() * 3);
        const minute = Math.floor(rnd() * 12) * 5;
        let dur = plan.type === 'Hiking' ? 90 + Math.floor(rnd() * 120) : plan.type === 'Walking' ? 25 + Math.floor(rnd() * 35) : 25 + Math.floor(rnd() * 50);
        if (weekend && plan.type === 'Running' && rnd() < 0.4) dur += 30;
        if (k === 1) dur = Math.min(dur, 40);
        const startMin = hour * 60 + minute + k * 150;
        const endMin = startMin + dur;
        const ts = (m: number) => `${date} ${pad(Math.floor(m / 60) % 24)}:${pad(m % 60)}:00 -0300`;
        const rate = plan.type === 'Running' ? 11 : plan.type === 'HighIntensityIntervalTraining' ? 12 : plan.type === 'Cycling' ? 8.5 : plan.type === 'Walking' ? 4.5 : 6.5;
        const kcal = Math.round(dur * rate * (0.9 + rnd() * 0.2));
        const dist = ['Running', 'Walking', 'Cycling', 'Hiking', 'Swimming'].includes(plan.type)
          ? Math.round(dur * (plan.type === 'Cycling' ? 0.42 : plan.type === 'Walking' ? 0.085 : plan.type === 'Swimming' ? 0.03 : 0.16) * 100) / 100
          : null;
        raw.push({
          activityType: 'HKWorkoutActivityType' + plan.type, sourceName: WATCH, device: 'name:Apple Watch',
          startDate: ts(startMin), endDate: ts(endMin), duration: dur, durationUnit: 'min',
          energyKcal: kcal, distanceKm: dist, avgHeartRate: 110 + Math.floor(rnd() * 50),
          fitnessPlus: !!plan.fp, indoor: !!plan.fp,
        });
        dayKcal += kcal * 0.9;
        dayExercise += dur * 0.9;
        if (rnd() < 0.28) {
          duplicatesInjected++;
          raw.push({
            activityType: 'HKWorkoutActivityType' + plan.type, sourceName: THIRD, device: '',
            startDate: ts(startMin + 1), endDate: ts(endMin - 1), duration: dur - 2, durationUnit: 'min',
            energyKcal: null, distanceKm: dist, avgHeartRate: null, fitnessPlus: false, indoor: false,
          });
        }
      }
      const goalE = 450;
      activity.push({
        date, activeEnergy: Math.round(dayKcal), activeEnergyGoal: goalE,
        exerciseMin: Math.round(dayExercise), exerciseGoal: 30,
        standHours: 6 + Math.floor(rnd() * 8), standGoal: 12, moveMin: null,
      });
      const s = Math.round(3500 + rnd() * 7000 + n * 2500);
      addQuantity(steps, { sourceName: WATCH, day: date, value: s, unit: 'count' });
      addQuantity(steps, { sourceName: PHONE, day: date, value: Math.round(s * 0.64), unit: 'count' });
      addQuantity(distance, { sourceName: WATCH, day: date, value: s * 0.00074, unit: 'km' });
    }
  }

  const dd = dedupeWorkouts(raw);
  const act = indexActivitySummaries(activity);
  const exportDate = '2026-12-24 10:00:00 -0300';
  const { years, summaries } = buildAnnualSummaries({ workouts: dd.kept, activity: act, steps, distance, exportDate });
  const yearAudits: YearAudit[] = years.map((y) => {
    const s = summaries[String(y)]!;
    let covered = 0;
    for (const dd2 of act.keys()) if (dd2.startsWith(String(y)) && dd2 <= s.periodEnd) covered++;
    return {
      year: y,
      rawWorkouts: dd.rawByYear[y] ?? 0,
      keptWorkouts: dd.kept.filter((w) => w.year === y).length,
      duplicatesRemoved: dd.removedByYear[y] ?? 0,
      shortWalksIgnored: dd.shortWalksIgnoredByYear[y] ?? 0,
      overlapPairs: dd.pairsByYear[y] ?? [],
      sources: dd.sourcesByYear[y] ?? [],
      activitySummaryDaysCovered: covered,
      daysInPeriod: s.daysInPeriod,
      steps: s.steps,
    };
  });
  void duplicatesInjected;
  const audit: AuditReport = {
    schemaVersion: SCHEMA_VERSION,
    fileName: 'demo',
    xmlEntryName: 'demo',
    xmlBytes: 0,
    recordsScanned: 0,
    workoutsScanned: raw.length,
    activitySummariesScanned: activity.length,
    ignoredClinicalFiles: [],
    sources: [WATCH, THIRD].map((sourceName) => ({ sourceName, workouts: raw.filter((w) => w.sourceName === sourceName).length })),
    years: yearAudits,
    medicalRecordsIgnored: true,
    heartRateSamplesIgnored: true,
  };
  return { schemaVersion: SCHEMA_VERSION, demo: true, exportDate, years, summaries, workouts: dd.kept, audit };
}
