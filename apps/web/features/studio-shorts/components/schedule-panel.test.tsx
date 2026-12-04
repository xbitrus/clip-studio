// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { SchedulePanel } from './schedule-panel';

beforeEach(() => {
  localStorage.clear();
  vi.useFakeTimers();
  vi.setSystemTime(new Date(2030, 0, 1, 12, 0));
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.restoreAllMocks();
});

it('persists a local plan, allows edits and never claims to post it', () => {
  const view = render(<SchedulePanel ownerId="owner-a" />);
  fireEvent.change(screen.getByLabelText('Clip name'), { target: { value: 'Interview' } });
  fireEvent.change(screen.getByLabelText('Platform'), { target: { value: 'X' } });
  fireEvent.change(screen.getByLabelText('Date and time (your local timezone)'), {
    target: { value: '2030-01-02T14:30' },
  });
  fireEvent.change(screen.getByLabelText('Post text'), { target: { value: 'A new idea.' } });
  fireEvent.click(screen.getByRole('button', { name: 'Save plan' }));
  expect(screen.getByText(/does not publish posts or send notifications/)).toBeTruthy();
  expect(screen.getByText(/Upcoming/)).toBeTruthy();
  view.unmount();
  render(<SchedulePanel ownerId="owner-a" />);
  expect(screen.getByText('A new idea.')).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: 'Edit' }));
  fireEvent.change(screen.getByLabelText('Post text'), { target: { value: 'Edited copy.' } });
  fireEvent.click(screen.getByRole('button', { name: 'Save changes' }));
  expect(screen.getByText('Edited copy.')).toBeTruthy();
  expect(screen.queryByText('A new idea.')).toBeNull();
  fireEvent.click(screen.getByRole('button', { name: 'Remove' }));
  expect(screen.getByText('No plans yet.')).toBeTruthy();
});

it('rejects past times and preserves unreadable existing storage', () => {
  localStorage.setItem('studio:local-schedule:v1:owner-a', '{broken');
  const view = render(<SchedulePanel ownerId="owner-a" />);
  expect(screen.getByRole('alert').textContent).toContain('not overwritten');
  expect(screen.getByRole('button', { name: 'Save plan' }).hasAttribute('disabled')).toBe(true);
  view.unmount();
  localStorage.clear();
  render(<SchedulePanel ownerId="owner-a" />);
  fireEvent.change(screen.getByLabelText('Clip name'), { target: { value: 'Clip' } });
  fireEvent.change(screen.getByLabelText('Date and time (your local timezone)'), {
    target: { value: '2029-12-31T09:00' },
  });
  fireEvent.change(screen.getByLabelText('Post text'), { target: { value: 'Text' } });
  fireEvent.click(screen.getByRole('button', { name: 'Save plan' }));
  expect(screen.getByRole('alert').textContent).toContain('future');
  expect(localStorage.getItem('studio:local-schedule:v1:owner-a')).toBeNull();
});

it('refreshes visible plans when browser storage changes in another tab', () => {
  render(<SchedulePanel ownerId="owner-a" />);
  localStorage.setItem(
    'studio:local-schedule:v1:owner-a',
    JSON.stringify([
      {
        id: 'one',
        platform: 'X',
        title: 'Another tab',
        text: 'A saved plan',
        scheduledAt: new Date(2030, 0, 2, 14, 30).toISOString(),
      },
    ])
  );
  fireEvent(window, new StorageEvent('storage', { key: 'studio:local-schedule:v1:owner-a' }));
  expect(screen.getByText('A saved plan')).toBeTruthy();
});
