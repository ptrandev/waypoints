// The map runs on real Leaflet. jsdom has no layout, so these tests look at the pins and the
// lines, never at pixels.
import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import L from 'leaflet';
import MapPane from './MapPane.jsx';

const city = { center: [45.5, -73.58], zoom: 13 };
const stop = (number, ref, lat, more = {}) => ({
  number, ref, isHotel: ref === 'hotel', source: { id: ref, name: ref, lat, lng: -73.58, ...more },
});
const stops = [stop(1, 'hotel', 45.5), stop(2, 'bistro', 45.52, { anchor: true }), stop(3, 'hotel', 45.5)];
const legs = [{ mode: 'taxi', stops: [0, 1] }, { mode: 'walk', stops: [1, 2] }];

describe('MapPane', () => {
  it('draws one pin per place, with every visit on it, and a line per leg', () => {
    const lines = vi.spyOn(L, 'polyline');
    render(<MapPane city={city} stops={stops} legs={legs} fitKey="a" />);
    expect(screen.getByRole('button', { name: '1, 3. hotel' })).toHaveTextContent('1·3');
    expect(screen.getByRole('button', { name: '2. bistro' })).toHaveTextContent('★');
    expect(lines.mock.calls.map(([, options]) => options.dashArray)).toEqual(['10 7', null]);
  });

  it('opens a place from its pin, and escapes its name', () => {
    const onSelect = vi.fn();
    const place = { id: 'x', name: '<b>x</b>', category: 'food', pick: 'keep', lat: 45.5, lng: -73.5 };
    const { container } = render(<MapPane city={city} candidates={[place, { id: 'nopin', name: 'n' }]} onSelect={onSelect} fitKey="a" />);
    fireEvent.click(screen.getByRole('button', { name: '<b>x</b>' }));
    expect(onSelect).toHaveBeenCalledWith('x');
    expect(container.querySelector('b')).toBeNull();
  });

  it('moves for a new day, and stays put when the files refresh', () => {
    const fit = vi.spyOn(L.Map.prototype, 'fitBounds');
    const setView = vi.spyOn(L.Map.prototype, 'setView');
    const { rerender } = render(<MapPane city={city} stops={stops} legs={legs} fitKey="a" />);
    expect(fit).toHaveBeenCalledTimes(1);
    rerender(<MapPane city={city} stops={[...stops]} legs={legs} fitKey="a" />);
    expect(fit).toHaveBeenCalledTimes(1);
    setView.mockClear();
    rerender(<MapPane city={city} stops={[]} legs={[]} fitKey="b" />);
    expect(setView).toHaveBeenCalledWith(city.center, city.zoom);
  });

  it('offers the extra layers that the region names', () => {
    render(<MapPane city={city} tileKeys={['osm', 'satellite', 'unknown']} fitKey="a" />);
    expect(screen.getAllByRole('radio')).toHaveLength(2);
  });
});
