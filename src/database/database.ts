import { DEFAULT_CATEGORIES } from '../constants/categories';
import type { ActivityLog, BrowsingSession, Category, Goal, Settings, Website } from '../types/models';

const DATABASE_NAME = 'browsetrack';
const DATABASE_VERSION = 1;

type StoreName = 'websites' | 'sessions' | 'activityLogs' | 'categories' | 'goals' | 'settings';

const DEFAULT_SETTINGS: Settings = {
  id: 'app-settings',
  trackingEnabled: true,
  idleThresholdSeconds: 60,
  theme: 'dark',
  dataRetentionDays: 365,
  excludedDomains: ['accounts.google.com'],
  notificationsEnabled: false,
};

function requestAsPromise<T>(request: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error('IndexedDB request failed.'));
  });
}

function transactionDone(transaction: IDBTransaction): Promise<void> {
  return new Promise((resolve, reject) => {
    transaction.oncomplete = () => resolve();
    transaction.onerror = () => reject(transaction.error ?? new Error('IndexedDB transaction failed.'));
    transaction.onabort = () => reject(transaction.error ?? new Error('IndexedDB transaction aborted.'));
  });
}

export class BrowseTrackDatabase {
  private dbPromise: Promise<IDBDatabase> | null = null;

  async initialize(): Promise<void> {
    const database = await this.open();
    const transaction = database.transaction(['categories', 'settings'], 'readwrite');
    const categories = transaction.objectStore('categories');
    const settings = transaction.objectStore('settings');

    for (const category of DEFAULT_CATEGORIES) {
      const current = await requestAsPromise(categories.get(category.id));
      if (!current) categories.put(category);
    }
    const currentSettings = await requestAsPromise(settings.get(DEFAULT_SETTINGS.id));
    if (!currentSettings) settings.put(DEFAULT_SETTINGS);
    await transactionDone(transaction);
    await this.pruneActivity((currentSettings ?? DEFAULT_SETTINGS).dataRetentionDays);
  }

  async getSettings(): Promise<Settings> {
    const database = await this.open();
    const transaction = database.transaction('settings', 'readonly');
    const stored = await requestAsPromise(transaction.objectStore('settings').get(DEFAULT_SETTINGS.id) as IDBRequest<Settings | undefined>);
    return stored ?? DEFAULT_SETTINGS;
  }

  async updateSettings(patch: Partial<Omit<Settings, 'id'>>): Promise<Settings> {
    const current = await this.getSettings();
    const next = { ...current, ...patch };
    const database = await this.open();
    const transaction = database.transaction('settings', 'readwrite');
    transaction.objectStore('settings').put(next);
    await transactionDone(transaction);
    return next;
  }

  async listCategories(): Promise<Category[]> {
    return this.getAll<Category>('categories');
  }

  async getWebsite(domain: string): Promise<Website | undefined> {
    const database = await this.open();
    const transaction = database.transaction('websites', 'readonly');
    return requestAsPromise(transaction.objectStore('websites').get(domain) as IDBRequest<Website | undefined>);
  }

  async upsertWebsite(website: Website): Promise<void> {
    await this.put('websites', website);
  }

  async updateWebsiteCategory(domain: string, categoryId: string): Promise<void> {
    const database = await this.open();
    const transaction = database.transaction(['websites', 'sessions'], 'readwrite');
    const websites = transaction.objectStore('websites');
    const website = await requestAsPromise(websites.get(domain) as IDBRequest<Website | undefined>);
    if (website) websites.put({ ...website, categoryId });
    const sessionStore = transaction.objectStore('sessions');
    const sessionIds = await requestAsPromise(sessionStore.index('domain').getAllKeys(domain));
    for (const id of sessionIds) {
      const session = await requestAsPromise(sessionStore.get(id) as IDBRequest<BrowsingSession | undefined>);
      if (session) sessionStore.put({ ...session, categoryId });
    }
    await transactionDone(transaction);
  }

  async deleteWebsiteActivity(domain: string): Promise<void> {
    const database = await this.open();
    const transaction = database.transaction(['websites', 'sessions', 'activityLogs'], 'readwrite');
    const websites = transaction.objectStore('websites');
    const sessions = transaction.objectStore('sessions').index('domain');
    const logs = transaction.objectStore('activityLogs');
    websites.delete(domain);
    const relatedSessions = await requestAsPromise(sessions.getAllKeys(domain));
    for (const id of relatedSessions) transaction.objectStore('sessions').delete(id);
    const allLogs = await requestAsPromise(logs.getAll() as IDBRequest<ActivityLog[]>);
    for (const log of allLogs) if (log.domain === domain) logs.delete(log.id);
    await transactionDone(transaction);
  }

