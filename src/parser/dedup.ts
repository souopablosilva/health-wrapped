/**
 * Pure domain logic: local time, workout deduplication, official activity
 * summaries, and step/distance source selection.
 */
import type { ModalityId, OverlapPair, SourceCoverage, StepSummary, WorkoutItem } from '../types/health';
import { detachString, parseHealthTimestamp, type RawActivitySummary, type RawQuantity, type RawWorkout } from './streaming-xml';

export function modalityOf(activityType: string): ModalityId {
  const t = activityType.replace('HKWorkoutActivityType', '');
  const map: Record<string, ModalityId> = {
    Running: 'running', Walking: 'walking', Cycling: 'cycling', HandCycling: 'cycling',
    Swimming: 'swimming', SwimBikeRun: 'swimming',
    TraditionalStrengthTraining: 'strength', FunctionalStrengthTraining: 'functional',
    HighIntensityIntervalTraining: 'hiit', Yoga: 'yoga', Pilates: 'pilates',
    SocialDance: 'dance', CardioDance: 'dance', Dance: 'dance', DanceInspiredTraining: 'dance',
    Hiking: 'hiking', Rowing: 'rowing', Elliptical: 'elliptical', StairClimbing: 'stairs',
    Stairs: 'stairs', StepTraining: 'stairs', CoreTraining: 'core', Boxing: 'boxing',
    Kickboxing: 'boxing', MartialArts: 'martial-arts', Soccer: 'soccer', Basketball: 'basketball',
    Tennis: 'tennis', TableTennis: 'tennis', Badminton: 'tennis', Volleyball: 'volleyball',
    Golf: 'golf', Climbing: 'climbing', CrossTraining: 'cross-training', MixedCardio: 'cross-training',
    Cooldown: 'cooldown', MindAndBody: 'mind-body', Flexibility: 'mind-body', TaiChi: 'mind-body',
    PreparationAndRecovery: 'mind-body', WaterFitness: 'water', WaterPolo: 'water', WaterSports: 'water',
    SurfingSports: 'water', PaddleSports: 'water', SnowSports: 'winter', CrossCountrySkiing: 'winter',
    DownhillSkiing: 'winter', Snowboarding: 'winter', SkatingSports: 'skating',
  };
  return map[t] ?? 'other';
}

export type SourceKind = 'watch' | 'iphone' | 'other';

export function sourceKind(sourceName: string, device = ''): SourceKind {
  const s = (sourceName + ' ' + device).toLowerCase();
  if (/watch/.test(s)) return 'watch';
  if (/iphone|apple health|saúde|health app/.test(s)) return 'iphone';
  return 'other';
}

/** Higher = more trusted native source. */
function nativePriority(w: { sourceName: string; device: string; fitnessPlus: boolean }): number {
  if (w.fitnessPlus) return 3;
  const k = sourceKind(w.sourceName, w.device);
  if (k === 'watch') return 3;
  if (k === 'iphone') return 2;
  return 1;
}

function richness(w: WorkoutItem): number {
  return (w.energyKcal !== null ? 1 : 0) + (w.distanceKm !== null ? 1 : 0) + (w.avgHeartRate !== null ? 1 : 0);
}

interface Candidate extends WorkoutItem { priority: number }

export function toWorkoutItem(r: RawWorkout, id: number): (WorkoutItem & { priority: number }) | null {
  const start = parseHealthTimestamp(r.startDate);
  const end = parseHealthTimestamp(r.endDate);
  if (!start || !end) return null;
  const spanMin = Math.max(0, (end.epochMs - start.epochMs) / 60_000);
  const durationMin = r.duration !== null && r.duration > 0 ? r.duration : spanMin;
  return {
    id,
    activityType: r.activityType,
    modality: modalityOf(r.activityType),
    sourceName: r.sourceName,
    fitnessPlus: r.fitnessPlus,
    day: start.day,
    year: start.year,
    hour: start.hour,
    weekday: start.weekday,
    startMs: start.epochMs,
    endMs: Math.max(end.epochMs, start.epochMs),
    durationMin,
    energyKcal: r.energyKcal,
    distanceKm: r.distanceKm,
    avgHeartRate: r.avgHeartRate,
    priority: nativePriority(r),
  };
}

export const MIN_WALK_DURATION_MIN = 20;

export function isShortWalk(w: Pick<WorkoutItem, 'modality' | 'durationMin'>): boolean {
  return w.modality === 'walking' && w.durationMin < MIN_WALK_DURATION_MIN;
}

export interface DedupResult {
  kept: WorkoutItem[];
  duplicatesRemoved: number;
  shortWalksIgnored: number;
  shortWalksIgnoredByYear: Record<number, number>;
  overlapPairs: OverlapPair[];
  /** duplicates removed, per year of the kept workout's start */
  removedByYear: Record<number, number>;
  rawByYear: Record<number, number>;
  pairsByYear: Record<number, OverlapPair[]>;
  sourcesByYear: Record<number, { sourceName: string; workouts: number }[]>;
}

