// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { AppSidebar } from './app-sidebar';

vi.mock('next/navigation', () => ({ usePathname: () => '/shorts' }));
afterEach(cleanup);

it('opens the clip workspace and hides account controls in local mode', () => {
  render(<AppSidebar userLabel="Local user" onSignOut={vi.fn()} busy={false} localMode />);
  const clipLinks = screen.getAllByText('Clips');
  expect(clipLinks[0].closest('a')?.getAttribute('href')).toBe('/shorts');
  expect(clipLinks[0].closest('a')?.getAttribute('aria-current')).toBe('page');
  expect(screen.queryByText('Local user')).toBeNull();
  expect(screen.queryByText('Sign out')).toBeNull();
});

it('retains account controls outside local mode', () => {
  render(<AppSidebar userLabel="Account" onSignOut={vi.fn()} busy={false} />);
  expect(screen.getAllByText('Account').length).toBeGreaterThan(0);
  expect(screen.getAllByText('Sign out').length).toBeGreaterThan(0);
});
