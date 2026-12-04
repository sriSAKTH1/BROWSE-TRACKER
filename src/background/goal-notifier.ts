import { database } from '../database/database';
import { getDashboardOverview } from '../services/dashboard-service';
import type { BrowsingSession, Goal } from '../types/models';
import { startOfLocalDay } from '../utils/time';

const NOTIFIED_KEY = 'browsetrack.goal-notifications';

type NotificationLedger = Record<string, number>;

export class GoalNotifier {
  async check(): Promise<void> {
    const settings = await database.getSettings();
    if (!settings.notificationsEnabled) return;

    const [goals, overview, sessions, stored] = await Promise.all([
      database.listGoals(),
      getDashboardOverview(),
      database.listSessions(),
      chrome.storage.session.get(NOTIFIED_KEY),
    ]);
    const ledger = (stored[NOTIFIED_KEY] ?? {}) as NotificationLedger;
    const now = Date.now();
    const day = startOfLocalDay(new Date(now));

    for (const goal of goals.filter((item) => item.enabled)) {
      const current = this.currentProgress(goal, overview, sessions, now);
      if (current < goal.targetSeconds) continue;
      const period = goal.goalType === 'focus_session' ? goal.startedAt ?? goal.createdAt : day;
      const key = `${goal.id}:${period}`;
      if (ledger[key]) continue;

      const isFocus = goal.goalType === 'focus_session';
      try {
        await chrome.notifications.create(`browsetrack-${key}`, {
          type: 'basic',
          iconUrl: chrome.runtime.getURL('icon.svg'),
          title: isFocus ? 'Focus session complete' : 'Browsing limit reached',
          message: isFocus
            ? `You completed your ${Math.round(goal.targetSeconds / 60)} minute focus session.`
            : `You've reached your ${Math.round(goal.targetSeconds / 60)} minute BrowseTrack limit.`,
          priority: 0,
        });
        ledger[key] = now;
      } catch (error) {
        console.warn('BrowseTrack could not show a goal notification', error);
      }
    }
    await chrome.storage.session.set({ [NOTIFIED_KEY]: ledger });
  }

  private currentProgress(goal: Goal, overview: Awaited<ReturnType<typeof getDashboardOverview>>, sessions: BrowsingSession[], now: number): number {
    if (goal.goalType === 'daily_usage') return overview.totalSeconds;
    if (goal.goalType === 'website_limit') return overview.topWebsites.find((site) => site.domain === goal.domain)?.seconds ?? 0;
    if (goal.goalType === 'category_limit') return overview.categoryBreakdown.find((item) => item.id === goal.categoryId)?.seconds ?? 0;
    const startedAt = goal.startedAt ?? goal.createdAt;
    return sessions
      .filter((session) => (session.endTime ?? now) > startedAt)
      .reduce((total, session) => total + Math.min(session.durationSeconds, Math.max(0, Math.floor(((session.endTime ?? now) - Math.max(session.startTime, startedAt)) / 1000))), 0);
  }
}
