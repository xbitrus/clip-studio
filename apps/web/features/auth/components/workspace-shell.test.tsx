// @vitest-environment jsdom
import { useState } from 'react';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { workspaceIdentity } from '@/lib/authenticated-fetch';
import { WorkspaceShell } from './workspace-shell';
import { registerPreviewRetirement, sessionEvents } from '../lib/session-events';
const { signOut, login, live } = vi.hoisted(() => ({
  signOut: vi.fn(),
  login: vi.fn(),
  live: { data: { session: { id: 'sid' }, user: { id: 'A' } }, isPending: false, error: null },
}));
vi.mock('@/lib/auth-client', () => ({
  authClient: {
    useSession: () => live,
    getSession: async () => live,
    signOut,
    signIn: { email: login },
  },
}));
vi.mock('next/navigation', () => ({ usePathname: () => '/designer/p' }));
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  live.data.user.id = 'A';
});
function Draft() {
  const [title, setTitle] = useState('');
  return <input aria-label="Title" value={title} onChange={(e) => setTitle(e.target.value)} />;
}
const shell = (
  <WorkspaceShell user={{ id: 'A', email: 'a@studio.test', name: 'Propietario A' }} sessionId="sid">
    <Draft />
  </WorkspaceShell>
);
it('keeps the local workspace usable without a browser session', () => {
  live.data.user.id = 'another-user';
  render(
    <WorkspaceShell user={{ id: 'A', email: null, name: 'Local' }} sessionId="local" localMode>
      <Draft />
    </WorkspaceShell>
  );
  expect(screen.getByLabelText('Title')).toBeTruthy();
  expect(screen.queryByText('Your session has expired')).toBeNull();
  expect(workspaceIdentity().active).toBe(true);
});
it('authExpiryKeepsDirtyDocument and refuses a different account', async () => {
  render(shell);
  fireEvent.change(screen.getByLabelText('Title'), { target: { value: 'Cambios privados' } });
  act(() => window.dispatchEvent(new Event(sessionEvents.expired)));
  expect(screen.queryByRole('textbox', { name: 'Title' })).toBeNull();
  login.mockResolvedValueOnce({ data: { user: { id: 'A' } }, error: null });
  function submit() {
    fireEvent.change(screen.getByLabelText('Email'), {
      target: { value: 'a@studio.test' },
    });
    fireEvent.change(screen.getByLabelText('Password'), { target: { value: 'contraseña' } });
    fireEvent.click(screen.getByRole('button', { name: 'Sign in' }));
  }
  await act(async () => submit());
  expect(screen.getByDisplayValue('Cambios privados')).toBeTruthy();
  act(() => window.dispatchEvent(new Event(sessionEvents.expired)));
  login.mockResolvedValueOnce({ data: { user: { id: 'B' } }, error: null });
  await act(async () => submit());
  expect(screen.queryByDisplayValue('Cambios privados')).toBeNull();
});
it('cancelSignoutKeepsEditor', async () => {
  const dirty = (e: Event) => e.preventDefault();
  window.addEventListener(sessionEvents.checkDirty, dirty);
  try {
    vi.spyOn(window, 'confirm').mockReturnValue(false);
    render(shell);
    fireEvent.click(screen.getByRole('button', { name: 'Sign out' }));
    expect(signOut).not.toHaveBeenCalled();
    expect(screen.getByLabelText('Title')).toBeTruthy();
  } finally {
    window.removeEventListener(sessionEvents.checkDirty, dirty);
  }
});

it('revokes the session when a preview retirement never settles', async () => {
  vi.useFakeTimers();
  const retire = vi.fn(() => new Promise<void>(() => {}));
  const remove = registerPreviewRetirement(retire);
  signOut.mockReset().mockResolvedValue({ error: null });
  try {
    render(shell);
    const job = workspaceIdentity();
    fireEvent.click(screen.getByRole('button', { name: 'Sign out' }));
    expect(job.signal.aborted).toBe(true);
    expect(retire).toHaveBeenCalledOnce();
    expect(signOut).not.toHaveBeenCalled();
    await act(async () => {
      await vi.advanceTimersByTimeAsync(2500);
    });
    expect(signOut).toHaveBeenCalledOnce();
    expect(screen.queryByLabelText('Title')).toBeNull();
  } finally {
    remove();
    vi.useRealTimers();
  }
});

it('after failed sign-out admits only new work for the same owner', async () => {
  signOut.mockReset().mockResolvedValue({ error: { status: 503 } });
  render(shell);
  const earlier = workspaceIdentity();
  await act(async () => {
    fireEvent.click(screen.getByRole('button', { name: 'Sign out' }));
  });
  expect(screen.getByRole('alert').textContent).toContain('Could not sign out');
  expect(earlier.signal.aborted).toBe(true);
  const next = workspaceIdentity();
  expect(next.ownerId).toBe(earlier.ownerId);
  expect(next.signal.aborted).toBe(false);
});
