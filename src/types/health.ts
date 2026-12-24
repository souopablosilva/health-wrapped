/**
 * Versioned internal contract between the parser (producer) and the UI (consumer).
 * Bump SCHEMA_VERSION whenever a field is removed or changes meaning.
 */
export const SCHEMA_VERSION = 1 as const;

export type ModalityId =
  | 'running' | 'walking' | 'cycling' | 'swimming' | 'strength' | 'functional'
  | 'hiit' | 'yoga' | 'pilates' | 'dance' | 'hiking' | 'rowing' | 'elliptical'
  | 'stairs' | 'core' | 'boxing' | 'martial-arts' | 'soccer' | 'basketball'
  | 'tennis' | 'volleyball' | 'golf' | 'climbing' | 'cross-training'
  | 'cooldown' | 'mind-body' | 'water' | 'winter' | 'skating' | 'other';

/** A workout kept after deduplication. Times are local wall-clock of the workout. */
export interface WorkoutItem {
  id: number;
  /** HKWorkoutActivityType... raw value */
  activityType: string;
  modality: ModalityId;
  sourceName: string;
  /** true when metadata identifies an Apple Fitness+ session (Apple does not export class names). */
  fitnessPlus: boolean;
  /** YYYY-MM-DD in the workout's own time zone */
  day: string;
  year: number;
  /** 0-23 local start hour */
  hour: number;
  /** 0 = Monday ... 6 = Sunday */
  weekday: number;
  startMs: number;
  endMs: number;
  durationMin: number;
  energyKcal: number | null;
  distanceKm: number | null;
  avgHeartRate: number | null;
}

export interface MonthStat {
  /** 1-12 */
  month: number;
  workouts: number;
  durationMin: number;
  energyKcal: number | null;
  activeDays: number;
  /** month extends past the last exported day */
  partial: boolean;
}

export interface HeatmapDay {
  day: string;
  workouts: number;
  durationMin: number;
  exerciseMin: number | null;
}

export interface ModalityStat {
  modality: ModalityId;
  count: number;
  durationMin: number;
  sharePct: number;
  avgDurationMin: number;
  energyKcal: number | null;
  fitnessPlusCount: number;
}

export interface StreakInfo {
  longestActiveDayStreak: number;
  streakStart: string | null;
  streakEnd: string | null;
  /** consecutive ISO weeks with at least one workout */
  longestWeekStreak: number;
  bestWeekStart: string | null;
  bestWeekWorkouts: number;
  bestWeekDurationMin: number;
}

export type TimeClub = 'early-bird' | 'daytime' | 'night-owl';
export type ArchetypeId = 'constant' | 'explorer' | 'endurance' | 'early-bird' | 'powerhouse' | 'balanced';
export type AttributeId = 'consistency' | 'volume' | 'variety' | 'intensity';

export interface ArchetypeResult {
  id: ArchetypeId;
  attributes: Record<AttributeId, number>;
  /** numbers used in the explanation sentence */
  facts: {
    workoutsPerWeek: number;
    modalities: number;
    avgDurationMin: number;
    morningSharePct: number;
    kcalPerMin: number | null;
  };
}

export interface YoYComparison {
  previousYear: number;
  previousWorkouts: number;
  previousDurationMin: number;
  previousActiveDays: number;
  workoutsDeltaPct: number | null;
  durationDeltaPct: number | null;
  activeDaysDeltaPct: number | null;
  /** previous year was exported only partially */
  previousPartial: boolean;
}

export interface RecordWorkout {
  day: string;
  modality: ModalityId;
  durationMin: number;
  energyKcal: number | null;
  distanceKm: number | null;
}

export interface AnnualSummary {
  schemaVersion: typeof SCHEMA_VERSION;
  year: number;
  periodStart: string;
  periodEnd: string;
  daysInPeriod: number;
  partialYear: boolean;
  workouts: number;
  durationMin: number;
  activeDays: number;
  activeEnergyKcal: number | null;
  energySource: 'activity-summary' | 'workouts' | 'none';
  exerciseMin: number | null;
  ringsClosedDays: number | null;
  ringsAvailable: boolean;
  months: MonthStat[];
  peakMonth: number | null;
  heatmap: HeatmapDay[];
  /** [weekday 0=Mon][hour 0-23] workout counts */
  hourWeekday: number[][];
  peakHour: number | null;
  peakWeekday: number | null;
  timeClub: TimeClub;
  timeClubShares: Record<TimeClub, number>;
  streak: StreakInfo;
  modalities: ModalityStat[];
  fitnessPlusWorkouts: number;
  yoy: YoYComparison | null;
  records: {
    longest: RecordWorkout | null;
    mostIntense: RecordWorkout | null;
    biggestDay: { day: string; durationMin: number; workouts: number } | null;
  };
  analogies: {
    marathonsInTime: number;
    weekendsMoving: number;
  };
  archetype: ArchetypeResult;
  steps: StepSummary | null;
  distanceKm: number | null;
}

export interface SourceCoverage {
  sourceName: string;
  kind: 'watch' | 'iphone' | 'other';
  daysCovered: number;
  total: number;
}

export interface StepSummary {
  primarySource: string;
  total: number;
  sources: SourceCoverage[];
  divergent: boolean;
  divergencePct: number | null;
  divergenceLow: string | null;
  divergenceHigh: string | null;
}

export interface OverlapPair {
  keptSource: string;
  removedSource: string;
  count: number;
}

export interface YearAudit {
  year: number;
  rawWorkouts: number;
  keptWorkouts: number;
  duplicatesRemoved: number;
  shortWalksIgnored?: number;
  overlapPairs: OverlapPair[];
  sources?: { sourceName: string; workouts: number }[];
  activitySummaryDaysCovered: number;
  daysInPeriod: number;
  steps: StepSummary | null;
}

export interface AuditReport {
  schemaVersion: typeof SCHEMA_VERSION;
  fileName: string;
  xmlEntryName: string;
  xmlBytes: number;
  recordsScanned: number;
  workoutsScanned: number;
  activitySummariesScanned: number;
  ignoredClinicalFiles: string[];
  sources: { sourceName: string; workouts: number }[];
  years: YearAudit[];
  medicalRecordsIgnored: true;
  heartRateSamplesIgnored: true;
}

/** Root object produced by the worker (or the demo generator). */
export interface WrappedData {
  schemaVersion: typeof SCHEMA_VERSION;
  demo: boolean;
  exportDate: string | null;
  years: number[];
  summaries: Record<string, AnnualSummary>;
  workouts: WorkoutItem[];
  audit: AuditReport;
}
