import type { Settings } from '../types/models';
import { getDomain, isExcludedDomain, titleForDomain } from '../utils/domain';

export interface ActiveTabContext {
  tabId: number;
  windowId: number;
  domain: string;
  title: string;
  faviconUrl?: string;
}

export async function getTrackableActiveTab(settings: Settings): Promise<ActiveTabContext | null> {
  const window = await chrome.windows.getLastFocused();
  if (window.id === chrome.windows.WINDOW_ID_NONE || window.id === undefined) return null;

  const tabs = await chrome.tabs.query({ active: true, windowId: window.id });
  const tab = tabs[0];
  if (!tab?.id || tab.windowId === undefined) return null;

  const domain = getDomain(tab.url);
  if (!domain || isExcludedDomain(domain, settings.excludedDomains)) return null;

  return {
    tabId: tab.id,
    windowId: tab.windowId,
    domain,
    title: titleForDomain(tab.title, domain),
    faviconUrl: tab.favIconUrl,
  };
}
