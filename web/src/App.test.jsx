import { beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import App from './App.jsx';
import { TripProvider } from './store/TripContext.jsx';
import { makeFiles, openApp, serve, setScreen } from './test-utils.jsx';

// Leaflet needs a real layout. The map gets its own check in a browser.
vi.mock('./components/MapPane.jsx', () => ({
  default: ({ stops = [], candidates = [] }) => (
    <div data-testid="map">{[...stops.map(s => s.source.name), ...candidates.map(p => `pin:${p.name}`)].join('|')}</div>
  ),
}));

const BISTRO_TIME = '&at=2026-10-09T11:20';
let files;
beforeEach(() => { files = makeFiles(); setScreen(1100); });
const at = () => new URLSearchParams(window.location.search);

describe('Plan', () => {
  it('shows the day in order, with times, legs, fallbacks and the note', async () => {
    serve(files);
    openApp('?trip=test-trip&view=plan');
    expect(await screen.findByRole('heading', { name: 'Friday, October 9' })).toBeInTheDocument();
    expect(screen.getByText('Bring cash')).toBeInTheDocument();
    expect(screen.getByText('★ Anchor: Bistro')).toBeInTheDocument();
    const rows = screen.getAllByRole('listitem').map(li => li.textContent);
    expect(rows[0]).toContain('09:00');
    expect(rows[2]).toMatch(/12:00.*Bistro.*Lunch.*1 fallback.*Walk/);
    expect(rows[1]).toContain('Transit · Orange line');
  });

  it('keeps candidates off the map until you ask for them', async () => {
    serve(files);
    openApp('?trip=test-trip&view=plan');
    const map = await screen.findByTestId('map');
    expect(map).not.toHaveTextContent('pin:');
    expect(screen.queryByText('Why Diner.')).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: /Good nearby/ }));
    expect(screen.getByText('Why Diner.')).toBeInTheDocument();
    expect(map).toHaveTextContent('pin:Diner');
    expect(map).not.toHaveTextContent('pin:Far Away');
  });

  it('shows the list or the map on a small screen', async () => {
    setScreen(390);
    serve(files);
    openApp('?trip=test-trip&view=plan');
    await screen.findByRole('heading', { name: 'Friday, October 9' });
    expect(screen.queryByTestId('map')).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Show the map' }));
    expect(screen.getByTestId('map')).toHaveTextContent('Bistro');
    expect(screen.queryByText('Lunch')).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Show the list' }));
    expect(screen.getByText('Arrive and eat')).toBeInTheDocument();
  });

  it('names the city in front of its days when the trip has more than one', async () => {
    const [first, second] = files['test-trip/schedule.json'].days;
    files['test-trip/trip.json'].cities.push({ id: 'qc', name: 'Quebec City', center: [46.8, -71.2], zoom: 13 });
    second.city = 'qc';
    files['test-trip/schedule.json'].days = [first, second, { ...second, date: '2026-10-11' }];
    serve(files);
    openApp('?trip=test-trip&view=plan');
    const strip = await screen.findByRole('navigation', { name: 'Days' });
    expect(strip.textContent).toBe('MontrealFri9Quebec CitySat10Sun11');
  });

  it('puts the day and the place in the address, and back works', async () => {
    serve(files);
    openApp('?trip=test-trip&view=plan');
    await userEvent.click(await screen.findByRole('button', { name: /Sat 10/ }));
    expect(at().get('day')).toBe('2026-10-10');
    expect(screen.getByText('An open day. Nothing is planned.')).toBeInTheDocument();
    act(() => window.history.back());
    expect(await screen.findByRole('heading', { name: 'Friday, October 9' })).toBeInTheDocument();
  });

  it('says so when a day has no stop times', async () => {
    files['test-trip/schedule.json'].days[0].stops.forEach(s => { s.time = null; });
    serve(files);
    openApp('?trip=test-trip&view=plan');
    expect(await screen.findByText('No stop times are recorded for this day.')).toBeInTheDocument();
  });

  it('shows a file change without a page reload, and stays on the same day', async () => {
    serve(files);
    openApp('?trip=test-trip&view=plan&day=2026-10-10');
    await screen.findByText('Open day');
    files['test-trip/schedule.json'].days[1].theme = 'Museum day';
    act(() => { window.dispatchEvent(new Event('online')); });
    expect(await screen.findByText('Museum day')).toBeInTheDocument();
    expect(at().get('day')).toBe('2026-10-10');
  });
});

