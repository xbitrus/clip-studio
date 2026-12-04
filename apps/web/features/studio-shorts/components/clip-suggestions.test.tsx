// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { projectRequest } from '@/features/studio-projects/project-api';
import { ClipSuggestions } from './clip-suggestions';
vi.mock('@/features/studio-projects/project-api', () => ({ projectRequest: vi.fn() }));
afterEach(() => {
  cleanup();
  vi.resetAllMocks();
});
it('finds candidates, adds a range, and generates editable social copy for the selected clip', async () => {
  vi.mocked(projectRequest)
    .mockResolvedValueOnce({
      clips: [
        {
          title: 'A good moment',
          reason: 'Complete thought',
          startMs: 1000,
          endMs: 2000,
          score: 90,
        },
      ],
    })
    .mockResolvedValueOnce({ caption: 'A social draft' });
  const onAdd = vi.fn();
  render(
    <ClipSuggestions
      assetId="asset"
      available
      cues={[{ id: 'cue', startMs: 0, endMs: 3000, text: 'spoken words' }]}
      clips={[{ id: 'one', startMs: 1000, endMs: 2000 }]}
      onAdd={onAdd}
    />
  );
  fireEvent.click(screen.getByRole('button', { name: 'Find suggested clips' }));
  await waitFor(() => expect(screen.getByText('A good moment')).toBeTruthy());
  fireEvent.click(screen.getByRole('button', { name: 'Add suggested clip' }));
  expect(onAdd).toHaveBeenCalledWith(1000, 2000);
  fireEvent.click(screen.getByRole('button', { name: 'Suggest social caption' }));
  await waitFor(() =>
    expect((screen.getByLabelText('Social caption') as HTMLTextAreaElement).value).toBe(
      'A social draft'
    )
  );
  fireEvent.change(screen.getByLabelText('Social caption'), {
    target: { value: 'My edited draft' },
  });
  expect((screen.getByLabelText('Social caption') as HTMLTextAreaElement).value).toBe(
    'My edited draft'
  );
  expect(vi.mocked(projectRequest).mock.calls[0][0]).toBe('/api/studio/shorts/suggestions');
  expect(vi.mocked(projectRequest).mock.calls[1][0]).toBe('/api/studio/shorts/suggestions');
  expect(JSON.parse(String(vi.mocked(projectRequest).mock.calls[1][1]?.body))).toMatchObject({
    action: 'caption',
    startMs: 1000,
    endMs: 2000,
  });
});
it('makes the key and transcript prerequisites clear', () => {
  render(
    <ClipSuggestions assetId="asset" available={false} cues={[]} clips={[]} onAdd={vi.fn()} />
  );
  expect(screen.getByText(/Add an OpenAI API key/)).toBeTruthy();
  expect(screen.getByText(/Transcribe the video/)).toBeTruthy();
  expect(
    (screen.getByRole('button', { name: 'Find suggested clips' }) as HTMLButtonElement).disabled
  ).toBe(true);
});
