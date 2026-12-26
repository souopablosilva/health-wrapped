import { describe, expect, it } from 'vitest';
import { buildDemoData } from '../src/data/demo';
import { energyInsight } from '../src/lib/energy';
import type { AnnualSummary, WorkoutItem } from '../src/types/health';

const demo = buildDemoData();

function summary(over: Partial<AnnualSummary>): AnnualSummary {
  return { ...demo.summaries['2026']!, ...over };
}
function workout(year: number, day: string, energyKcal: number | null): WorkoutItem {
  return { ...demo.workouts.find((w) => w.year === year)!, year, day, energyKcal };
}

describe('energyInsight', () => {
  it('uses the parser total from the activity summary and averages over covered days', () => {
    const s = demo.summaries['2026']!;
    const covered = demo.audit.years.find((a) => a.year === 2026)!.activitySummaryDaysCovered;
    const e = energyInsight(s, demo.workouts, covered);
    expect(s.energySource).toBe('activity-summary');
    expect(e.hasData).toBe(true);
    expect(e.totalKcal).toBe(s.activeEnergyKcal);
    expect(e.avgBasis).toBe('covered');
    expect(e.avgDays).toBe(covered);
    expect(e.avgPerDayKcal).toBe(Math.round(s.activeEnergyKcal! / covered));
    const wsum = Math.round(demo.workouts.filter((w) => w.year === 2026).reduce((t, w) => t + (w.energyKcal ?? 0), 0));
    expect(e.workoutKcal).toBe(wsum);
    expect(e.workoutSharePct).toBe(Math.round((wsum / s.activeEnergyKcal!) * 100));
  });

  it('averages per active day and hides the workout share when the source is workouts', () => {
    const s = summary({ energySource: 'workouts', activeEnergyKcal: 12000, activeDays: 40 });
    const e = energyInsight(s, demo.workouts, 0);
    expect(e.avgBasis).toBe('active');
    expect(e.avgPerDayKcal).toBe(300);
    expect(e.workoutKcal).toBeNull();
  });

  it('ignores workouts after the end of a partial year when summing workout energy', () => {
    const s = summary({ energySource: 'activity-summary', activeEnergyKcal: 1000, periodEnd: '2026-06-30' });
    const ws = [workout(2026, '2026-03-01', 200), workout(2026, '2026-07-01', 500), workout(2025, '2025-03-01', 900)];
    expect(energyInsight(s, ws, 100).workoutKcal).toBe(200);
  });

  it('treats null, zero and source none as no data', () => {
    for (const over of [{ activeEnergyKcal: null }, { activeEnergyKcal: 0 }, { energySource: 'none' as const }]) {
      const e = energyInsight(summary(over), demo.workouts, 300);
      expect(e.hasData).toBe(false);
      expect(e.totalKcal).toBeNull();
      expect(e.avgPerDayKcal).toBeNull();
    }
  });
});
