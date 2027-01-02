
import { act, screen } from '@testing-library/react';
import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from 'vitest';

import SessionsPage from '../../../frontend/src/pages/SessionsPage';
import { mockedApi, renderWithRouter } from '../helpers';
import { makeSession } from '../fixtures';

vi.mock('../../../frontend/src/api');

const renderPage = () =>
  renderWithRouter(<SessionsPage />, { fakeTimers: true });

const advance = (ms: number) =>
  act(async () => {
    await vi.advanceTimersByTimeAsync(ms);
  });

describe('SessionsPage history', () => {
  beforeEach(() => {
    vi.resetAllMocks();
    mockedApi.getSessions.mockResolvedValue([]);
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('shows a loading message before the first response', () => {
    mockedApi.getSessions.mockReturnValue(new Promise(() => {}));

    renderPage();

    expect(screen.getByText('Loading...')).toBeInTheDocument();
    expect(
      screen.queryByText('No session history yet.'),
    ).not.toBeInTheDocument();
  });

  it('shows an empty message when there are no sessions', async () => {
    renderPage();

    expect(
      await screen.findByText('No session history yet.'),
    ).toBeInTheDocument();
  });

  it('refreshes session history after five seconds', async () => {
    const session = makeSession({ name: 'Refreshed Session' });

    renderPage();

    expect(
      await screen.findByText('No session history yet.'),
    ).toBeInTheDocument();

    mockedApi.getSessions.mockResolvedValue([session]);

    await advance(4000);

    expect(mockedApi.getSessions).toHaveBeenCalledTimes(1);
    expect(
      screen.queryByText(/Refreshed Session/),
    ).not.toBeInTheDocument();

    await advance(1000);

    expect(mockedApi.getSessions).toHaveBeenCalledTimes(2);
    expect(
      await screen.findByText(/Refreshed Session/),
    ).toBeInTheDocument();
  });

  it('clears an old error after a successful refresh', async () => {
    const session = makeSession({ name: 'Recovered Session' });

    mockedApi.getSessions.mockRejectedValueOnce(
      new Error('Server down'),
    );

    renderPage();

    expect(
      await screen.findByText('Server down'),
    ).toBeInTheDocument();

    mockedApi.getSessions.mockResolvedValue([session]);

    await advance(5000);

    expect(
      await screen.findByText(/Recovered Session/),
    ).toBeInTheDocument();

    expect(
      screen.queryByText('Server down'),
    ).not.toBeInTheDocument();
  });

  it('stops refreshing after the page is unmounted', async () => {
    const { unmount } = renderPage();

    expect(
      await screen.findByText('No session history yet.'),
    ).toBeInTheDocument();

    unmount();

    await advance(5000);

    expect(mockedApi.getSessions).toHaveBeenCalledTimes(1);
  });
});
