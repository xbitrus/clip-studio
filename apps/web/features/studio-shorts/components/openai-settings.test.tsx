// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { projectRequest } from '@/features/studio-projects/project-api';
import { OpenAISettings } from './openai-settings';
vi.mock('@/features/studio-projects/project-api', () => ({ projectRequest: vi.fn() }));
afterEach(() => {
  cleanup();
  vi.resetAllMocks();
});

it('saves a key locally, clears the input, and reports configuration without displaying the key', async () => {
  vi.mocked(projectRequest)
    .mockResolvedValueOnce({ configured: false })
    .mockResolvedValueOnce({ configured: true });
  const change = vi.fn();
  render(<OpenAISettings configured={false} onChange={change} />);
  fireEvent.click(screen.getByText(/OpenAI settings/));
  const input = screen.getByLabelText('OpenAI API key') as HTMLInputElement;
  expect(input.type).toBe('password');
  fireEvent.change(input, { target: { value: 'sk-test-example' } });
  fireEvent.click(screen.getByRole('button', { name: 'Save key' }));
  await waitFor(() => expect(screen.getByText('Key saved on this computer.')).toBeTruthy());
  expect(input.value).toBe('');
  expect(change).toHaveBeenLastCalledWith(true);
  const [url, init] = vi.mocked(projectRequest).mock.calls[1];
  expect(url).toBe('/api/studio/local/openai');
  expect(init?.method).toBe('POST');
  expect(JSON.parse(String(init?.body))).toEqual({ apiKey: 'sk-test-example' });
});

it('removes the saved key and reports if an environment key still exists', async () => {
  vi.mocked(projectRequest).mockResolvedValue({ configured: true });
  const change = vi.fn();
  render(<OpenAISettings configured onChange={change} />);
  fireEvent.click(screen.getByText(/OpenAI settings/));
  fireEvent.click(screen.getByRole('button', { name: 'Remove saved key' }));
  await waitFor(() => expect(screen.getByText(/environment is still configured/)).toBeTruthy());
  expect(vi.mocked(projectRequest).mock.calls.at(-1)?.[1]?.method).toBe('DELETE');
});
