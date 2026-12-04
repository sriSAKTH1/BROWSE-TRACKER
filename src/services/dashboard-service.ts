import { database } from '../database/database';
import type { BrowsingSession, Category, Goal, OverviewMetrics, Settings, Website } from '../types/models';
import { startOfLocalDay } from '../utils/time';

export interface DailyUsagePoint {
  date: string;
  label: string;
  seconds: number;
}

export interface DashboardOverview extends OverviewMetrics {
  dailyUsage: DailyUsagePoint[];
}

export interface WorkspaceData {
  overview: DashboardOverview;
  websites: Website[];
  sessions: BrowsingSession[];
  categories: Category[];
  goals: Goal[];
  settings: Settings;
}

function dayKey(timestamp: number): string {
  const date = new Date(timestamp);
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

function clampDurationToToday(session: BrowsingSession, dayStart: number, now: number): number {
  const sessionEnd = session.endTime ?? now;
  const start = Math.max(session.startTime, dayStart);
  if (sessionEnd <= start) return 0;
  return Math.min(session.durationSeconds, Math.floor((sessionEnd - start) / 1000));
}

export async function getDashboardOverview(now = Date.now()): Promise<DashboardOverview> {
  await database.initialize();
  const [sessions, logs, categories, websites] = await Promise.all([
    database.listSessions(),
    database.activityLogsSince(startOfLocalDay(new Date(now))),
    database.listCategories(),
    database.listWebsites(),
  ]);
  const dayStart = startOfLocalDay(new Date(now));
  const todaySessions = sessions.filter((session) => (session.endTime ?? now) > dayStart);
  const categoriesById = new Map(categories.map((category) => [category.id, category]));
  const websitesByDomain = new Map(websites.map((website) => [website.domain, website]));
  const perDomain = new Map<string, { seconds: number; visits: number }>();
  const perCategory = new Map<string, number>();
  let totalSeconds = 0;
  let productiveSeconds = 0;
  let distractingSeconds = 0;

  for (const session of todaySessions) {
    const seconds = clampDurationToToday(session, dayStart, now);
    if (seconds <= 0) continue;
    totalSeconds += seconds;
    const currentDomain = perDomain.get(session.domain) ?? { seconds: 0, visits: 0 };
    currentDomain.seconds += seconds;
    currentDomain.visits += 1;
    perDomain.set(session.domain, currentDomain);
    perCategory.set(session.categoryId, (perCategory.get(session.categoryId) ?? 0) + seconds);
    const categoryType = categoriesById.get(session.categoryId)?.type;
    if (categoryType === 'productive') productiveSeconds += seconds;
    if (categoryType === 'distracting') distractingSeconds += seconds;
  }

  const idleSeconds = logs
    .filter((log) => log.activityType === 'idle')
    .reduce((total, log) => total + log.durationSeconds, 0);

  const dailyUsage = Array.from({ length: 7 }, (_, offset) => {
    const date = new Date(dayStart - (6 - offset) * 86_400_000);
    const dateStart = startOfLocalDay(date);
    const dateEnd = dateStart + 86_400_000;
    const seconds = sessions.reduce((total, session) => {
      const end = session.endTime ?? now;
      if (end <= dateStart || session.startTime >= dateEnd) return total;
      const overlapStart = Math.max(session.startTime, dateStart);
      const overlapEnd = Math.min(end, dateEnd);
      const elapsed = Math.max(0, Math.floor((overlapEnd - overlapStart) / 1000));
      return total + Math.min(session.durationSeconds, elapsed);
    }, 0);
    return {
      date: dayKey(dateStart),
      label: new Intl.DateTimeFormat(undefined, { weekday: 'short' }).format(date),
      seconds,
    };
  });

  return {
    totalSeconds,
    activeSeconds: totalSeconds,
    idleSeconds,
    productiveSeconds,
    distractingSeconds,
    websiteCount: perDomain.size,
    topWebsites: [...perDomain.entries()]
      .map(([domain, data]) => {
        const website = websitesByDomain.get(domain);
        return { domain, title: website?.title ?? domain, faviconUrl: website?.faviconUrl, ...data };
      })
      .sort((left, right) => right.seconds - left.seconds)
      .slice(0, 5),
    categoryBreakdown: [...perCategory.entries()]
      .map(([id, seconds]) => {
        const category = categoriesById.get(id);
        return { id, name: category?.name ?? 'Other', color: category?.color ?? '#94A3B8', seconds };
      })
      .sort((left, right) => right.seconds - left.seconds),
    recentSessions: [...todaySessions].sort((left, right) => (right.endTime ?? now) - (left.endTime ?? now)).slice(0, 6),
    dailyUsage,
  };
}

export async function getWorkspaceData(): Promise<WorkspaceData> {
  const [overview, websites, sessions, categories, goals, settings] = await Promise.all([
    getDashboardOverview(), database.listWebsites(), database.listSessions(), database.listCategories(), database.listGoals(), database.getSettings(),
  ]);
  return { overview, websites, sessions, categories, goals, settings };
}

export async function getUsageSeries(days: number, now = Date.now()): Promise<DailyUsagePoint[]> {
  await database.initialize();
  const sessions = await database.listSessions();
  const dayStart = startOfLocalDay(new Date(now));
  return Array.from({ length: days }, (_, index) => {
    const date = new Date(dayStart - (days - 1 - index) * 86_400_000);
    const timestamp = startOfLocalDay(date);
    const dayEnd = timestamp + 86_400_000;
    const seconds = sessions.reduce((total, session) => {
      const end = session.endTime ?? now;
      if (end <= timestamp || session.startTime >= dayEnd) return total;
      const overlap = Math.max(0, Math.floor((Math.min(end, dayEnd) - Math.max(session.startTime, timestamp)) / 1000));
      return total + Math.min(session.durationSeconds, overlap);
    }, 0);
    return {
      date: dayKey(timestamp),
      label: days <= 7 ? new Intl.DateTimeFormat(undefined, { weekday: 'short' }).format(date) : new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric' }).format(date),
      seconds,
    };
  });
}
