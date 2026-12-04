import 'fake-indexeddb/auto';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { database } from '../src/database/database';
import { SessionManager } from '../src/background/session-manager';

const sessionStorage = new Map<string, unknown>();

vi.stubGlobal('chrome', {
  storage: {
    session: {
      get: async (key: string) => ({ [key]: sessionStorage.get(key) }),
      set: async (values: Record<string, unknown>) => { Object.entries(values).forEach(([key, value]) => sessionStorage.set(key, value)); },
      remove: async (key: string) => { sessionStorage.delete(key); },
    },
  },
});

describe('SessionManager', () => {
  beforeAll(async () => {
    await database.initialize();
  });

  it('persists and closes an active session using elapsed timestamps', async () => {
    const manager = new SessionManager();
    await manager.hydrate();
    const started = await manager.start({ tabId: 4, windowId: 7, domain: 'example.com', title: 'Example' }, 1_000);
    await manager.checkpoint(6_900);
    await manager.close(9_400);

    const stored = await database.getSession(started.sessionId);
    expect(stored?.durationSeconds).toBe(8);
    expect(stored?.endTime).toBe(9_400);
    expect(manager.getState().current).toBeNull();
  });

  it('does not add time again when an already-closed session is closed', async () => {
    const manager = new SessionManager();
    await manager.hydrate();
    await manager.close(99_000);
    expect(manager.getState().current).toBeNull();
  });

  it('recovers an in-progress session after service-worker recreation', async () => {
    const firstWorker = new SessionManager();
    await firstWorker.hydrate();
    const started = await firstWorker.start({ tabId: 10, windowId: 11, domain: 'recovery.test', title: 'Recovery' }, 10_000);
    await firstWorker.checkpoint(14_400);

    const restartedWorker = new SessionManager();
    await restartedWorker.hydrate();
    await restartedWorker.close(18_900);

    expect((await database.getSession(started.sessionId))?.durationSeconds).toBe(8);
  });
});
