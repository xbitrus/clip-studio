import { beforeEach, expect, it, vi } from 'vitest';
const mock = vi.hoisted(() => ({
  local: vi.fn(),
  auth: vi.fn(),
  save: vi.fn(),
  get: vi.fn(),
  clear: vi.fn(),
}));
vi.mock('@/server/auth/local-mode', () => ({ isLocalMode: mock.local }));
vi.mock('@/server/lib/auth', () => ({
  requireAuth: mock.auth,
  UnauthorizedError: class UnauthorizedError extends Error {},
}));
vi.mock('@/server/services/studio/local-openai-key', () => ({
  saveLocalOpenAIKey: mock.save,
  getLocalOpenAIKey: mock.get,
  clearLocalOpenAIKey: mock.clear,
}));
import { DELETE, GET, POST } from './route';

beforeEach(() => {
  vi.clearAllMocks();
  mock.local.mockReturnValue(true);
  mock.auth.mockResolvedValue({ id: 'owner' });
  mock.save.mockResolvedValue(undefined);
  mock.get.mockResolvedValue(undefined);
  mock.clear.mockResolvedValue(false);
});
it('accepts a key without returning it and reports status without caching', async () => {
  const key = 'sk-test_123456789012345';
  const response = await POST(
    new Request('http://localhost/api', { method: 'POST', body: JSON.stringify({ apiKey: key }) })
  );
  expect(response.status).toBe(200);
  expect(await response.text()).not.toContain(key);
  expect(response.headers.get('cache-control')).toBe('no-store');
  expect(mock.save).toHaveBeenCalledWith(key);
  const status = await GET(new Request('http://localhost/api'));
  expect(await status.json()).toEqual({ success: true, data: { configured: false } });
  const removed = await DELETE(new Request('http://localhost/api', { method: 'DELETE' }));
  expect(await removed.json()).toEqual({ success: true, data: { configured: false } });
});
it('rejects untrusted origins and hosted mode before storing a key', async () => {
  const { UnauthorizedError } = await import('@/server/lib/auth');
  mock.auth.mockRejectedValueOnce(new UnauthorizedError());
  const denied = await POST(
    new Request('http://localhost/api', {
      method: 'POST',
      body: JSON.stringify({ apiKey: 'sk-test_123456789012345' }),
    })
  );
  expect(denied.status).toBe(401);
  mock.local.mockReturnValue(false);
  expect((await GET(new Request('http://localhost/api'))).status).toBe(404);
  expect(mock.save).not.toHaveBeenCalled();
});
