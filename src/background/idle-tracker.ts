export class IdleTracker {
  async setThreshold(seconds: number): Promise<void> {
    chrome.idle.setDetectionInterval(Math.max(15, Math.ceil(seconds)));
  }

  async isIdle(thresholdSeconds: number): Promise<boolean> {
    const state = await chrome.idle.queryState(Math.max(15, Math.ceil(thresholdSeconds)));
    return state !== 'active';
  }
}