  async createSession(session: BrowsingSession): Promise<void> {
    await this.put('sessions', session);
  }

  async getSession(id: string): Promise<BrowsingSession | undefined> {
    const database = await this.open();
    const transaction = database.transaction('sessions', 'readonly');
    return requestAsPromise(transaction.objectStore('sessions').get(id) as IDBRequest<BrowsingSession | undefined>);
  }

  async updateSession(id: string, patch: Partial<BrowsingSession>): Promise<void> {
    const database = await this.open();
    const transaction = database.transaction('sessions', 'readwrite');
    const store = transaction.objectStore('sessions');
    const current = await requestAsPromise(store.get(id) as IDBRequest<BrowsingSession | undefined>);
    if (current) store.put({ ...current, ...patch });
    await transactionDone(transaction);
  }

  async addActivityLog(log: ActivityLog): Promise<void> {
    await this.put('activityLogs', log);
  }

  async listGoals(): Promise<Goal[]> {
    return this.getAll<Goal>('goals');
  }

  async saveGoal(goal: Goal): Promise<void> {
    await this.put('goals', goal);
  }

  async deleteGoal(id: string): Promise<void> {
    const database = await this.open();
    const transaction = database.transaction('goals', 'readwrite');
    transaction.objectStore('goals').delete(id);
    await transactionDone(transaction);
  }

  async saveCategory(category: Category): Promise<void> {
    await this.put('categories', category);
  }

  async deleteCustomCategory(id: string, replacementCategoryId: string): Promise<void> {
    const database = await this.open();
    const transaction = database.transaction(['categories', 'websites'], 'readwrite');
    const categoryStore = transaction.objectStore('categories');
    const category = await requestAsPromise(categoryStore.get(id) as IDBRequest<Category | undefined>);
    if (!category || category.isDefault) {
      transaction.abort();
      throw new Error('Default categories cannot be removed.');
    }
    const websiteStore = transaction.objectStore('websites');
    const websites = await requestAsPromise(websiteStore.getAll() as IDBRequest<Website[]>);
    for (const website of websites) {
      if (website.categoryId === id) websiteStore.put({ ...website, categoryId: replacementCategoryId });
    }
    categoryStore.delete(id);
    await transactionDone(transaction);
  }

  async sessionsSince(timestamp: number): Promise<BrowsingSession[]> {
    const database = await this.open();
    const transaction = database.transaction('sessions', 'readonly');
    const index = transaction.objectStore('sessions').index('startTime');
    return requestAsPromise(index.getAll(IDBKeyRange.lowerBound(timestamp)) as IDBRequest<BrowsingSession[]>);
  }

  async activityLogsSince(timestamp: number): Promise<ActivityLog[]> {
    const database = await this.open();
    const transaction = database.transaction('activityLogs', 'readonly');
    const index = transaction.objectStore('activityLogs').index('timestamp');
    return requestAsPromise(index.getAll(IDBKeyRange.lowerBound(timestamp)) as IDBRequest<ActivityLog[]>);
  }

  async listWebsites(): Promise<Website[]> {
    return this.getAll<Website>('websites');
  }

  async listSessions(): Promise<BrowsingSession[]> {
    return this.getAll<BrowsingSession>('sessions');
  }

  async listActivityLogs(): Promise<ActivityLog[]> {
    return this.getAll<ActivityLog>('activityLogs');
  }

  async clearActivityData(): Promise<void> {
    const database = await this.open();
    const transaction = database.transaction(['websites', 'sessions', 'activityLogs'], 'readwrite');
    transaction.objectStore('websites').clear();
    transaction.objectStore('sessions').clear();
    transaction.objectStore('activityLogs').clear();
    await transactionDone(transaction);
  }

  async pruneActivity(retentionDays: number): Promise<void> {
    if (retentionDays <= 0) return;
    const cutoff = Date.now() - retentionDays * 86_400_000;
    const database = await this.open();
    const transaction = database.transaction(['websites', 'sessions', 'activityLogs'], 'readwrite');
    const [websites, sessions, logs] = await Promise.all([
      requestAsPromise(transaction.objectStore('websites').getAll() as IDBRequest<Website[]>),
      requestAsPromise(transaction.objectStore('sessions').getAll() as IDBRequest<BrowsingSession[]>),
      requestAsPromise(transaction.objectStore('activityLogs').getAll() as IDBRequest<ActivityLog[]>),
    ]);
    const websiteStore = transaction.objectStore('websites');
    const sessionStore = transaction.objectStore('sessions');
    const logStore = transaction.objectStore('activityLogs');
    for (const website of websites) if (website.lastVisited < cutoff) websiteStore.delete(website.id);
    for (const session of sessions) if (session.endTime !== null && session.endTime < cutoff) sessionStore.delete(session.id);
    for (const log of logs) if (log.timestamp < cutoff) logStore.delete(log.id);
    await transactionDone(transaction);
  }

