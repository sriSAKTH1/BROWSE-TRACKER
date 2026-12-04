import type { ThemePreference } from '../types/models';

export type ResolvedTheme = 'dark' | 'light';

export function resolveTheme(theme: ThemePreference): ResolvedTheme {
  if (theme !== 'system') return theme;
  return window.matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark';
}
