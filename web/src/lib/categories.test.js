import { describe, expect, it } from 'vitest';
import { CATEGORIES, categoryMeta } from './categories.js';

describe('CATEGORIES', () => {
  it('gives every entry a key, emoji, label, and color', () => {
    for (const c of CATEGORIES) {
      expect(typeof c.key).toBe('string');
      expect(c.key.length).toBeGreaterThan(0);
      expect(typeof c.emoji).toBe('string');
      expect(c.emoji.length).toBeGreaterThan(0);
      expect(typeof c.label).toBe('string');
      expect(c.label.length).toBeGreaterThan(0);
      expect(typeof c.color).toBe('string');
      expect(c.color).toMatch(/^#[0-9a-f]{6}$/i);
    }
  });

  it('never repeats a key', () => {
    const keys = CATEGORIES.map(c => c.key);
    expect(new Set(keys).size).toBe(keys.length);
  });
});

describe('categoryMeta', () => {
  it('returns the matching entry for a known key', () => {
    expect(categoryMeta('food')).toEqual({ key: 'food', emoji: '🍜', label: 'Food', color: '#e85d04' });
  });

  it('returns the other fallback for an unknown key', () => {
    expect(categoryMeta('not-a-real-category')).toEqual({ key: 'other', emoji: '📍', label: 'Other', color: '#7a7a7a' });
  });

  it('returns the other fallback for undefined', () => {
    expect(categoryMeta(undefined)).toEqual({ key: 'other', emoji: '📍', label: 'Other', color: '#7a7a7a' });
  });
});
