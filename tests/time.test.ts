import { describe, expect, it } from 'vitest';
import { secondsBetween, startOfLocalDay } from '../src/utils/time';

describe('time utilities', () => {
  it('rounds elapsed active time down to whole seconds', () => {
    expect(secondsBetween(1_000, 6_999)).toBe(5);
  });

  it('does not return negative duration', () => {
    expect(secondsBetween(10_000, 9_000)).toBe(0);
  });

  it('returns local midnight', () => {
    const value = new Date(2026, 11, 3, 17, 42, 5);
    expect(new Date(startOfLocalDay(value)).getHours()).toBe(0);
    expect(new Date(startOfLocalDay(value)).getMinutes()).toBe(0);
  });
});
