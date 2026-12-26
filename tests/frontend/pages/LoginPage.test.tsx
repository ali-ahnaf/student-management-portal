import { beforeEach, describe, expect, it, vi } from 'vitest';
import { screen, waitFor } from '@testing-library/react';
import { renderWithRouter, mockedApi } from '../helpers';

vi.mock('../../../frontend/src/api');

import LoginPage from '../../../frontend/src/pages/LoginPage';

beforeEach(() => {
  vi.clearAllMocks();
});

describe('LoginPage', () => {
  it('renders the instructor login form and the Sign in with Google link', () => {
    renderWithRouter(<LoginPage onLogin={vi.fn()} />, {
      route: '/login',
      path: '/login',
    });

    expect(screen.getByRole('heading', { name: /Instructor Login/ })).toBeInTheDocument();
    expect(screen.getByPlaceholderText('Username')).toBeInTheDocument();
    expect(screen.getByPlaceholderText('Password')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Log in' })).toBeInTheDocument();

    const googleLink = screen.getByRole('link', { name: 'Sign in with Google' });
    expect(googleLink).toHaveAttribute('href', '/api/auth/google');
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('shows and hides the password when the toggle is clicked', async () => {
    const { user } = renderWithRouter(
      <LoginPage onLogin={vi.fn()} />,
      { route: '/login', path: '/login' },
    );

    const passwordInput = screen.getByPlaceholderText('Password');

    expect(passwordInput).toHaveAttribute('type', 'password');

    await user.click(screen.getByRole('button', { name: 'Show password' }));
    expect(passwordInput).toHaveAttribute('type', 'text');

    await user.click(screen.getByRole('button', { name: 'Hide password' }));
    expect(passwordInput).toHaveAttribute('type', 'password');
  });

  it('disables the login button while the login request is in progress', async () => {
    let finishLogin!: () => void;

    mockedApi.login.mockImplementationOnce(
      () =>
        new Promise<void>((resolve) => {
          finishLogin = resolve;
        }),
    );

    const onLogin = vi.fn().mockResolvedValue(undefined);

    const { user } = renderWithRouter(
      <LoginPage onLogin={onLogin} />,
      { route: '/login', path: '/login' },
    );

    await user.type(screen.getByPlaceholderText('Username'), 'prof');
    await user.type(screen.getByPlaceholderText('Password'), 'secret');
    await user.click(screen.getByRole('button', { name: 'Log in' }));

    const loadingButton = await screen.findByRole('button', {
      name: 'Logging in...',
    });

    expect(loadingButton).toBeDisabled();

    finishLogin();

    await waitFor(() => {
      expect(onLogin).toHaveBeenCalledTimes(1);
    });
  });

  it.each([
    ['invalid_state', 'Your sign-in session expired or was invalid. Please try again.'],
    ['google_denied', 'Google sign-in was cancelled.'],
    ['google_failed', 'Google sign-in failed. Please try again.'],
    ['email_not_verified', 'Your Google account email is not verified.'],
    ['domain_not_allowed', 'Use your university Google account.'],
    ['unknown_code', 'Sign-in failed. Please try again.'],
  ])('shows a readable message for error=%s', (code, expectedMessage) => {
    renderWithRouter(<LoginPage onLogin={vi.fn()} />, {
      route: `/login?error=${code}`,
      path: '/login',
    });

    const alert = screen.getByRole('alert');
    expect(alert).toHaveClass('error');
    expect(alert).toHaveTextContent(expectedMessage);
  });

  it('replaces a query error with the form error if instructor login fails', async () => {
    mockedApi.login.mockRejectedValueOnce(new Error('Invalid credentials'));

    const { user } = renderWithRouter(<LoginPage onLogin={vi.fn()} />, {
      route: '/login?error=google_denied',
      path: '/login',
    });

    expect(screen.getByRole('alert')).toHaveTextContent('Google sign-in was cancelled.');

    await user.type(screen.getByPlaceholderText('Username'), 'prof');
    await user.type(screen.getByPlaceholderText('Password'), 'wrong');
    await user.click(screen.getByRole('button', { name: 'Log in' }));

    await waitFor(() => {
      expect(screen.getByRole('alert')).toHaveTextContent('Invalid credentials');
    });
  });
});