export const OVERLAP_RATIO = 0.5;

function overlapRatio(a: WorkoutItem, b: WorkoutItem): number {
  const overlap = Math.min(a.endMs, b.endMs) - Math.max(a.startMs, b.startMs);
  if (overlap <= 0) return 0;
  const shorter = Math.min(a.endMs - a.startMs, b.endMs - b.startMs);
  if (shorter <= 0) return overlap > 0 && a.startMs === b.startMs ? 1 : 0;
  return overlap / shorter;
}

function better(a: Candidate, b: Candidate): Candidate {
  if (a.priority !== b.priority) return a.priority > b.priority ? a : b;
  const ra = richness(a), rb = richness(b);
  if (ra !== rb) return ra > rb ? a : b;
  if (a.durationMin !== b.durationMin) return a.durationMin > b.durationMin ? a : b;
  return a.startMs <= b.startMs ? a : b;
}

/**
 * Removes workouts that overlap another by >= 50% of the shorter duration.
 * Keeps the native Apple source (Watch / Fitness+), then the richer record.
 */
export function dedupeWorkouts(input: RawWorkout[]): DedupResult {
  const items: Candidate[] = [];
  const rawByYear: Record<number, number> = {};
  const sourceCountsByYear = new Map<number, Map<string, number>>();
  input.forEach((r, i) => {
    const w = toWorkoutItem(r, i);
    if (!w) return;
    items.push(w);
    rawByYear[w.year] = (rawByYear[w.year] ?? 0) + 1;
    let sm = sourceCountsByYear.get(w.year);
    if (!sm) { sm = new Map(); sourceCountsByYear.set(w.year, sm); }
    sm.set(w.sourceName, (sm.get(w.sourceName) ?? 0) + 1);
  });
  items.sort((a, b) => a.startMs - b.startMs || a.endMs - b.endMs);

  const kept: Candidate[] = [];
  const pairCounts = new Map<string, OverlapPair & { years: Record<number, number> }>();
  const removedByYear: Record<number, number> = {};
  let duplicatesRemoved = 0;

  // Active window of kept items that could still overlap (workouts are rarely > 24h).
  for (const w of items) {
    let dupIndex = -1;
    for (let k = kept.length - 1; k >= 0; k--) {
      const c = kept[k]!;
      if (w.startMs - c.startMs > 48 * 3_600_000) break;
      if (overlapRatio(c, w) >= OVERLAP_RATIO) { dupIndex = k; break; }
    }
    if (dupIndex === -1) {
      kept.push(w);
      continue;
    }
    const c = kept[dupIndex]!;
    const winner = better(c, w);
    const loser = winner === c ? w : c;
    if (winner !== c) kept[dupIndex] = winner;
    duplicatesRemoved++;
    removedByYear[loser.year] = (removedByYear[loser.year] ?? 0) + 1;
    const key = winner.sourceName + '\u0000' + loser.sourceName;
    let p = pairCounts.get(key);
    if (!p) {
      p = { keptSource: winner.sourceName, removedSource: loser.sourceName, count: 0, years: {} };
      pairCounts.set(key, p);
    }
    p.count++;
    p.years[loser.year] = (p.years[loser.year] ?? 0) + 1;
  }

  kept.sort((a, b) => a.startMs - b.startMs);
  const shortWalksIgnoredByYear: Record<number, number> = {};
  let shortWalksIgnored = 0;
  const clean: WorkoutItem[] = [];
  for (const { priority: _p, ...w } of kept) {
    if (isShortWalk(w)) {
      shortWalksIgnored++;
      shortWalksIgnoredByYear[w.year] = (shortWalksIgnoredByYear[w.year] ?? 0) + 1;
      continue;
    }
    clean.push(w);
  }
  const pairs = [...pairCounts.values()].sort((a, b) => b.count - a.count);
  const pairsByYear: Record<number, OverlapPair[]> = {};
  for (const p of pairs) {
    for (const [y, n] of Object.entries(p.years)) {
      (pairsByYear[+y] ??= []).push({ keptSource: p.keptSource, removedSource: p.removedSource, count: n });
    }
  }
  for (const y of Object.keys(pairsByYear)) pairsByYear[+y]!.sort((a, b) => b.count - a.count);
  const sourcesByYear: Record<number, { sourceName: string; workouts: number }[]> = {};
  for (const [y, sm] of sourceCountsByYear) {
    sourcesByYear[y] = [...sm].map(([sourceName, workouts]) => ({ sourceName, workouts })).sort((a, b) => b.workouts - a.workouts);
  }
  return {
    kept: clean,
    duplicatesRemoved,
    shortWalksIgnored,
    shortWalksIgnoredByYear,
    overlapPairs: pairs.map(({ keptSource, removedSource, count }) => ({ keptSource, removedSource, count })),
    removedByYear,
    rawByYear,
    pairsByYear,
    sourcesByYear,
  };
}