  async resetSettings(): Promise<Settings> {
    const database = await this.open();
    const transaction = database.transaction('settings', 'readwrite');
    transaction.objectStore('settings').put(DEFAULT_SETTINGS);
    await transactionDone(transaction);
    return DEFAULT_SETTINGS;
  }

  async exportBackup(): Promise<{ version: 1; exportedAt: number; websites: Website[]; sessions: BrowsingSession[]; activityLogs: ActivityLog[]; categories: Category[]; goals: Goal[]; settings: Settings }> {
    const [websites, sessions, activityLogs, categories, goals, settings] = await Promise.all([
      this.listWebsites(), this.listSessions(), this.listActivityLogs(), this.listCategories(), this.listGoals(), this.getSettings(),
    ]);
    return { version: 1, exportedAt: Date.now(), websites, sessions, activityLogs, categories, goals, settings };
  }

  async importBackup(input: unknown): Promise<void> {
    if (!isBackup(input)) throw new Error('This file is not a valid BrowseTrack backup.');
    const backup = input;
    const database = await this.open();
    const transaction = database.transaction(['websites', 'sessions', 'activityLogs', 'categories', 'goals', 'settings'], 'readwrite');
    const stores: StoreName[] = ['websites', 'sessions', 'activityLogs', 'categories', 'goals', 'settings'];
    for (const store of stores) transaction.objectStore(store).clear();
    for (const website of backup.websites) transaction.objectStore('websites').put(website);
    for (const session of backup.sessions) transaction.objectStore('sessions').put(session);
    for (const log of backup.activityLogs) transaction.objectStore('activityLogs').put(log);
    for (const category of backup.categories) transaction.objectStore('categories').put(category);
    for (const goal of backup.goals) transaction.objectStore('goals').put(goal);
    transaction.objectStore('settings').put(backup.settings);
    await transactionDone(transaction);
    await this.initialize();
  }

  private async getAll<T>(storeName: StoreName): Promise<T[]> {
    const database = await this.open();
    const transaction = database.transaction(storeName, 'readonly');
    return requestAsPromise(transaction.objectStore(storeName).getAll() as IDBRequest<T[]>);
  }

  private async put(storeName: StoreName, value: Website | BrowsingSession | ActivityLog | Category | Goal | Settings): Promise<void> {
    const database = await this.open();
    const transaction = database.transaction(storeName, 'readwrite');
    transaction.objectStore(storeName).put(value);
    await transactionDone(transaction);
  }

  private open(): Promise<IDBDatabase> {
    if (this.dbPromise) return this.dbPromise;
    this.dbPromise = new Promise((resolve, reject) => {
      const request = indexedDB.open(DATABASE_NAME, DATABASE_VERSION);
      request.onerror = () => reject(request.error ?? new Error('Unable to open BrowseTrack storage.'));
      request.onupgradeneeded = () => {
        const database = request.result;
        if (!database.objectStoreNames.contains('websites')) database.createObjectStore('websites', { keyPath: 'id' });
        if (!database.objectStoreNames.contains('sessions')) {
          const store = database.createObjectStore('sessions', { keyPath: 'id' });
          store.createIndex('startTime', 'startTime');
          store.createIndex('domain', 'domain');
        }
        if (!database.objectStoreNames.contains('activityLogs')) {
          const store = database.createObjectStore('activityLogs', { keyPath: 'id' });
          store.createIndex('timestamp', 'timestamp');
        }
        if (!database.objectStoreNames.contains('categories')) database.createObjectStore('categories', { keyPath: 'id' });
        if (!database.objectStoreNames.contains('goals')) database.createObjectStore('goals', { keyPath: 'id' });
        if (!database.objectStoreNames.contains('settings')) database.createObjectStore('settings', { keyPath: 'id' });
      };
      request.onsuccess = () => resolve(request.result);
    });
    return this.dbPromise;
  }
}

export const database = new BrowseTrackDatabase();

type Backup = { version: 1; websites: Website[]; sessions: BrowsingSession[]; activityLogs: ActivityLog[]; categories: Category[]; goals: Goal[]; settings: Settings };

function isBackup(value: unknown): value is Backup {
  if (!value || typeof value !== 'object') return false;
  const candidate = value as Partial<Backup>;
  return candidate.version === 1
    && Array.isArray(candidate.websites)
    && Array.isArray(candidate.sessions)
    && Array.isArray(candidate.activityLogs)
    && Array.isArray(candidate.categories)
    && Array.isArray(candidate.goals)
    && Boolean(candidate.settings && typeof candidate.settings === 'object');
}
