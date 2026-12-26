/**
 * Display model for the year's active energy (calories burned).
 * The total comes straight from the parser (AnnualSummary);
 * this only derives the averages and the workout share shown next to it.
 */
import type { AnnualSummary, WorkoutItem } from '../types/health';

export interface EnergyInsight {
  /** false when the year has no usable energy data (null or 0) */
  hasData: boolean;
  totalKcal: number | null;
  /** average per day covered by the activity summary, or per active day when the source is workouts */
  avgPerDayKcal: number | null;
  avgDays: number;
  avgBasis: 'covered' | 'active' | null;
  /** energy recorded inside workouts; only when the total comes from the activity summary */
  workoutKcal: number | null;
  /** share of the total recorded inside workouts, 0-100 */
  workoutSharePct: number | null;
}

export function energyInsight(s: AnnualSummary, workouts: WorkoutItem[], coveredDays: number | undefined): EnergyInsight {
  const total = s.activeEnergyKcal;
  const hasData = total !== null && total > 0 && s.energySource !== 'none';
  const none: EnergyInsight = {
    hasData: false, totalKcal: null, avgPerDayKcal: null, avgDays: 0, avgBasis: null, workoutKcal: null, workoutSharePct: null,
  };
  if (!hasData || total === null) return none;

  let avgPerDayKcal: number | null = null;
  let avgDays = 0;
  let avgBasis: EnergyInsight['avgBasis'] = null;
  if (s.energySource === 'activity-summary') {
    avgDays = coveredDays && coveredDays > 0 ? coveredDays : s.daysInPeriod;
    avgBasis = 'covered';
  } else if (s.activeDays > 0) {
    avgDays = s.activeDays;
    avgBasis = 'active';
  }
  if (avgDays > 0) avgPerDayKcal = Math.round(total / avgDays);

  let workoutKcal: number | null = null;
  let workoutSharePct: number | null = null;
  if (s.energySource === 'activity-summary') {
    const yearWorkouts = workouts.filter((w) => w.year === s.year && w.day <= s.periodEnd);
    if (yearWorkouts.some((w) => w.energyKcal !== null)) {
      workoutKcal = Math.round(yearWorkouts.reduce((t, w) => t + (w.energyKcal ?? 0), 0));
      workoutSharePct = Math.round((workoutKcal / total) * 100);
    }
  }

  return { hasData: true, totalKcal: total, avgPerDayKcal, avgDays, avgBasis, workoutKcal, workoutSharePct };
}