// ---------- Activity summaries ----------

export interface DayActivity {
  activeEnergy: number | null;
  exerciseMin: number | null;
  standHours: number | null;
  ringsClosed: boolean | null;
}

/** One ActivitySummary per day (duplicates keep the max value per field). */
export function indexActivitySummaries(list: RawActivitySummary[]): Map<string, DayActivity> {
  const map = new Map<string, DayActivity>();
  for (const a of list) {
    const rings =
      a.activeEnergyGoal && a.exerciseGoal && a.standGoal && a.activeEnergy !== null && a.exerciseMin !== null && a.standHours !== null
        ? a.activeEnergy >= a.activeEnergyGoal && a.exerciseMin >= a.exerciseGoal && a.standHours >= a.standGoal
        : null;
    const prev = map.get(a.date);
    if (!prev) {
      map.set(a.date, { activeEnergy: a.activeEnergy, exerciseMin: a.exerciseMin, standHours: a.standHours, ringsClosed: rings });
    } else {
      prev.activeEnergy = maxN(prev.activeEnergy, a.activeEnergy);
      prev.exerciseMin = maxN(prev.exerciseMin, a.exerciseMin);
      prev.standHours = maxN(prev.standHours, a.standHours);
      if (rings !== null) prev.ringsClosed = (prev.ringsClosed ?? false) || rings;
    }
  }
  return map;
}

function maxN(a: number | null, b: number | null): number | null {
  if (a === null) return b;
  if (b === null) return a;
  return Math.max(a, b);
}

// ---------- Steps / distance by source ----------

type DailyBySource = Map<string, Map<string, number>>;

export function addQuantity(store: DailyBySource, q: RawQuantity): void {
  let m = store.get(q.sourceName);
  if (!m) { m = new Map(); store.set(detachString(q.sourceName), m); }
  const prev = m.get(q.day);
  if (prev === undefined) m.set(detachString(q.day), q.value);
  else m.set(q.day, prev + q.value);
}

export function newQuantityStore(): DailyBySource { return new Map(); }

export const DIVERGENCE_THRESHOLD_PCT = 20;

/**
 * Picks one primary source (highest day coverage; ties prefer Apple Watch, then iPhone)
 * instead of summing sources that count the same steps.
 */
export function summarizeSources(store: DailyBySource, year: number, periodEnd: string): StepSummary | null {
  const prefix = String(year);
  const sources: SourceCoverage[] = [];
  for (const [sourceName, days] of store) {
    let daysCovered = 0;
    let total = 0;
    for (const [day, v] of days) {
      if (day.startsWith(prefix) && day <= periodEnd && v > 0) { daysCovered++; total += v; }
    }
    if (daysCovered > 0) sources.push({ sourceName, kind: sourceKind(sourceName), daysCovered, total: Math.round(total) });
  }
  if (sources.length === 0) return null;
  const rank = (k: SourceCoverage['kind']) => (k === 'watch' ? 2 : k === 'iphone' ? 1 : 0);
  sources.sort((a, b) => b.daysCovered - a.daysCovered || rank(b.kind) - rank(a.kind) || b.total - a.total);
  const primary = sources[0]!;
  const high = sources.filter((s) => s.daysCovered >= 0.5 * primary.daysCovered && s.daysCovered >= 14);
  let divergent = false;
  let divergencePct: number | null = null;
  let low: string | null = null;
  let highName: string | null = null;
  if (high.length >= 2) {
    // Compare daily averages so a source covering fewer days does not look wildly divergent.
    const byAvg = [...high]
      .map((s) => ({ sourceName: s.sourceName, avg: s.daysCovered > 0 ? s.total / s.daysCovered : 0 }))
      .sort((a, b) => a.avg - b.avg);
    const lo = byAvg[0]!, hi = byAvg[byAvg.length - 1]!;
    if (lo.avg > 0) {
      divergencePct = Math.round(((hi.avg - lo.avg) / lo.avg) * 1000) / 10;
      divergent = divergencePct > DIVERGENCE_THRESHOLD_PCT;
      low = lo.sourceName;
      highName = hi.sourceName;
    }
  }
  return {
    primarySource: primary.sourceName,
    total: primary.total,
    sources,
    divergent,
    divergencePct,
    divergenceLow: divergent ? low : null,
    divergenceHigh: divergent ? highName : null,
  };
}

export function primaryDailyDistance(store: DailyBySource, year: number, periodEnd: string): { source: string; byDay: Map<string, number> } | null {
  const s = summarizeSources(store, year, periodEnd);
  if (!s) return null;
  const days = store.get(s.primarySource)!;
  const byDay = new Map<string, number>();
  for (const [d, v] of days) if (d.startsWith(String(year))) byDay.set(d, v);
  return { source: s.primarySource, byDay };
}
