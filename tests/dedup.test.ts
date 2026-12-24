import { describe, expect, it } from 'vitest';
import { addQuantity, dedupeWorkouts, indexActivitySummaries, modalityOf, newQuantityStore, summarizeSources } from '../src/parser/dedup';
import type { RawWorkout } from '../src/parser/streaming-xml';

function w(p: Partial<RawWorkout> & { startDate: string; endDate: string; sourceName: string }): RawWorkout {
  return {
    activityType: 'HKWorkoutActivityTypeRunning', device: '', duration: null, durationUnit: 'min',
    energyKcal: null, distanceKm: null, avgHeartRate: null, fitnessPlus: false, indoor: false, ...p,
  };
}

describe('workout deduplication', () => {
  it('merges overlapping Watch vs Google Health workouts and keeps the Watch', () => {
    const r = dedupeWorkouts([
      w({ sourceName: 'Google Health', startDate: '2026-02-10 07:01:00 -0300', endDate: '2026-02-10 07:44:00 -0300', duration: 43 }),
      w({ sourceName: 'Apple Watch de Ana', device: 'name:Apple Watch', startDate: '2026-02-10 07:00:00 -0300', endDate: '2026-02-10 07:45:00 -0300', duration: 45, energyKcal: 400 }),
    ]);
    expect(r.kept).toHaveLength(1);
    expect(r.kept[0]!.sourceName).toBe('Apple Watch de Ana');
    expect(r.duplicatesRemoved).toBe(1);
    expect(r.overlapPairs).toEqual([{ keptSource: 'Apple Watch de Ana', removedSource: 'Google Health', count: 1 }]);
    expect(r.removedByYear[2026]).toBe(1);
  });

  it('keeps both when workouts do not overlap enough', () => {
    const r = dedupeWorkouts([
      w({ sourceName: 'Apple Watch', startDate: '2026-02-10 07:00:00 -0300', endDate: '2026-02-10 07:30:00 -0300' }),
      w({ sourceName: 'Strava', startDate: '2026-02-10 07:25:00 -0300', endDate: '2026-02-10 08:30:00 -0300' }),
      w({ sourceName: 'Strava', startDate: '2026-02-10 18:00:00 -0300', endDate: '2026-02-10 19:00:00 -0300' }),
    ]);
    expect(r.kept).toHaveLength(3);
    expect(r.duplicatesRemoved).toBe(0);
  });

  it('breaks ties between third-party duplicates by richer metadata', () => {
    const r = dedupeWorkouts([
      w({ sourceName: 'App A', startDate: '2026-02-10 07:00:00 -0300', endDate: '2026-02-10 08:00:00 -0300' }),
      w({ sourceName: 'App B', startDate: '2026-02-10 07:00:00 -0300', endDate: '2026-02-10 08:00:00 -0300', energyKcal: 500, distanceKm: 10 }),
    ]);
    expect(r.kept).toHaveLength(1);
    expect(r.kept[0]!.sourceName).toBe('App B');
  });

  it('assigns workouts to their local day across midnight UTC', () => {
    const r = dedupeWorkouts([w({ sourceName: 'Apple Watch', startDate: '2026-05-02 22:10:00 -0300', endDate: '2026-05-02 23:00:00 -0300' })]);
    expect(r.kept[0]!.day).toBe('2026-05-02');
    expect(r.kept[0]!.hour).toBe(22);
    expect(r.kept[0]!.weekday).toBe(5);
  });

  it('keeps Fitness+ sessions labeled as Fitness+ without a class name', () => {
    const r = dedupeWorkouts([w({ sourceName: 'Apple Watch', fitnessPlus: true, activityType: 'HKWorkoutActivityTypeYoga', startDate: '2026-05-02 06:10:00 -0300', endDate: '2026-05-02 06:40:00 -0300' })]);
    expect(r.kept[0]!.fitnessPlus).toBe(true);
    expect(r.kept[0]!.modality).toBe('yoga');
    expect(modalityOf('HKWorkoutActivityTypeSomethingNew')).toBe('other');
  });
});

describe('ActivitySummary coverage', () => {
  it('indexes one summary per day and computes closed rings', () => {
    const m = indexActivitySummaries([
      { date: '2026-01-01', activeEnergy: 500, activeEnergyGoal: 400, exerciseMin: 40, exerciseGoal: 30, standHours: 12, standGoal: 12, moveMin: null },
      { date: '2026-01-02', activeEnergy: 100, activeEnergyGoal: 400, exerciseMin: 10, exerciseGoal: 30, standHours: 5, standGoal: 12, moveMin: null },
      { date: '2026-01-02', activeEnergy: 120, activeEnergyGoal: 400, exerciseMin: 10, exerciseGoal: 30, standHours: 5, standGoal: 12, moveMin: null },
    ]);
    expect(m.size).toBe(2);
    expect(m.get('2026-01-01')!.ringsClosed).toBe(true);
    expect(m.get('2026-01-02')!.ringsClosed).toBe(false);
    expect(m.get('2026-01-02')!.activeEnergy).toBe(120);
  });
});