describe('A place', () => {
  it('opens from a link, with its facts, fallbacks and links', async () => {
    serve(files);
    openApp('?trip=test-trip&view=plan&place=bistro');
    const dialog = await screen.findByRole('dialog');
    expect(dialog).toHaveTextContent('Low. No mussels.');
    expect(dialog).toHaveTextContent('Food · Plateau · Friday, October 9');
    expect(within(dialog).getByRole('link', { name: 'book.test' })).toHaveAttribute('href', 'https://book.test/x');
    expect(within(dialog).getByRole('link', { name: 'Reddit' })).toHaveAttribute('href', 'https://reddit.test/?q=Bistro');
    await userEvent.click(within(dialog).getByRole('button', { name: 'Diner' }));
    expect(at().get('place')).toBe('diner');
  });

  it('opens the research note', async () => {
    serve(files);
    openApp('?trip=test-trip&view=plan&place=bistro');
    await userEvent.click(await screen.findByRole('button', { name: 'Read the research' }));
    expect(await screen.findByText('The long story.')).toBeInTheDocument();
  });

  it('offers no decision on a stop that is already planned', async () => {
    serve(files);
    openApp('?trip=test-trip&view=plan&place=bistro');
    await screen.findByRole('dialog');
    expect(screen.queryByRole('button', { name: 'Cut Bistro' })).not.toBeInTheDocument();
  });

  it('warns when part of the record was lost', async () => {
    files['test-trip/places.json'][3].incomplete = true;
    serve(files);
    openApp('?trip=test-trip&place=diner');
    expect(await screen.findByText(/Part of this record was lost/)).toBeInTheDocument();
  });
});

describe('A place, on a laptop', () => {
  it('opens beside the plan, and gives the focus back when it closes', async () => {
    setScreen(1440);
    serve(files);
    openApp('?trip=test-trip&view=plan');
    const stop = await screen.findByRole('button', { name: /12:00/ });
    await userEvent.click(stop);
    const details = screen.getByRole('dialog', { name: /Bistro/ });
    expect(details).toHaveFocus();
    expect(stop).toHaveAttribute('aria-current', 'step');
    // The plan stays in reach, so the next stop is one click away.
    await userEvent.click(screen.getByRole('button', { name: /15:00/ }));
    expect(screen.getByRole('dialog', { name: /Records/ })).toBeInTheDocument();
    await userEvent.keyboard('{Escape}');
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: /15:00/ })).toHaveFocus();
  });

  it('closes when you change the day, the area, or the view', async () => {
    setScreen(1440);
    serve(files);
    openApp('?trip=test-trip&view=plan&place=bistro');
    await screen.findByRole('dialog');
    await userEvent.click(screen.getByRole('button', { name: /Sat 10/ }));
    expect(at().get('place')).toBeNull();
    act(() => window.history.back());
    await screen.findByRole('dialog');
    await userEvent.click(screen.getByRole('tab', { name: 'Choose' }));
    await userEvent.click(await screen.findByRole('button', { name: 'Diner' }));
    expect(at().get('place')).toBe('diner');
    await userEvent.click(screen.getByRole('button', { name: /South/ }));
    expect(at().get('place')).toBeNull();
  });

  it('shows the start of a long note, and the rest on request', async () => {
    files['test-trip/places.json'][3].notes = 'A long note. '.repeat(30);
    serve(files);
    openApp('?trip=test-trip&place=diner');
    const more = await screen.findByRole('button', { name: 'Show the whole note' });
    await userEvent.click(more);
    expect(screen.getByRole('button', { name: 'Show less' })).toHaveAttribute('aria-expanded', 'true');
  });

  it('says so when nobody checked a food place for an allergy', async () => {
    serve(files);
    openApp('?trip=test-trip&place=diner');
    expect(await screen.findByRole('dialog')).toHaveTextContent('Not checked. Ask before you order.');
  });
});

