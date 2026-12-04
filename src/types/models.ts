export type CategoryKind = 'productive' | 'distracting' | 'neutral';
export type ThemePreference = 'system' | 'dark' | 'light';
export type ActivityType = 'idle' | 'tracking_paused';

export interface Website {
  id: string;
  domain: string;
  title: string;
  faviconUrl?: string;
  categoryId: string;
  firstVisited: number;
  lastVisited: number;
  visitCount: number;
}

export interface BrowsingSession {
  id: string;
  domain: string;
  title: string;
  faviconUrl?: string;
  tabId: number;
  windowId: number;
  startTime: number;
  endTime: number | null;
  durationSeconds: number;
  categoryId: string;
}

export interface ActivityLog {
  id: string;
  timestamp: number;
  activityType: ActivityType;
  domain?: string;
  durationSeconds: number;
}

export interface Category {
  id: string;
  name: string;
  color: string;
  type: CategoryKind;
  isDefault: boolean;
}

export interface Goal {
  id: string;
  goalType: 'daily_usage' | 'website_limit' | 'category_limit' | 'focus_session';
  targetSeconds: number;
  domain?: string;
  categoryId?: string;
  enabled: boolean;
  createdAt: number;
  startedAt?: number;
}

export interface Settings {
  id: 'app-settings';
  trackingEnabled: boolean;
  idleThresholdSeconds: number;
  theme: ThemePreference;
  dataRetentionDays: number;
  excludedDomains: string[];
  notificationsEnabled: boolean;
}

export interface ActiveSessionState {
  sessionId: string;
  domain: string;
  title: string;
  faviconUrl?: string;
  tabId: number;
  windowId: number;
  categoryId: string;
  startedAt: number;
  lastAccountedAt: number;
}

export interface TrackingState {
  current: ActiveSessionState | null;
  idleStartedAt: number | null;
  manuallyPaused: boolean;
  initialized: boolean;
}

export interface LiveStatus {
  trackingEnabled: boolean;
  paused: boolean;
  currentDomain: string | null;
  currentTitle: string | null;
  currentFaviconUrl: string | null;
  currentSessionSeconds: number;
}

export interface OverviewMetrics {
  totalSeconds: number;
  activeSeconds: number;
  idleSeconds: number;
  productiveSeconds: number;
  distractingSeconds: number;
  websiteCount: number;
  topWebsites: Array<{ domain: string; title: string; faviconUrl?: string; seconds: number; visits: number }>;
  categoryBreakdown: Array<{ id: string; name: string; color: string; seconds: number }>;
  recentSessions: BrowsingSession[];
}
