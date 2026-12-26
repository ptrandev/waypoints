import { describe, expect, it } from 'vitest';
import { dayOfMonth, longDate, shortDate, stopCount, weekday } from './format.js';

describe('date helpers', () => {
  it('formats a plain YYYY-MM-DD string in local time', () => {
    expect(shortDate('2026-07-10')).toBe('Jul 10');
    expect(weekday('2026-07-10')).toBe('Fri');
    expect(dayOfMonth('2026-07-10')).toBe('10');
    expect(longDate('2026-07-10')).toBe('Friday, July 10');
  });

  it('keeps the first of the month on its own day', () => {
    expect(shortDate('2026-01-01')).toBe('Jan 1');
    expect(weekday('2026-01-01')).toBe('Thu');
  });
});

describe('stopCount', () => {
  it('uses the singular for one stop', () => {
    expect(stopCount(1)).toBe('1 stop');
  });

  it('uses the plural for every other count', () => {
    expect(stopCount(0)).toBe('0 stops');
    expect(stopCount(4)).toBe('4 stops');
  });
});