describe('Choose', () => {
  const candidates = () => within(screen.getByRole('region', { name: 'Candidates' })).getAllByRole('listitem');

  it('groups candidates by area, closest to the route first', async () => {
    serve(files);
    openApp('?trip=test-trip&view=choose');
    expect(await screen.findByRole('heading', { name: 'Plateau' })).toBeInTheDocument();
    expect(candidates().map(li => li.textContent.match(/Diner|Bakery/)[0])).toEqual(['Diner', 'Bakery']);
    expect(candidates()[0]).toHaveTextContent('60 m from the Fri Oct 9 route');
    expect(candidates()[0]).toHaveTextContent('C$20');
    expect(candidates()[0]).toHaveTextContent('Mussels not checked');
  });

  it('puts each category in its own section, and filters to one', async () => {
    files['test-trip/places.json'][4].category = 'museum';
    serve(files);
    openApp('?trip=test-trip&view=choose');
    await screen.findByRole('region', { name: 'Candidates' });
    expect(within(screen.getByRole('list', { name: 'Museum' })).getByRole('listitem')).toHaveTextContent('Bakery');
    await userEvent.click(screen.getByRole('button', { name: 'Food 1' }));
    expect(screen.queryByRole('list', { name: 'Museum' })).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'All 2' }));
    expect(candidates()).toHaveLength(2);
  });

  it('saves a decision to the repo, then shows what the files say', async () => {
    const posts = serve(files, (url, { action }) => {
      const list = files['test-trip/places.json'];
      if (action === 'keep') list.find(p => url.endsWith(p.id)).pick = 'keep';
      if (action === 'cut') files['test-trip/places.json'] = list.filter(p => !url.endsWith(p.id));
    });
    openApp('?trip=test-trip&view=choose');
    await userEvent.click(await screen.findByRole('button', { name: 'Keep Bakery' }));
    await waitFor(() => expect(screen.getByRole('button', { name: 'Keep Bakery' })).toHaveAttribute('aria-pressed', 'true'));
    expect(candidates()[0]).toHaveTextContent('Bakery');
    await userEvent.click(screen.getByRole('button', { name: 'Cut Diner' }));
    await waitFor(() => expect(candidates()).toHaveLength(1));
    expect(posts).toEqual([
      { url: 'trips/test-trip/places/bakery', body: { action: 'keep' } },
      { url: 'trips/test-trip/places/diner', body: { action: 'cut' } },
    ]);
  });

  it('shows why a change was refused, and keeps the place', async () => {
    serve(files, () => 'cannot cut Diner, because it is the fallback for Bistro');
    openApp('?trip=test-trip&view=choose');
    await userEvent.click(await screen.findByRole('button', { name: 'Cut Diner' }));
    expect(await screen.findByText(/fallback for Bistro/)).toBeInTheDocument();
    expect(candidates()).toHaveLength(2);
  });

  it('lists cut places, with their old notes, and can bring one back', async () => {
    const posts = serve(files);
    openApp('?trip=test-trip&view=choose');
    await userEvent.click(await screen.findByRole('checkbox', { name: 'Show cut places' }));
    expect(screen.getByRole('region', { name: 'Cut places' })).toHaveTextContent('Too loud.');
    await userEvent.click(screen.getByRole('button', { name: 'Bring back Cut Place' }));
    expect(posts[0]).toEqual({ url: 'trips/test-trip/places/cutplace', body: { action: 'undo' } });
  });
});

