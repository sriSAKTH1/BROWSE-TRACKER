import { OTHER_CATEGORY_ID } from '../constants/categories';
import { database } from '../database/database';
import type { ActiveSessionState, BrowsingSession, TrackingState } from '../types/models';
import { secondsBetween } from '../utils/time';
import type { ActiveTabContext } from './tab-tracker';

const STATE_KEY = 'browsetrack.tracking-state';

const EMPTY_STATE: TrackingState = {
  current: null,
  idleStartedAt: null,
  manuallyPaused: false,
  initialized: false,
};

function newId(): string {
  return crypto.randomUUID();
}

export class SessionManager {
  private state: TrackingState = { ...EMPTY_STATE };

  async hydrate(): Promise<TrackingState> {
    const stored = await chrome.storage.session.get(STATE_KEY);
    const recovered = stored[STATE_KEY] as TrackingState | undefined;
    this.state = recovered ? { ...EMPTY_STATE, ...recovered, initialized: true } : { ...EMPTY_STATE, initialized: true };
    return this.state;
  }

  getState(): TrackingState {
    return this.state;
  }

  async setManualPause(paused: boolean): Promise<void> {
    this.state.manuallyPaused = paused;
    await this.persist();
  }

  async reset(): Promise<void> {
    this.state = { ...EMPTY_STATE, initialized: true };
    await chrome.storage.session.remove(STATE_KEY);
  }

  async start(context: ActiveTabContext, now: number): Promise<ActiveSessionState> {
    const existingWebsite = await database.getWebsite(context.domain);
    const categoryId = existingWebsite?.categoryId ?? OTHER_CATEGORY_ID;
    const website = {
      id: context.domain,
      domain: context.domain,
      title: context.title,
      faviconUrl: context.faviconUrl ?? existingWebsite?.faviconUrl,
      categoryId,
      firstVisited: existingWebsite?.firstVisited ?? now,
      lastVisited: now,
      visitCount: (existingWebsite?.visitCount ?? 0) + 1,
    };
    await database.upsertWebsite(website);

    const current: ActiveSessionState = {
      sessionId: newId(),
      domain: context.domain,
      title: context.title,
      faviconUrl: context.faviconUrl ?? existingWebsite?.faviconUrl,
      tabId: context.tabId,
      windowId: context.windowId,
      categoryId,
      startedAt: now,
      lastAccountedAt: now,
    };
    const session: BrowsingSession = {
      id: current.sessionId,
      domain: current.domain,
      title: current.title,
      faviconUrl: current.faviconUrl,
      tabId: current.tabId,
      windowId: current.windowId,
      startTime: now,
      endTime: null,
      durationSeconds: 0,
      categoryId,
    };
    await database.createSession(session);
    this.state.current = current;
    await this.persist();
    return current;
  }

  async checkpoint(now: number): Promise<void> {
    const current = this.state.current;
    if (!current) return;

    const elapsedSeconds = secondsBetween(current.startedAt, now);
    const session = await database.getSession(current.sessionId);
    if (session) {
      await database.updateSession(current.sessionId, {
        durationSeconds: Math.max(session.durationSeconds, elapsedSeconds),
        endTime: now,
      });
    }
    current.lastAccountedAt = now;
    await this.persist();
  }

  async close(now: number): Promise<void> {
    const current = this.state.current;
    if (!current) return;
    await this.checkpoint(now);
    await database.updateSession(current.sessionId, { endTime: now });
    this.state.current = null;
    await this.persist();
  }

  async beginIdle(at: number): Promise<void> {
    if (this.state.idleStartedAt === null) {
      this.state.idleStartedAt = at;
      await this.persist();
    }
  }

  async completeIdle(now: number): Promise<void> {
    const idleStartedAt = this.state.idleStartedAt;
    if (idleStartedAt === null) return;
    const durationSeconds = secondsBetween(idleStartedAt, now);
    if (durationSeconds > 0) {
      await database.addActivityLog({
        id: newId(),
        timestamp: idleStartedAt,
        activityType: 'idle',
        durationSeconds,
      });
    }
    this.state.idleStartedAt = null;
    await this.persist();
  }

  async activeDurationSeconds(now: number): Promise<number> {
    const current = this.state.current;
    if (!current) return 0;
    const session = await database.getSession(current.sessionId);
    return Math.max(session?.durationSeconds ?? 0, secondsBetween(current.startedAt, now));
  }

  private async persist(): Promise<void> {
    await chrome.storage.session.set({ [STATE_KEY]: this.state });
  }
}
