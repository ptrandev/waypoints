import { describe, expect, it } from 'vitest';
import { nextStopIndex, parseAt, tripNow, tripPhase, untilLabel } from './clock.js';
import { distanceLabel, metres, withoutFarPoints } from './geo.js';
import { directionsUrl, searchLinks } from './links.js';
import { stopPins } from './mapLayers.js';
import { areaOf, nearby } from './tripModel.js';
import { readUrl, urlFor } from './url.js';

const cafe = { name: 'Café', nameLocal: '咖啡', lat: 39.9, lng: 116.4, address: '1 Rd', city: 'bj' };

describe('clock', () => {
  it('uses the time zone of the trip, not of the phone', () => {
    const instant = new Date('2026-07-09T17:30:00Z');
    expect(tripNow('Asia/Shanghai', instant)).toEqual({ date: '2026-07-10', time: '01:30' });
    expect(tripNow('America/Toronto', instant)).toEqual({ date: '2026-07-09', time: '13:30' });
  });

  const day = { date: '2026-10-09', stops: [{ time: '09:00' }, { time: null }, { time: '12:00' }] };
  it.each([['08:00', 0], ['09:00', 1], ['11:59', 1], ['12:00', 2], ['23:00', 2]])('at %s, the next stop is %i', (time, index) => {
    expect(nextStopIndex(day, { date: '2026-10-09', time })).toBe(index);
  });

  it('starts at the first stop on another day, and has none on an open day', () => {
    expect(nextStopIndex(day, { date: '2026-10-10', time: '11:00' })).toBe(0);
    expect(nextStopIndex({ date: 'x', stops: [] }, { date: 'x', time: '11:00' })).toBe(-1);
  });

  it('knows a gap day inside the trip', () => {
    const days = [{ date: '2026-10-09' }, { date: '2026-10-11' }];
    expect(tripPhase(days, { date: '2026-10-10' })).toEqual({ phase: 'during', date: '2026-10-11' });
    expect(tripPhase([], { date: '2026-10-10' })).toEqual({ phase: 'before', date: null });
  });

  it('writes a wait in words, and rejects a bad rehearsal time', () => {
    expect(untilLabel('12:10', { time: '11:00' })).toBe('in 1 h 10 min');
    expect(untilLabel('12:00', { time: '12:00' })).toBeNull();
    expect(parseAt('tomorrow')).toBeNull();
  });
});

describe('geo', () => {
  it('measures and rounds a distance', () => {
    expect(Math.round(metres({ lat: 0, lng: 0 }, { lat: 0, lng: 0.01 }))).toBe(1112);
    expect([distanceLabel(3), distanceLabel(123), distanceLabel(1449)]).toEqual(['10 m', '120 m', '1.4 km']);
  });

  it('leaves the airport out of the zoom', () => {
    const city = [{ lat: 45.5, lng: -73.6 }, { lat: 45.51, lng: -73.6 }, { lat: 45.52, lng: -73.6 }];
    expect(withoutFarPoints([{ lat: 45.47, lng: -73.75 }, ...city])).toEqual(city);
  });
});

describe('links', () => {
  it('puts longitude first for Amap, and uses the local name', () => {
    expect(directionsUrl({ navigation: 'amap' }, cafe, 'transit')).toContain('to=116.4,39.9,%E5%92%96%E5%95%A1&mode=bus');
  });

  it('has no directions without a pin', () => {
    expect(directionsUrl({}, { name: 'X' }, 'walk')).toBeNull();
  });

  it('fills a search template from the place and the city', () => {
    const region = { searchLinks: [{ key: 'd', label: 'D', url: 'https://d.test/{dianpingId}/{query}' }, { key: 'old', label: 'O' }] };
    expect(searchLinks(region, { ...cafe, searchTerm: 'a b' }, { dianpingId: 2 }).map(l => l.href)).toEqual(['https://d.test/2/a%20b']);
  });
});

describe('places', () => {
  const trip = { areas: [{ id: 'a', city: 'bj', center: [39.9, 116.4] }, { id: 'b', city: 'wh', center: [39.9, 116.4] }] };
  it('finds an area in the same city only, within reach', () => {
    expect(areaOf(trip, cafe).id).toBe('a');
    expect(areaOf(trip, { ...cafe, lat: 40.4 })).toBeNull();
  });

  it('offers kept places first, and never one you decided to skip', () => {
    const near = { lat: 39.9, lng: 116.4 };
    const rows = nearby([
      { id: 'close', ...near }, { id: 'kept', lat: 39.901, lng: 116.4, pick: 'keep' },
      { id: 'bad', ...near, visit: { verdict: 'skip' } }, { id: 'far', lat: 40, lng: 116.4 },
    ], [near]);
    expect(rows.map(r => r.place.id)).toEqual(['kept', 'close']);
  });

  it('joins the visits to one hotel in one pin', () => {
    const pins = stopPins([{ ref: 'h', number: 1 }, { ref: 'x', number: 2 }, { ref: 'h', number: 3 }]);
    expect(pins.map(p => p.numbers)).toEqual([[1, 3], [2]]);
  });
});

describe('url', () => {
  it('survives a round trip, and drops an unknown view', () => {
    const state = { trip: 't', view: 'go', day: '2026-10-09', area: null, place: 'p', at: null };
    expect(readUrl(urlFor(state))).toEqual(state);
    expect(readUrl('?view=edit').view).toBeNull();
  });
});