describe('Choose, when places leave', () => {
  it('still reaches an area whose places were all cut', async () => {
    files['test-trip/archive.json'].push({ id: 'southcut', name: 'South Cut', city: 'mtl', category: 'food', lat: 45.45, lng: -73.58, notes: 'x' });
    files['test-trip/places.json'] = files['test-trip/places.json'].filter(p => p.id !== 'faraway');
    serve(files);
    openApp('?trip=test-trip&view=choose&area=south');
    expect(await screen.findByRole('heading', { name: 'South' })).toBeInTheDocument();
    expect(screen.getByText(/None left, 1 cut/)).toBeInTheDocument();
    await userEvent.click(screen.getByRole('checkbox', { name: 'Show cut places' }));
    expect(screen.getByRole('button', { name: 'Bring back South Cut' })).toBeInTheDocument();
  });

  it('lists an area whose city left the trip, after the others', async () => {
    files['test-trip/archive.json'].push({ id: 'oldcity', name: 'Old City Place', city: 'gone', category: 'food', lat: 40, lng: -73, notes: 'x' });
    serve(files);
    openApp('?trip=test-trip&view=choose');
    expect(await screen.findByRole('heading', { name: 'Plateau' })).toBeInTheDocument();
    const areas = within(screen.getByRole('navigation', { name: 'Areas' }));
    expect(areas.getByText('gone')).toBeInTheDocument();
    expect(areas.getAllByRole('button').at(-1)).toHaveTextContent('Further out0');
  });

  it('drops a filter when its last place is cut', async () => {
    files['test-trip/places.json'][4].category = 'museum';
    serve(files, () => { files['test-trip/places.json'] = files['test-trip/places.json'].filter(p => p.id !== 'bakery'); });
    openApp('?trip=test-trip&view=choose');
    await userEvent.click(await screen.findByRole('button', { name: /Museum 1/ }));
    await userEvent.click(screen.getByRole('button', { name: 'Cut Bakery' }));
    expect(await screen.findByRole('button', { name: 'Cut Diner' })).toBeInTheDocument();
  });

  it('sends one request for a double click', async () => {
    const posts = serve(files);
    openApp('?trip=test-trip&view=choose');
    const cut = await screen.findByRole('button', { name: 'Cut Diner' });
    const live = globalThis.fetch;
    vi.stubGlobal('fetch', async (url, options) => {
      if (options?.method === 'POST') await new Promise(done => { setTimeout(done, 50); });
      return live(url, options);
    });
    await userEvent.dblClick(cut);
    await waitFor(() => expect(cut).toBeEnabled());
    expect(posts).toHaveLength(1);
  });
});

describe('Trouble with the files', () => {
  const refresh = () => act(() => { window.dispatchEvent(new Event('online')); });

  it.each(['', '?trip=test-trip'])('keeps the trip when a refresh fails, at "%s"', async search => {
    serve(files);
    openApp(search);
    await screen.findByText('Arrive and eat');
    const good = files['test-trip/schedule.json'];
    files['test-trip/schedule.json'] = '{ "days": [';
    refresh();
    expect(await screen.findByText(/this is the last good copy/)).toBeInTheDocument();
    expect(screen.getByText('Arrive and eat')).toBeInTheDocument();
    files['test-trip/schedule.json'] = good;
    refresh();
    await waitFor(() => expect(screen.queryByText(/last good copy/)).not.toBeInTheDocument());
  });

  it('keeps the trip when a day has no stops key', async () => {
    serve(files);
    openApp('?trip=test-trip');
    await screen.findByText('Arrive and eat');
    delete files['test-trip/schedule.json'].days[1].stops;
    refresh();
    expect(await screen.findByText(/this is the last good copy/)).toBeInTheDocument();
  });

  it('shows a page error, and recovers when the file is fixed', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    files['test-trip/schedule.json'].days[0].theme = { wrong: 'type' };
    serve(files);
    openApp('?trip=test-trip');
    expect(await screen.findByText(/broke this page/)).toBeInTheDocument();
    files['test-trip/schedule.json'].days[0].theme = 'Fixed day';
    refresh();
    expect(await screen.findByText('Fixed day')).toBeInTheDocument();
  });

  it('shows a number or a broken address in a fact as it is', async () => {
    Object.assign(files['test-trip/places.json'][3], { estimatedCost: 20, booking: 'See https://[tbd] first' });
    serve(files);
    openApp('?trip=test-trip&place=diner');
    expect(await screen.findByRole('dialog')).toHaveTextContent('https://[tbd]');
  });

  it('ignores an older load that ends last', async () => {
    Object.assign(files, {
      'old-trip/trip.json': { ...files['test-trip/trip.json'], id: 'old-trip', title: 'Old trip' },
      'old-trip/places.json': [], 'old-trip/archive.json': [],
      'old-trip/schedule.json': { days: [{ date: '2026-10-09', city: 'mtl', theme: 'Old day', stops: [], legs: [] }] },
    });
    serve(files);
    const live = globalThis.fetch;
    let release;
    const gate = new Promise(done => { release = done; });
    openApp('?trip=test-trip');
    await screen.findByText('Arrive and eat');
    vi.stubGlobal('fetch', async url => { if (url.includes('test-trip/places')) await gate; return live(url); });
    refresh();
    window.history.pushState(null, '', '?trip=old-trip');
    act(() => { window.dispatchEvent(new PopStateEvent('popstate')); });
    await screen.findByText('Old day');
    await act(async () => { release(); await new Promise(done => { setTimeout(done, 30); }); });
    expect(screen.getByText('Old day')).toBeInTheDocument();
  });
});

