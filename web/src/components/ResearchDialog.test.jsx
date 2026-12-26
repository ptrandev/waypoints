import { describe, it, expect, vi } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

vi.mock('../store/TripContext.jsx', () => ({ useTrip: vi.fn() }));
vi.mock('../lib/tripData.js', () => ({ fetchResearch: vi.fn() }));

import { useTrip } from '../store/TripContext.jsx';
import { fetchResearch } from '../lib/tripData.js';
import ResearchDialog from './ResearchDialog.jsx';

function setup(props = {}) {
  useTrip.mockReturnValue({ tripId: 'test-trip' });
  const boundProps = {
    open: true,
    path: 'beijing/history/forbidden-city.md',
    placeName: 'Forbidden City',
    onClose: vi.fn(),
    ...props,
  };
  const view = render(<ResearchDialog {...boundProps} />);
  return { ...view, props: boundProps };
}

// A never-resolving promise, to inspect the loading state before it settles.
function pending() {
  return new Promise(() => {});
}

describe('title', () => {
  it('shows the place name', () => {
    fetchResearch.mockReturnValue(pending());
    setup({ placeName: 'Forbidden City' });
    expect(screen.getByText('Forbidden City')).toBeInTheDocument();
  });

  it('falls back to "Research" with no place name', () => {
    fetchResearch.mockReturnValue(pending());
    setup({ placeName: undefined });
    expect(screen.getByText('Research')).toBeInTheDocument();
  });
});

describe('nothing to fetch', () => {
  it('fetches nothing and shows no state when there is no path', () => {
    setup({ path: null });
    expect(fetchResearch).not.toHaveBeenCalled();
    expect(screen.queryByText('Loading research…')).not.toBeInTheDocument();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });
});

describe('loading', () => {
  it('shows a spinner and placeholder text', () => {
    fetchResearch.mockReturnValue(pending());
    setup();
    expect(screen.getByText('Loading research…')).toBeInTheDocument();
    expect(screen.getByRole('progressbar')).toBeInTheDocument();
  });
});

describe('error', () => {
  it('shows the path and the error message', async () => {
    fetchResearch.mockRejectedValue(new Error('HTTP 404'));
    setup({ path: 'beijing/history/missing.md' });
    const alert = await screen.findByRole('alert');
    expect(within(alert).getByText('beijing/history/missing.md')).toBeInTheDocument();
    expect(within(alert).getByText('HTTP 404')).toBeInTheDocument();
  });
});

describe('loaded markdown', () => {
  const MARKDOWN = [
    '# Forbidden City',
    '',
    'A short paragraph about the [official site](https://example.com/forbidden-city).',
    '',
    'A dangerous link uses [a bad scheme](javascript:doEvil).',
    '',
    '<script>alert(1)</script>',
    '',
    '| Field | Value |',
    '| --- | --- |',
    '| Hours | 08:30-16:30 |',
  ].join('\n');

  it('renders headings, paragraph text and a table', async () => {
    fetchResearch.mockResolvedValue(MARKDOWN);
    setup();
    expect(await screen.findByRole('heading', { name: 'Forbidden City', level: 1 })).toBeInTheDocument();
    expect(screen.getByText(/A short paragraph about the/)).toBeInTheDocument();
    expect(screen.getByRole('table')).toBeInTheDocument();
    expect(screen.getByRole('cell', { name: '08:30-16:30' })).toBeInTheDocument();
  });

  it('opens a normal link in a new tab with a hardened rel', async () => {
    fetchResearch.mockResolvedValue(MARKDOWN);
    setup();
    const link = await screen.findByRole('link', { name: 'official site' });
    expect(link).toHaveAttribute('href', 'https://example.com/forbidden-city');
    expect(link).toHaveAttribute('target', '_blank');
    expect(link).toHaveAttribute('rel', 'noopener noreferrer');
  });

  it('neutralizes a javascript: link', async () => {
    fetchResearch.mockResolvedValue(MARKDOWN);
    setup();
    const link = await screen.findByRole('link', { name: 'a bad scheme' });
    expect(link).toHaveAttribute('href', '#');
  });

  it('escapes raw HTML instead of executing it', async () => {
    fetchResearch.mockResolvedValue(MARKDOWN);
    const { container } = setup();
    await screen.findByRole('heading', { name: 'Forbidden City', level: 1 });
    expect(container.querySelector('script')).not.toBeInTheDocument();
    expect(screen.getByText('<script>alert(1)</script>')).toBeInTheDocument();
  });
});

describe('close actions', () => {
  it('closes from both the icon button and the dialog action button', async () => {
    fetchResearch.mockReturnValue(pending());
    const { props } = setup();
    const [iconClose, actionClose] = screen.getAllByRole('button', { name: 'Close' });
    await userEvent.click(iconClose);
    await userEvent.click(actionClose);
    expect(props.onClose).toHaveBeenCalledTimes(2);
  });
});
