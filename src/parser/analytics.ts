/**
 * Pure aggregation from deduplicated workouts + activity summaries into
 * one AnnualSummary per calendar year.
 */
import {
  SCHEMA_VERSION,
  type AnnualSummary, type ArchetypeId, type ArchetypeResult, type HeatmapDay, type ModalityStat,
  type MonthStat, type RecordWorkout, type StreakInfo, type TimeClub, type WorkoutItem, type YoYComparison,
} from '../types/health';
import { primaryDailyDistance, summarizeSources, type DayActivity } from './dedup';

export interface AnalyticsInput {
  workouts: WorkoutItem[];
  activity: Map<string, DayActivity>;
  steps: ReturnType<typeof import('./dedup').newQuantityStore>;
  distance: ReturnType<typeof import('./dedup').newQuantityStore>;
  exportDate: string | null;
}

const DAY_MS = 86_400_000;

export function dayToUtc(day: string): number {
  return Date.UTC(+day.slice(0, 4), +day.slice(5, 7) - 1, +day.slice(8, 10));
}
export function utcToDay(ms: number): string {
  return new Date(ms).toISOString().slice(0, 10);
}
export function addDays(day: string, n: number): string {
  return utcToDay(dayToUtc(day) + n * DAY_MS);
}
export function daysBetween(a: string, b: string): number {
  return Math.round((dayToUtc(b) - dayToUtc(a)) / DAY_MS);
}
function isLeap(y: number) { return (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0; }
function mondayOf(day: string): string {
  const wd = (new Date(dayToUtc(day)).getUTCDay() + 6) % 7;
  return addDays(day, -wd);
}
const round1 = (n: number) => Math.round(n * 10) / 10;
const clamp = (n: number, lo = 0, hi = 100) => Math.max(lo, Math.min(hi, n));

export function detectYears(input: AnalyticsInput): number[] {
  const set = new Set<number>();
  for (const w of input.workouts) set.add(w.year);
  return [...set].sort((a, b) => a - b);
}

function periodEndFor(year: number, input: AnalyticsInput): string {
  const yearEnd = `${year}-12-31`;
  const exp = input.exportDate ? input.exportDate.slice(0, 10) : null;
  if (exp && exp.startsWith(String(year)) && exp < yearEnd) return exp;
  // No export date: use the latest day seen in that year.
  if (!exp) {
    let last = `${year}-01-01`;
    for (const w of input.workouts) if (w.year === year && w.day > last) last = w.day;
    for (const d of input.activity.keys()) if (d.startsWith(String(year)) && d > last) last = d;
    return last;
  }
  return yearEnd;
}

interface YearBase {
  year: number;
  periodEnd: string;
  daysInPeriod: number;
  workouts: WorkoutItem[];
  activeDaysSet: Set<string>;
  durationMin: number;
}

function baseFor(year: number, input: AnalyticsInput): YearBase {
  const periodEnd = periodEndFor(year, input);
  const workouts = input.workouts.filter((w) => w.year === year && w.day <= periodEnd);
  const activeDaysSet = new Set(workouts.map((w) => w.day));
  return {
    year, periodEnd,
    daysInPeriod: daysBetween(`${year}-01-01`, periodEnd) + 1,
    workouts,
    activeDaysSet,
    durationMin: workouts.reduce((s, w) => s + w.durationMin, 0),
  };
}

function computeStreak(b: YearBase): StreakInfo {
  const days = [...b.activeDaysSet].sort();
  let best = 0, cur = 0, bestStart: string | null = null, bestEnd: string | null = null, curStart: string | null = null;
  let prev: string | null = null;
  for (const d of days) {
    if (prev && daysBetween(prev, d) === 1) cur++;
    else { cur = 1; curStart = d; }
    if (cur > best) { best = cur; bestStart = curStart; bestEnd = d; }
    prev = d;
  }
  const weeks = new Map<string, { count: number; min: number }>();
  for (const w of b.workouts) {
    const k = mondayOf(w.day);
    const e = weeks.get(k) ?? { count: 0, min: 0 };
    e.count++; e.min += w.durationMin;
    weeks.set(k, e);
  }
  const wk = [...weeks.keys()].sort();
  let wBest = 0, wCur = 0, prevW: string | null = null;
  for (const k of wk) {
    wCur = prevW && daysBetween(prevW, k) === 7 ? wCur + 1 : 1;
    wBest = Math.max(wBest, wCur);
    prevW = k;
  }
  let bestWeekStart: string | null = null, bestWeekWorkouts = 0, bestWeekDurationMin = 0;
  for (const k of wk) {
    const e = weeks.get(k)!;
    if (e.min > bestWeekDurationMin || (e.min === bestWeekDurationMin && e.count > bestWeekWorkouts)) {
      bestWeekStart = k; bestWeekWorkouts = e.count; bestWeekDurationMin = e.min;
    }
  }
  return {
    longestActiveDayStreak: best, streakStart: bestStart, streakEnd: bestEnd,
    longestWeekStreak: wBest, bestWeekStart, bestWeekWorkouts, bestWeekDurationMin: Math.round(bestWeekDurationMin),
  };
}

function modalitiesOf(ws: WorkoutItem[]): ModalityStat[] {
  const m = new Map<string, ModalityStat>();
  const totalMin = ws.reduce((s, w) => s + w.durationMin, 0);
  for (const w of ws) {
    const e = m.get(w.modality) ?? { modality: w.modality, count: 0, durationMin: 0, sharePct: 0, avgDurationMin: 0, energyKcal: null, fitnessPlusCount: 0 };
    e.count++;
    e.durationMin += w.durationMin;
    if (w.energyKcal !== null) e.energyKcal = (e.energyKcal ?? 0) + w.energyKcal;
    if (w.fitnessPlus) e.fitnessPlusCount++;
    m.set(w.modality, e);
  }
  const list = [...m.values()];
  for (const e of list) {
    e.sharePct = totalMin > 0 ? round1((e.durationMin / totalMin) * 100) : 0;
    e.avgDurationMin = round1(e.durationMin / e.count);
    e.durationMin = Math.round(e.durationMin);
    if (e.energyKcal !== null) e.energyKcal = Math.round(e.energyKcal);
  }
  return list.sort((a, b) => b.durationMin - a.durationMin || b.count - a.count || a.modality.localeCompare(b.modality));
}

function clubOf(hour: number): TimeClub {
  if (hour >= 4 && hour < 11) return 'early-bird';
  if (hour >= 11 && hour < 18) return 'daytime';
  return 'night-owl';
}

export function computeArchetype(s: {
  workouts: number; daysInPeriod: number; activeDays: number; durationMin: number; modalities: ModalityStat[];
  morningShare: number; streakWeeks: number; kcalPerMin: number | null; avgDurationMin: number; longestWeekStreak: number;
}): ArchetypeResult {
  const weeks = Math.max(1, s.daysInPeriod / 7);
  const workoutsPerWeek = s.workouts / weeks;
  const activeRatio = s.daysInPeriod ? s.activeDays / s.daysInPeriod : 0;
  const consistency = clamp(Math.round(55 * Math.min(1, workoutsPerWeek / 5) + 25 * Math.min(1, activeRatio / 0.6) + 20 * Math.min(1, s.longestWeekStreak / 26)));
  const hoursPerWeek = s.durationMin / 60 / weeks;
  const volume = clamp(Math.round(100 * Math.min(1, hoursPerWeek / 6)));
  const variety = clamp(Math.round((Math.min(s.modalities.length, 6) / 6) * 100));
  let intensity: number;
  if (s.kcalPerMin !== null) intensity = clamp(Math.round(((s.kcalPerMin - 3) / 8) * 100));
  else intensity = clamp(Math.round(Math.min(1, s.avgDurationMin / 75) * 100));

  const candidates: { id: ArchetypeId; score: number }[] = [
    { id: 'early-bird', score: s.morningShare >= 0.5 ? 0.6 + (s.morningShare - 0.5) * 1.2 : 0 },
    { id: 'explorer', score: s.modalities.length >= 5 ? 0.55 + Math.min(0.3, (s.modalities.length - 5) * 0.06) : 0 },
    { id: 'endurance', score: s.avgDurationMin >= 60 ? 0.55 + Math.min(0.3, (s.avgDurationMin - 60) / 120) : 0 },
    { id: 'powerhouse', score: intensity >= 70 && s.workouts >= 10 ? 0.55 + (intensity - 70) / 100 : 0 },
    { id: 'constant', score: consistency >= 70 ? 0.5 + (consistency - 70) / 80 : 0 },
  ];
  candidates.sort((a, b) => b.score - a.score || a.id.localeCompare(b.id));
  const top = candidates[0]!;
  return {
    id: top.score > 0 ? top.id : 'balanced',
    attributes: { consistency, volume, variety, intensity },
    facts: {
      workoutsPerWeek: round1(workoutsPerWeek),
      modalities: s.modalities.length,
      avgDurationMin: Math.round(s.avgDurationMin),
      morningSharePct: Math.round(s.morningShare * 100),
      kcalPerMin: s.kcalPerMin === null ? null : round1(s.kcalPerMin),
    },
  };
}

function pct(cur: number, prev: number): number | null {
  if (prev <= 0) return null;
  return round1(((cur - prev) / prev) * 100);
}

export function buildAnnualSummaries(input: AnalyticsInput): { years: number[]; summaries: Record<string, AnnualSummary> } {
  const years = detectYears(input);
  const bases = new Map<number, YearBase>();
  for (const y of years) bases.set(y, baseFor(y, input));
  const summaries: Record<string, AnnualSummary> = {};
  for (const y of years) summaries[String(y)] = buildOne(bases.get(y)!, bases.get(y - 1) ?? null, input);
  return { years, summaries };
}

function buildOne(b: YearBase, prev: YearBase | null, input: AnalyticsInput): AnnualSummary {
  const ws = b.workouts;
  const yearStart = `${b.year}-01-01`;

  // Activity summaries within period
  let actDays = 0, actEnergy = 0, actExercise = 0, rings = 0, ringsKnown = 0;
  const actByDay = new Map<string, DayActivity>();
  for (const [d, a] of input.activity) {
    if (!d.startsWith(String(b.year)) || d > b.periodEnd || d < yearStart) continue;
    actByDay.set(d, a);
    actDays++;
    actEnergy += a.activeEnergy ?? 0;
    actExercise += a.exerciseMin ?? 0;
    if (a.ringsClosed !== null) { ringsKnown++; if (a.ringsClosed) rings++; }
  }
  const workoutEnergy = ws.reduce((s, w) => s + (w.energyKcal ?? 0), 0);
  const workoutHasEnergy = ws.some((w) => w.energyKcal !== null);
  const useActivity = actDays >= 14 && actEnergy > 0;
  const energySource: AnnualSummary['energySource'] = useActivity ? 'activity-summary' : workoutHasEnergy ? 'workouts' : 'none';
  const activeEnergyKcal = useActivity ? Math.round(actEnergy) : workoutHasEnergy ? Math.round(workoutEnergy) : null;

  // Months
  const months: MonthStat[] = [];
  for (let m = 1; m <= 12; m++) {
    const mm = String(m).padStart(2, '0');
    const inMonth = ws.filter((w) => w.day.slice(5, 7) === mm);
    let e: number | null = null;
    if (useActivity) {
      e = 0;
      for (const [d, a] of actByDay) if (d.slice(5, 7) === mm) e += a.activeEnergy ?? 0;
      e = Math.round(e);
    } else if (workoutHasEnergy) {
      e = Math.round(inMonth.reduce((s, w) => s + (w.energyKcal ?? 0), 0));
    }
    const lastDayOfMonth = utcToDay(Date.UTC(b.year, m, 0));
    const firstDay = `${b.year}-${mm}-01`;
    months.push({
      month: m,
      workouts: inMonth.length,
      durationMin: Math.round(inMonth.reduce((s, w) => s + w.durationMin, 0)),
      energyKcal: e,
      activeDays: new Set(inMonth.map((w) => w.day)).size,
      partial: firstDay > b.periodEnd ? false : lastDayOfMonth > b.periodEnd,
    });
  }
  let peakMonth: number | null = null;
  for (const m of months) {
    if (m.workouts === 0) continue;
    const cur = peakMonth === null ? null : months[peakMonth - 1]!;
    if (!cur || m.durationMin > cur.durationMin || (m.durationMin === cur.durationMin && m.workouts > cur.workouts)) peakMonth = m.month;
  }

  // Heatmap for the whole calendar year
  const heatmap: HeatmapDay[] = [];
  const perDay = new Map<string, { workouts: number; durationMin: number }>();
  for (const w of ws) {
    const e = perDay.get(w.day) ?? { workouts: 0, durationMin: 0 };
    e.workouts++; e.durationMin += w.durationMin;
    perDay.set(w.day, e);
  }
  const totalDays = isLeap(b.year) ? 366 : 365;
  for (let i = 0; i < totalDays; i++) {
    const day = addDays(yearStart, i);
    const e = perDay.get(day);
    heatmap.push({ day, workouts: e?.workouts ?? 0, durationMin: Math.round(e?.durationMin ?? 0), exerciseMin: actByDay.get(day)?.exerciseMin ?? null });
  }

  // Hour x weekday
  const hourWeekday: number[][] = Array.from({ length: 7 }, () => Array<number>(24).fill(0));
  const hourTotals = Array<number>(24).fill(0);
  const wdTotals = Array<number>(7).fill(0);
  const clubs: Record<TimeClub, number> = { 'early-bird': 0, daytime: 0, 'night-owl': 0 };
  for (const w of ws) {
    hourWeekday[w.weekday]![w.hour]!++;
    hourTotals[w.hour]!++;
    wdTotals[w.weekday]!++;
    clubs[clubOf(w.hour)]++;
  }
  const argmax = (arr: number[]) => (arr.some((v) => v > 0) ? arr.indexOf(Math.max(...arr)) : null);
  const n = ws.length || 1;
  const timeClubShares: Record<TimeClub, number> = {
    'early-bird': Math.round((clubs['early-bird'] / n) * 100),
    daytime: Math.round((clubs.daytime / n) * 100),
    'night-owl': Math.round((clubs['night-owl'] / n) * 100),
  };
  const clubOrder: TimeClub[] = ['early-bird', 'daytime', 'night-owl'];
  const timeClub = clubOrder.reduce((a, c) => (clubs[c] > clubs[a] ? c : a), clubOrder[0]!);

  const modalities = modalitiesOf(ws);
  const streak = computeStreak(b);

  // YoY
  let yoy: YoYComparison | null = null;
  if (prev && (prev.workouts.length >= 5 || prev.activeDaysSet.size >= 14)) {
    yoy = {
      previousYear: prev.year,
      previousWorkouts: prev.workouts.length,
      previousDurationMin: Math.round(prev.durationMin),
      previousActiveDays: prev.activeDaysSet.size,
      workoutsDeltaPct: pct(ws.length, prev.workouts.length),
      durationDeltaPct: pct(b.durationMin, prev.durationMin),
      activeDaysDeltaPct: pct(b.activeDaysSet.size, prev.activeDaysSet.size),
      previousPartial: prev.daysInPeriod < (isLeap(prev.year) ? 366 : 365) - 3,
    };
  }

  // Records
  const rec = (w: WorkoutItem): RecordWorkout => ({ day: w.day, modality: w.modality, durationMin: Math.round(w.durationMin), energyKcal: w.energyKcal === null ? null : Math.round(w.energyKcal), distanceKm: w.distanceKm === null ? null : round1(w.distanceKm) });
  let longest: WorkoutItem | null = null;
  let intense: WorkoutItem | null = null;
  for (const w of ws) {
    if (!longest || w.durationMin > longest.durationMin) longest = w;
    if (w.energyKcal !== null && w.durationMin >= 10 && (!intense || w.energyKcal > intense.energyKcal!)) intense = w;
  }
  let biggestDay: AnnualSummary['records']['biggestDay'] = null;
  for (const [day, e] of perDay) {
    if (!biggestDay || e.durationMin > biggestDay.durationMin) biggestDay = { day, durationMin: Math.round(e.durationMin), workouts: e.workouts };
  }

  const withEnergy = ws.filter((w) => w.energyKcal !== null && w.durationMin > 0);
  const kcalPerMin = withEnergy.length >= 5
    ? withEnergy.reduce((s, w) => s + w.energyKcal!, 0) / withEnergy.reduce((s, w) => s + w.durationMin, 0)
    : null;
  const avgDurationMin = ws.length ? b.durationMin / ws.length : 0;
  const archetype = computeArchetype({
    workouts: ws.length, daysInPeriod: b.daysInPeriod, activeDays: b.activeDaysSet.size, durationMin: b.durationMin,
    modalities, morningShare: ws.length ? clubs['early-bird'] / ws.length : 0, streakWeeks: streak.longestWeekStreak,
    kcalPerMin, avgDurationMin, longestWeekStreak: streak.longestWeekStreak,
  });

  const steps = summarizeSources(input.steps, b.year, b.periodEnd);
  const dist = primaryDailyDistance(input.distance, b.year, b.periodEnd);
  let distanceKm: number | null = null;
  if (dist) {
    distanceKm = 0;
    for (const [d, v] of dist.byDay) if (d <= b.periodEnd) distanceKm += v;
    distanceKm = round1(distanceKm);
  }

  return {
    schemaVersion: SCHEMA_VERSION,
    year: b.year,
    periodStart: yearStart,
    periodEnd: b.periodEnd,
    daysInPeriod: b.daysInPeriod,
    partialYear: b.periodEnd < `${b.year}-12-31`,
    workouts: ws.length,
    durationMin: Math.round(b.durationMin),
    activeDays: b.activeDaysSet.size,
    activeEnergyKcal,
    energySource,
    exerciseMin: actDays >= 14 ? Math.round(actExercise) : null,
    ringsClosedDays: ringsKnown >= 14 ? rings : null,
    ringsAvailable: ringsKnown >= 14,
    months,
    peakMonth,
    heatmap,
    hourWeekday,
    peakHour: argmax(hourTotals),
    peakWeekday: argmax(wdTotals),
    timeClub,
    timeClubShares,
    streak,
    modalities,
    fitnessPlusWorkouts: ws.filter((w) => w.fitnessPlus).length,
    yoy,
    records: { longest: longest ? rec(longest) : null, mostIntense: intense ? rec(intense) : null, biggestDay },
    analogies: {
      marathonsInTime: round1(b.durationMin / 270),
      weekendsMoving: round1(b.durationMin / 60 / 48),
    },
    archetype,
    steps,
    distanceKm,
  };
}