describe('Go', () => {
  it('keeps today out of the address, so that it moves on at midnight', async () => {
    serve(files);
    openApp(`?trip=test-trip&view=go${BISTRO_TIME}`);
    await userEvent.click(await screen.findByRole('button', { name: /Sat 10/ }));
    expect(at().get('day')).toBe('2026-10-10');
    await userEvent.click(screen.getByRole('button', { name: /Fri 9/ }));
    expect(at().get('day')).toBeNull();
  });

  it('says so when the next stop has no time', async () => {
    files['test-trip/schedule.json'].days[0].stops[2].time = null;
    serve(files);
    openApp(`?trip=test-trip&view=go${BISTRO_TIME}`);
    expect(await screen.findByRole('region', { name: 'Next stop' })).toHaveTextContent('Next, no time set');
  });

  it('goes back to the next stop when the one that you tapped leaves the plan', async () => {
    serve(files);
    openApp(`?trip=test-trip&view=go${BISTRO_TIME}`);
    await userEvent.click(await screen.findByRole('button', { name: /15:00/ }));
    const [day] = files['test-trip/schedule.json'].days;
    day.stops.pop(); day.legs.pop();
    act(() => { window.dispatchEvent(new Event('online')); });
    await waitFor(() => expect(screen.getByRole('region', { name: 'Next stop' })).toHaveTextContent('Next at 12:00'));
  });

  it('leads with the next stop, how to get there, and its fallback', async () => {
    serve(files);
    openApp(`?trip=test-trip&view=go${BISTRO_TIME}`);
    const card = await screen.findByRole('region', { name: 'Next stop' });
    expect(card).toHaveTextContent('Next at 12:00, in 40 min');
    expect(card).toHaveTextContent('Bistro');
    expect(card).toHaveTextContent('Low. No mussels.');
    expect(card).toHaveTextContent('Getting there: Orange line');
    expect(within(card).getByRole('link', { name: 'Directions: transit' }))
      .toHaveAttribute('href', expect.stringContaining('destination=Bistro%2C%201%20Main%20St%2C%20Montr%C3%A9al&travelmode=transit'));
    expect(within(card).queryByRole('link', { name: 'Directions to Diner' })).not.toBeInTheDocument();
    await userEvent.click(within(card).getByRole('button', { name: /If it falls through/ }));
    expect(within(card).getByRole('link', { name: 'Directions to Diner' })).toBeInTheDocument();
  });

  it('shows three places nearby first, then all of them', async () => {
    const extra = n => ({ ...files['test-trip/places.json'][3], id: `extra${n}`, name: `Extra ${n}` });
    files['test-trip/places.json'].push(extra(1), extra(2), extra(3));
    serve(files);
    openApp(`?trip=test-trip&view=go${BISTRO_TIME}`);
    await screen.findByRole('region', { name: 'Next stop' });
    expect(screen.queryByText('Bakery')).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Show 2 more' }));
    expect(screen.getByText('Bakery')).toBeInTheDocument();
  });

  it('shows another stop when you tap it', async () => {
    serve(files);
    openApp(`?trip=test-trip&view=go${BISTRO_TIME}`);
    await userEvent.click(await screen.findByRole('button', { name: /15:00/ }));
    expect(screen.getByRole('region', { name: 'Next stop' })).toHaveTextContent('Stop 4 at 15:00');
  });

  it('stays on the last stop when the day is over', async () => {
    serve(files);
    openApp('?trip=test-trip&view=go&at=2026-10-09T20:00');
    expect(await screen.findByRole('region', { name: 'Next stop' })).toHaveTextContent('Now, since 15:00');
  });

  it('says when the trip is over', async () => {
    serve(files);
    openApp('?trip=test-trip&view=go&at=2026-12-25T09:00');
    expect(await screen.findByText(/The trip is over/)).toBeInTheDocument();
  });
});

