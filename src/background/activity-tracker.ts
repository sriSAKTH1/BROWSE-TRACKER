import { database } from '../database/database';
import type { LiveStatus, Settings } from '../types/models';
import { IdleTracker } from './idle-tracker';
import { GoalNotifier } from './goal-notifier';
import { SessionManager } from './session-manager';
import { getTrackableActiveTab } from './tab-tracker';

const CHECKPOINT_ALARM = 'browsetrack-checkpoint';

export class ActivityTracker {
  private readonly idleTracker = new IdleTracker();
  private readonly sessions = new SessionManager();
  private readonly goalNotifier = new GoalNotifier();
  private workQueue: Promise<void> = Promise.resolve();
  private initialized = false;

  initialize(): Promise<void> {
    return this.enqueue(async () => {
      if (!this.initialized) {
        await database.initialize();
        const settings = await database.getSettings();
        await this.idleTracker.setThreshold(settings.idleThresholdSeconds);
        await this.sessions.hydrate();
        chrome.alarms.create(CHECKPOINT_ALARM, { periodInMinutes: 1 });
        this.initialized = true;
      }
      await this.reconcile('initialize');
    });
  }

  sync(reason: string): Promise<void> {
    return this.enqueue(async () => {
      await this.ensureInitialized();
      await this.reconcile(reason);
    });
  }

  async setManualPause(paused: boolean): Promise<LiveStatus> {
    await this.enqueue(async () => {
      await this.ensureInitialized();
      await this.sessions.setManualPause(paused);
      if (paused) await this.sessions.close(Date.now());
      else await this.reconcile('manual-resume');
    });
    return this.getLiveStatus();
  }

  async getLiveStatus(): Promise<LiveStatus> {
    await this.ensureInitialized();
    const settings = await database.getSettings();
    const state = this.sessions.getState();
    return {
      trackingEnabled: settings.trackingEnabled,
      paused: state.manuallyPaused,
      currentDomain: state.current?.domain ?? null,
      currentTitle: state.current?.title ?? null,
      currentFaviconUrl: state.current?.faviconUrl ?? null,
      currentSessionSeconds: await this.sessions.activeDurationSeconds(Date.now()),
    };
  }

  checkpoint(): Promise<void> {
    return this.sync('alarm');
  }

  async updateSettings(patch: Partial<Omit<Settings, 'id'>>): Promise<void> {
    await this.enqueue(async () => {
      const settings = await database.updateSettings(patch);
      await this.idleTracker.setThreshold(settings.idleThresholdSeconds);
      await this.reconcile('settings-updated');
    });
  }

  async clearActivityData(): Promise<void> {
    await this.enqueue(async () => {
      await this.sessions.close(Date.now());
      await database.clearActivityData();
      await this.reconcile('activity-cleared');
    });
  }

  resetAfterExternalDataChange(): Promise<void> {
    return this.enqueue(async () => {
      await this.sessions.reset();
      await this.reconcile('external-data-reset');
    });
  }

  handleIdleStateChange(state: 'active' | 'idle' | 'locked'): Promise<void> {
    if (state === 'active') return this.sync('idle-resume');
    return this.enqueue(async () => {
      await this.ensureInitialized();
      const settings = await database.getSettings();
      const now = Date.now();
      const idleBegan = Math.max(0, now - settings.idleThresholdSeconds * 1000);
      await this.sessions.close(idleBegan);
      await this.sessions.beginIdle(idleBegan);
    });
  }

  private async ensureInitialized(): Promise<void> {
    if (this.initialized) return;
    await database.initialize();
    const settings = await database.getSettings();
    await this.idleTracker.setThreshold(settings.idleThresholdSeconds);
    await this.sessions.hydrate();
    chrome.alarms.create(CHECKPOINT_ALARM, { periodInMinutes: 1 });
    this.initialized = true;
  }

  private async reconcile(reason: string): Promise<void> {
    const settings = await database.getSettings();
    if (reason === 'alarm') await database.pruneActivity(settings.dataRetentionDays);
    const now = Date.now();
    const state = this.sessions.getState();

    if (!settings.trackingEnabled || state.manuallyPaused) {
      await this.sessions.close(now);
      return;
    }

    if (await this.idleTracker.isIdle(settings.idleThresholdSeconds)) {
      const idleBegan = Math.max(0, now - settings.idleThresholdSeconds * 1000);
      await this.sessions.close(idleBegan);
      await this.sessions.beginIdle(idleBegan);
      return;
    }

    const context = await getTrackableActiveTab(settings);
    if (!context) {
      await this.sessions.close(now);
      return;
    }

    await this.sessions.completeIdle(now);
    const current = this.sessions.getState().current;
    const matchesCurrent = current
      && current.tabId === context.tabId
      && current.windowId === context.windowId
      && current.domain === context.domain;

    if (matchesCurrent) {
      await this.sessions.checkpoint(now);
      await this.goalNotifier.check();
      return;
    }

    await this.sessions.close(now);
    await this.sessions.start(context, now);
    await this.goalNotifier.check();
  }

  private enqueue(task: () => Promise<void>): Promise<void> {
    const next = this.workQueue.then(task, task);
    this.workQueue = next.catch(() => undefined);
    return next;
  }
}

export { CHECKPOINT_ALARM };
