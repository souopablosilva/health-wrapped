import { describe, expect, it } from 'vitest';
import { buildDemoData } from '../src/data/demo';
import { buildAnnualSummaries, computeArchetype } from '../src/parser/analytics';
import { dedupeWorkouts, indexActivitySummaries, newQuantityStore } from '../src/parser/dedup';
import type { RawWorkout } from '../src/parser/streaming-xml';
import { SCHEMA_VERSION } from '../src/types/health';

function raw(day: string, start = '07:00', end = '08:00', source = 'Apple Watch'): RawWorkout {
  return {
    activityType: 'HKWorkoutActivityTypeRunning', sourceName: source, device: '', startDate: `${day} ${start}:00 -0300`,
    endDate: `${day} ${end}:00 -0300`, duration: null, durationUnit: 'min', energyKcal: 300, distanceKm: 5,
    avgHeartRate: null, fitnessPlus: false, indoor: false,
  };
}
function build(list: RawWorkout[], exportDate: string | null = '2026-12-31 10:00:00 -0300') {
  const dd = dedupeWorkouts(list);
  return buildAnnualSummaries({ workouts: dd.kept, activity: indexActivitySummaries([]), steps: newQuantityStore(), distance: newQuantityStore(), exportDate });
}

describe('analytics', () => {
  it('filters by calendar year and detects years with workouts', () => {
    const r = build([raw('2024-12-31'), raw('2025-01-01'), raw('2025-06-01'), raw('2026-02-01')]);
    expect(r.years).toEqual([2024, 2025, 2026]);
    expect(r.summaries['2025']!.workouts).toBe(2);
    expect(r.summaries['2026']!.workouts).toBe(1);
  });

  it('computes YoY only when the previous year has enough data', () => {
    const many2025 = Array.from({ length: 6 }, (_, i) => raw(`2025-03-0${i + 1}`));
    const r = build([...many2025, raw('2026-02-01'), raw('2026-02-03')]);
    const y = r.summaries['2026']!.yoy!;
    expect(y.previousYear).toBe(2025);
    expect(y.previousWorkouts).toBe(6);
    expect(y.workoutsDeltaPct).toBeCloseTo(-66.7, 1);

    const few = build([raw('2025-03-01'), raw('2025-03-02'), raw('2026-02-01')]);
    expect(few.summaries['2026']!.yoy).toBeNull();
    expect(few.summaries['2025']!.yoy).toBeNull();
  });

  it('counts streaks across month boundaries', () => {
    const r = build([raw('2026-01-30'), raw('2026-01-31'), raw('2026-02-01'), raw('2026-02-02'), raw('2026-02-10')]);
    const s = r.summaries['2026']!.streak;
    expect(s.longestActiveDayStreak).toBe(4);
    expect(s.streakStart).toBe('2026-01-30');
    expect(s.streakEnd).toBe('2026-02-02');
  });

  it('counts consecutive active weeks across month boundaries', () => {
    const r = build([raw('2026-01-26'), raw('2026-02-02'), raw('2026-02-09'), raw('2026-03-02')]);
    expect(r.summaries['2026']!.streak.longestWeekStreak).toBe(3);
  });

  it('marks the current year as partial using the export date', () => {
    const r = build([raw('2026-02-01')], '2026-12-24 10:00:00 -0300');
    const s = r.summaries['2026']!;
    expect(s.partialYear).toBe(true);
    expect(s.periodEnd).toBe('2026-12-24');
    expect(s.daysInPeriod).toBe(358);
    expect(s.months[11]!.partial).toBe(true);
    expect(s.heatmap).toHaveLength(365);
  });

  it('builds a 7x24 hour/weekday matrix using local hours', () => {
    const r = build([raw('2026-02-02', '06:30', '07:30'), raw('2026-02-02', '06:00', '06:25')]);
    const s = r.summaries['2026']!;
    expect(s.hourWeekday).toHaveLength(7);
    expect(s.hourWeekday[0]).toHaveLength(24);
    expect(s.hourWeekday[0]![6]).toBe(2); // Monday 06h
    expect(s.peakHour).toBe(6);
    expect(s.timeClub).toBe('early-bird');
  });
});

describe('archetypes', () => {
  it('is deterministic and bounded 0-100', () => {
    const demo = buildDemoData();
    const again = buildDemoData();
    for (const y of demo.years) {
      const a = demo.summaries[String(y)]!.archetype;
      expect(a).toEqual(again.summaries[String(y)]!.archetype);
      for (const v of Object.values(a.attributes)) {
        expect(v).toBeGreaterThanOrEqual(0);
        expect(v).toBeLessThanOrEqual(100);
      }
    }
  });

  it('picks explainable archetypes from inputs', () => {
    const base = { workouts: 200, daysInPeriod: 365, activeDays: 180, durationMin: 9000, morningShare: 0.2, streakWeeks: 10, kcalPerMin: 6, avgDurationMin: 45, longestWeekStreak: 10 };
    const mods = (n: number) => Array.from({ length: n }, (_, i) => ({ modality: 'running', count: 1, durationMin: 1, sharePct: 1, avgDurationMin: 1, energyKcal: null, fitnessPlusCount: 0, i })) as never;
    expect(computeArchetype({ ...base, modalities: mods(7) }).id).toBe('explorer');
    expect(computeArchetype({ ...base, modalities: mods(2), morningShare: 0.8 }).id).toBe('early-bird');
    expect(computeArchetype({ ...base, modalities: mods(2), avgDurationMin: 95 }).id).toBe('endurance');
  });
});

describe('demo dataset', () => {
  const demo = buildDemoData();
  it('is valid against schema version 1 and clearly marked as demo', () => {
    expect(demo.schemaVersion).toBe(SCHEMA_VERSION);
    expect(demo.demo).toBe(true);
    expect(demo.years).toEqual([2025, 2026]);
    for (const y of demo.years) {
      const s = demo.summaries[String(y)]!;
      expect(s.schemaVersion).toBe(1);
      expect(s.workouts).toBeGreaterThan(50);
      expect(s.months).toHaveLength(12);
      expect(s.modalities.length).toBeGreaterThan(3);
    }
    expect(demo.workouts.every((w) => w.day.startsWith(String(w.year)))).toBe(true);
  });
  it('includes simulated overlap audit and divergent steps', () => {
    const a = demo.audit.years.find((y) => y.year === 2026)!;
    expect(a.duplicatesRemoved).toBeGreaterThan(0);
    expect(a.rawWorkouts - a.duplicatesRemoved).toBe(a.keptWorkouts);
    expect(a.overlapPairs[0]!.removedSource).toBe('Google Health');
    expect(demo.summaries['2026']!.steps!.divergent).toBe(true);
    expect(demo.summaries['2026']!.yoy).not.toBeNull();
    expect(demo.summaries['2026']!.fitnessPlusWorkouts).toBeGreaterThan(0);
  });
});
