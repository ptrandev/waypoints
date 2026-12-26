import { describe, expect, it } from 'vitest';
import { allergyFlag, allergyLabel, allergyNote, costBrief } from './brief.js';

const flag = (allergy, category = 'food', allergies = ['mussels']) => allergyFlag({ category, allergy }, allergies);

describe('allergyFlag', () => {
  it('repeats the level that the note states', () => {
    expect(flag('High. A brasserie raw bar.')).toBe('Mussels: high risk');
    expect(flag('Medium to high. Declare it.')).toBe('Mussels: medium to high risk');
    expect(flag('Low to medium. Confirm any seafood dish.')).toBe('Mussels: low to medium risk');
  });

  it('stays quiet only when the note is clear from start to end', () => {
    expect(flag('None.')).toBeNull();
    expect(flag('No mussel risk.')).toBeNull();
    expect(flag('Low. Syrian menus are not mussel-driven.')).toBeNull();
    expect(flag('Mussel-safe (all pork, wheat and soy).')).toBeNull();
  });

  it.each([
    'None for the oysters themselves. A mixed raw plateau, if served, includes mussels as standard.',
    'Low. Full menu unverified.',
    'None expected at a bakery counter, but the menu was not read.',
    'The oysters are safe in themselves, but the shucking board is the mussel risk.',
    'It lists one mussel dish, on an otherwise clear menu.',
  ])('sends the reader to the note: %s', note => {
    expect(flag(note)).toBe('Mussels: read the note');
  });

  it('says so when nobody checked a food place', () => {
    expect(flag(undefined)).toBe('Mussels not checked');
    expect(flag(undefined, 'vinyl')).toBeNull();
  });

  it('names several allergies together, and shows nothing on a trip with none', () => {
    expect(flag(undefined, 'food', ['peanuts', 'milk'])).toBe('Allergies not checked');
    expect(flag('High.', 'food', [])).toBeNull();
    expect(allergyFlag({ category: 'food' })).toBeNull();
    expect(allergyLabel(['tree nuts'])).toBe('Tree nuts');
  });
});

describe('allergyNote', () => {
  it('gives the note, or says that nobody checked', () => {
    expect(allergyNote({ category: 'food', allergy: 'Low.' }, ['mussels'])).toBe('Low.');
    expect(allergyNote({ category: 'food' }, ['mussels'])).toBe('Not checked. Ask before you order.');
    expect(allergyNote({ category: 'vinyl' }, ['mussels'])).toBeNull();
    expect(allergyNote({ category: 'food', allergy: 'Low.' })).toBeNull();
  });
});

describe('costBrief', () => {
  it('keeps a price and drops a cost with no price', () => {
    expect(costBrief('C$12 per dozen')).toBe('C$12 per dozen');
    expect(costBrief('Free to enter')).toBe('Free to enter');
    expect(costBrief(20)).toBe('20');
    expect(costBrief('Varies')).toBeNull();
    expect(costBrief(undefined)).toBeNull();
  });
});
