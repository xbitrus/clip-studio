// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { ManualCaption } from './manual-caption';
afterEach(cleanup);
it('adds a manual caption without transcription and validates source-relative times', () => {
  const add = vi.fn();
  render(<ManualCaption duration={70000} disabled={false} onAdd={add} />);
  fireEvent.change(screen.getByLabelText('Caption start'), { target: { value: '59.5' } });
  fireEvent.change(screen.getByLabelText('Caption end'), { target: { value: '1:01.250' } });
  fireEvent.change(screen.getByLabelText('Caption text'), { target: { value: 'Hello' } });
  fireEvent.click(screen.getByRole('button', { name: 'Add caption' }));
  expect(add).toHaveBeenCalledWith(59500, 61250, 'Hello');
  fireEvent.change(screen.getByLabelText('Caption start'), { target: { value: '5' } });
  fireEvent.change(screen.getByLabelText('Caption end'), { target: { value: '71' } });
  fireEvent.change(screen.getByLabelText('Caption text'), { target: { value: 'Outside' } });
  fireEvent.click(screen.getByRole('button', { name: 'Add caption' }));
  expect(screen.getByRole('alert').textContent).toContain('valid start and end');
  expect(add).toHaveBeenCalledTimes(1);
});
