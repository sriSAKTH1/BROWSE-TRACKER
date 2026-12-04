import { describe, expect, it } from 'vitest';
import { getDomain, isExcludedDomain, titleForDomain } from '../src/utils/domain';

describe('domain utilities', () => {
  it('normalizes regular web domains without a www prefix', () => {
    expect(getDomain('https://www.docs.example.com/guide?part=1')).toBe('docs.example.com');
  });

  it('rejects browser and non-web URLs', () => {
    expect(getDomain('chrome://extensions/')).toBeNull();
    expect(getDomain('file:///C:/private.txt')).toBeNull();
    expect(getDomain(undefined)).toBeNull();
  });

  it('matches exact and wildcard exclusions', () => {
    expect(isExcludedDomain('mail.example.com', ['*.example.com'])).toBe(true);
    expect(isExcludedDomain('example.com', ['*.example.com'])).toBe(true);
    expect(isExcludedDomain('unrelated.example', ['example.com'])).toBe(false);
  });

  it('uses the domain when a tab has no readable title', () => {
    expect(titleForDomain('', 'example.com')).toBe('example.com');
  });
});
