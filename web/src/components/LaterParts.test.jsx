import { expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { loadLaterParts, ResearchDialog } from './LaterParts.jsx';
import ViewGuard from './ViewGuard.jsx';

// A weak signal, or an update that removed the file while the page was open.
vi.mock('./ResearchDialog.jsx', () => { throw new Error('Failed to fetch'); });

it('asks for a reload when a part does not load, and does not blame the trip files', async () => {
  vi.spyOn(console, 'error').mockImplementation(() => {});
  render(<ViewGuard><ResearchDialog open /></ViewGuard>);
  expect(await screen.findByRole('button', { name: 'Reload' })).toBeInTheDocument();
  expect(screen.queryByText(/broke this page/)).not.toBeInTheDocument();
});

it('loads the parts early, and a failure there stays quiet', async () => {
  const results = await loadLaterParts();
  expect(results.map(({ status }) => status)).toEqual(['fulfilled', 'rejected']);
});