describe('steps by source', () => {
  function store(days: number, sources: Record<string, number>) {
    const s = newQuantityStore();
    for (let i = 1; i <= days; i++) {
      const d = new Date(Date.UTC(2026, 0, i)).toISOString().slice(0, 10);
      for (const [name, v] of Object.entries(sources)) addQuantity(s, { sourceName: name, day: d, value: v, unit: 'count' });
    }
    return s;
  }

  it('picks the highest-coverage source instead of summing duplicates and flags divergence > 20%', () => {
    const s = store(100, { 'Apple Watch de Ana': 10000, 'iPhone de Ana': 6000, 'Google Health': 9000 });
    const r = summarizeSources(s, 2026, '2026-12-31')!;
    expect(r.primarySource).toBe('Apple Watch de Ana');
    expect(r.total).toBe(1_000_000);
    expect(r.divergent).toBe(true);
    expect(r.divergencePct).toBeGreaterThan(20);
    expect(r.sources).toHaveLength(3);
  });

  it('does not flag divergence when sources agree within 20%', () => {
    const s = store(100, { 'Apple Watch de Ana': 10000, 'iPhone de Ana': 9200 });
    const r = summarizeSources(s, 2026, '2026-12-31')!;
    expect(r.divergent).toBe(false);
  });

  it('prefers Apple Watch on equal coverage and returns null without data', () => {
    const s = store(50, { 'iPhone de Ana': 5000, 'Apple Watch de Ana': 5200 });
    expect(summarizeSources(s, 2026, '2026-12-31')!.primarySource).toBe('Apple Watch de Ana');
    expect(summarizeSources(newQuantityStore(), 2026, '2026-12-31')).toBeNull();
  });
});

describe('audit consistency', () => {
  it('counts workout sources per year instead of mixing all years', () => {
    const r = dedupeWorkouts([
      w({ startDate: '2025-12-31 10:00:00 -0300', endDate: '2025-12-31 10:30:00 -0300', sourceName: 'Apple Watch' }),
      w({ startDate: '2026-01-02 10:00:00 -0300', endDate: '2026-01-02 10:30:00 -0300', sourceName: 'Apple Watch' }),
      w({ startDate: '2026-01-02 10:05:00 -0300', endDate: '2026-01-02 10:35:00 -0300', sourceName: 'Google Health' }),
    ]);
    expect(r.rawByYear[2025]).toBe(1);
    expect(r.rawByYear[2026]).toBe(2);
    expect(r.sourcesByYear[2026]).toEqual([
      { sourceName: 'Apple Watch', workouts: 1 },
      { sourceName: 'Google Health', workouts: 1 },
    ]);
  });

  it('compares daily averages rather than raw totals across mismatched day coverage', () => {
    const store = newQuantityStore();
    for (let i = 1; i <= 300; i++) {
      const m = String(Math.floor((i - 1) / 28) + 1).padStart(2, '0');
      const d = String(((i - 1) % 28) + 1).padStart(2, '0');
      addQuantity(store, { sourceName: 'Apple Watch', day: `2026-${m}-${d}`, value: 4800, unit: 'count' });
    }
    for (let i = 1; i <= 180; i++) {
      const m = String(Math.floor((i - 1) / 28) + 1).padStart(2, '0');
      const d = String(((i - 1) % 28) + 1).padStart(2, '0');
      addQuantity(store, { sourceName: 'iPhone', day: `2026-${m}-${d}`, value: 4200, unit: 'count' });
    }
    const res = summarizeSources(store, 2026, '2026-12-31')!;
    expect(res.divergent).toBe(false);
    expect(res.divergencePct).toBeCloseTo(14.3, 1);
  });

  it('ignores walking sessions shorter than 20 minutes while keeping >= 20 min walks and short runs', () => {
    const r = dedupeWorkouts([
      w({ activityType: 'HKWorkoutActivityTypeWalking', duration: 15, startDate: '2026-11-02 05:17:00 -0300', endDate: '2026-11-02 05:32:00 -0300', sourceName: 'Google Health' }),
      w({ activityType: 'HKWorkoutActivityTypeWalking', duration: 19.9, startDate: '2026-11-02 08:02:00 -0300', endDate: '2026-11-02 08:22:00 -0300', sourceName: 'Apple Watch' }),
      w({ activityType: 'HKWorkoutActivityTypeWalking', duration: 20, startDate: '2026-11-02 10:00:00 -0300', endDate: '2026-11-02 10:20:00 -0300', sourceName: 'Apple Watch' }),
      w({ activityType: 'HKWorkoutActivityTypeRunning', duration: 12, startDate: '2026-11-02 18:00:00 -0300', endDate: '2026-11-02 18:12:00 -0300', sourceName: 'Apple Watch' }),
    ]);
    expect(r.kept).toHaveLength(2);
    expect(r.shortWalksIgnored).toBe(2);
    expect(r.shortWalksIgnoredByYear[2026]).toBe(2);
    expect(r.duplicatesRemoved).toBe(0);
  });
});