describe('With no signal', () => {
  const serveSaved = date => {
    serve(files);
    const live = globalThis.fetch;
    vi.stubGlobal('fetch', async url => {
      const res = await live(url);
      return new Response(await res.text(), { status: res.status, headers: { 'x-saved-at': date } });
    });
  };

  it.each(['plan', 'choose', 'go'])('the %s view says that it shows a saved copy', async view => {
    serveSaved('Fri, 09 Oct 2026 12:00:00 GMT');
    openApp(`?trip=test-trip&view=${view}`);
    const note = await screen.findByText(/No signal. This is the copy saved/);
    expect(note).toHaveTextContent(/Oct 9, 2026/);
    expect(note.textContent).not.toContain('..');
  });

  it('says "earlier" when the age of the copy is unknown', async () => {
    serveSaved('unknown');
    openApp('?trip=test-trip&view=go');
    expect(await screen.findByText('No signal. This is the copy saved earlier.')).toBeInTheDocument();
  });
});

describe('The shell', () => {
  it('opens the newest trip on the plan', async () => {
    serve(files);
    openApp('');
    expect(await screen.findByRole('tab', { name: 'Plan', selected: true })).toBeInTheDocument();
    expect(document.title).toBe('Test trip 🍁');
  });

  it('switches views and keeps the day', async () => {
    serve(files);
    openApp('?trip=test-trip&view=plan&day=2026-10-10');
    await userEvent.click(await screen.findByRole('tab', { name: 'Go' }));
    expect(at().get('day')).toBe('2026-10-10');
    expect(at().get('view')).toBe('go');
  });

  it('offers another try when the trip does not load', async () => {
    const manifest = files['trips.json'];
    delete files['trips.json'];
    serve(files);
    openApp('');
    const retry = await screen.findByRole('button', { name: 'Try again' });
    files['trips.json'] = manifest;
    await userEvent.click(retry);
    expect(await screen.findByRole('tab', { name: 'Plan' })).toBeInTheDocument();
  });

  it('keeps the trip on screen when a refresh fails', async () => {
    serve(files);
    openApp('?trip=test-trip&view=plan');
    await screen.findByText('Arrive and eat');
    vi.stubGlobal('fetch', vi.fn(async () => { throw new Error('offline'); }));
    act(() => { window.dispatchEvent(new Event('online')); });
    await waitFor(() => expect(fetch).toHaveBeenCalled());
    expect(screen.getByText('Arrive and eat')).toBeInTheDocument();
  });

  it('starts the later downloads one time, after the trip is on screen', async () => {
    serve(files);
    window.history.replaceState(null, '', '/?trip=test-trip&view=plan');
    const later = vi.fn();
    render(<TripProvider><App onFirstScreen={later} /></TripProvider>);
    expect(later).not.toHaveBeenCalled();
    await screen.findByText('Arrive and eat');
    act(() => { window.dispatchEvent(new Event('online')); });
    expect(later).toHaveBeenCalledTimes(1);
  });

  it('shows the older map picture when there is no new one, and none when both are missing', async () => {
    serve(files);
    openApp(`?trip=test-trip&view=go${BISTRO_TIME}`);
    const picture = () => screen.queryByRole('img', { name: /Map of the route/ });
    await waitFor(() => expect(picture()).toHaveAttribute('src', './trips/test-trip/maps/2026-10-09.webp'));
    fireEvent.error(picture());
    expect(picture()).toHaveAttribute('src', './trips/test-trip/maps/2026-10-09.jpg');
    fireEvent.error(picture());
    expect(picture()).toBeNull();
  });

  it('says how to start when there is no trip yet', async () => {
    files['trips.json'] = [];
    serve(files);
    openApp('');
    expect(await screen.findByText(/There is no trip yet/)).toBeInTheDocument();
  });
});
