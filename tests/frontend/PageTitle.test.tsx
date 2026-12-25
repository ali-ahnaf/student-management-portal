import { render, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import App from '../../frontend/src/App';
import { api } from '../../frontend/src/api';
import PageTitle from '../../frontend/src/components/PageTitle';
import { renderWithRouter } from './helpers';

describe('PageTitle', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    window.history.pushState({}, '', '/');
  });

  it.each([
    ['/login', 'Login | CSE 3100 Portal'],
    ['/dashboard', 'Dashboard | CSE 3100 Portal'],
    ['/exams/7/submissions', 'Exam Submissions | CSE 3100 Portal'],
  ])('sets the document title for %s', (route, title) => {
    renderWithRouter(<PageTitle />, { route });

    expect(document.title).toBe(title);
  });

  it('falls back to the app name for an unknown route', () => {
    renderWithRouter(<PageTitle />, { route: '/nope' });

    expect(document.title).toBe('CSE 3100 Portal');
  });

  it('is mounted inside the app', async () => {
    vi.spyOn(api, 'me').mockResolvedValue({ role: null, user_id: null });
    window.history.pushState({}, '', '/login');

    render(<App />);

    await waitFor(() => expect(document.title).toBe('Login | CSE 3100 Portal'));
  });
});
