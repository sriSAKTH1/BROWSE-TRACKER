import type { LiveStatus, Settings } from './models';

export type RuntimeMessage =
  | { type: 'GET_LIVE_STATUS' }
  | { type: 'SET_MANUAL_PAUSE'; paused: boolean }
  | { type: 'UPDATE_SETTINGS'; patch: Partial<Omit<Settings, 'id'>> }
  | { type: 'CLEAR_ACTIVITY_DATA' }
  | { type: 'SYNC_TRACKER' }
  | { type: 'RESET_TRACKER' }
  | { type: 'OPEN_DASHBOARD' };

export type RuntimeResponse =
  | { ok: true; status?: LiveStatus }
  | { ok: false; error: string };
