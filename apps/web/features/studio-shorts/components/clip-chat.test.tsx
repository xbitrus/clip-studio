// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { projectRequest } from '@/features/studio-projects/project-api';
import { ClipChat } from './clip-chat';
vi.mock('@/features/studio-projects/project-api', () => ({ projectRequest: vi.fn() }));
afterEach(() => {
  cleanup();
  vi.resetAllMocks();
});

it('sends only the selected clip transcript and displays a reply', async () => {
  vi.mocked(projectRequest).mockResolvedValue({ reply: 'Try a shorter opening.' });
  render(
    <ClipChat
      assetId="asset"
      available
      clips={[{ id: 'one', startMs: 1000, endMs: 3000 }]}
      captions={[
        { id: 'a', startMs: 1200, endMs: 1600, text: 'Relevant words' },
        { id: 'b', startMs: 4000, endMs: 5000, text: 'Outside clip' },
      ]}
    />
  );
  fireEvent.change(screen.getByLabelText('Message'), { target: { value: 'Suggest a hook' } });
  fireEvent.click(screen.getByRole('button', { name: 'Send message' }));
  await waitFor(() => expect(screen.getByText('Try a shorter opening.')).toBeTruthy());
  const options = vi.mocked(projectRequest).mock.calls[0][1]!;
  expect(JSON.parse(String(options.body))).toMatchObject({
    assetId: 'asset',
    startMs: 1000,
    endMs: 3000,
    transcript: 'Relevant words',
    messages: [{ role: 'user', content: 'Suggest a hook' }],
  });
});

it('explains missing configuration and prevents sending', () => {
  render(
    <ClipChat
      assetId="asset"
      available={false}
      clips={[{ id: 'one', startMs: 0, endMs: 1000 }]}
      captions={[]}
    />
  );
  expect(screen.getByText(/Add an OpenAI API key/)).toBeTruthy();
  expect((screen.getByRole('button', { name: 'Send message' }) as HTMLButtonElement).disabled).toBe(
    true
  );
});

it('clears the conversation when the selected clip changes', async () => {
  vi.mocked(projectRequest).mockResolvedValue({ reply: 'A suggestion for the first clip.' });
  render(
    <ClipChat
      assetId="asset"
      available
      clips={[
        { id: 'one', startMs: 0, endMs: 1000 },
        { id: 'two', startMs: 1000, endMs: 2000 },
      ]}
      captions={[]}
    />
  );
  fireEvent.change(screen.getByLabelText('Message'), { target: { value: 'Suggest a hook' } });
  fireEvent.click(screen.getByRole('button', { name: 'Send message' }));
  await waitFor(() => expect(screen.getByText('A suggestion for the first clip.')).toBeTruthy());
  fireEvent.change(screen.getByLabelText('Clip'), { target: { value: 'two' } });
  expect(screen.queryByText('A suggestion for the first clip.')).toBeNull();
});
