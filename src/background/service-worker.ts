import { ActivityTracker, CHECKPOINT_ALARM } from './activity-tracker';
import type { RuntimeMessage, RuntimeResponse } from '../types/messages';

const tracker = new ActivityTracker();

void tracker.initialize().catch((error: unknown) => console.error('BrowseTrack failed to initialize', error));

chrome.runtime.onStartup.addListener(() => void tracker.initialize());
chrome.runtime.onInstalled.addListener(() => void tracker.initialize());
chrome.tabs.onActivated.addListener(() => void tracker.sync('tab-activated'));
chrome.tabs.onUpdated.addListener((_tabId, changeInfo) => {
  if (changeInfo.url || changeInfo.status === 'complete') void tracker.sync('tab-updated');
});
chrome.tabs.onRemoved.addListener(() => void tracker.sync('tab-removed'));
chrome.windows.onFocusChanged.addListener(() => void tracker.sync('window-focus'));
chrome.idle.onStateChanged.addListener((state) => void tracker.handleIdleStateChange(state));
chrome.alarms.onAlarm.addListener((alarm) => {
  if (alarm.name === CHECKPOINT_ALARM) void tracker.checkpoint();
});
chrome.runtime.onSuspend.addListener(() => void tracker.checkpoint());

chrome.runtime.onMessage.addListener((message: RuntimeMessage, _sender, sendResponse: (response: RuntimeResponse) => void) => {
  void (async () => {
    try {
      if (message.type === 'GET_LIVE_STATUS') {
        sendResponse({ ok: true, status: await tracker.getLiveStatus() });
        return;
      }
      if (message.type === 'SET_MANUAL_PAUSE') {
        sendResponse({ ok: true, status: await tracker.setManualPause(message.paused) });
        return;
      }
      if (message.type === 'UPDATE_SETTINGS') {
        await tracker.updateSettings(message.patch);
        sendResponse({ ok: true, status: await tracker.getLiveStatus() });
        return;
      }
      if (message.type === 'CLEAR_ACTIVITY_DATA') {
        await tracker.clearActivityData();
        sendResponse({ ok: true });
        return;
      }
      if (message.type === 'SYNC_TRACKER') {
        await tracker.sync('external-sync');
        sendResponse({ ok: true, status: await tracker.getLiveStatus() });
        return;
      }
      if (message.type === 'RESET_TRACKER') {
        await tracker.resetAfterExternalDataChange();
        sendResponse({ ok: true, status: await tracker.getLiveStatus() });
        return;
      }
      if (message.type === 'OPEN_DASHBOARD') {
        await chrome.runtime.openOptionsPage();
        sendResponse({ ok: true });
      }
    } catch (error) {
      const detail = error instanceof Error ? error.message : 'Unknown extension error.';
      sendResponse({ ok: false, error: detail });
    }
  })();
  return true;
});
