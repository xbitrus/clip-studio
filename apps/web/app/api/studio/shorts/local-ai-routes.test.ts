import { expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({ isLocalMode: vi.fn(() => false), projectResponse: vi.fn() }));
vi.mock('@/server/auth/local-mode', () => ({ isLocalMode: mocks.isLocalMode }));
vi.mock('@/server/db', () => ({ db: {} }));
vi.mock('@/server/services/studio/asset-service', () => ({ AssetService: class {} }));
vi.mock('@/server/services/studio/clip-chat', () => ({ chatAboutClip: vi.fn() }));
vi.mock('@/server/services/studio/clip-suggestions', () => ({ suggestFromTranscript: vi.fn() }));
vi.mock('../projects/http', () => ({ projectResponse: mocks.projectResponse, readJson: vi.fn() }));

import { POST as chat } from './chat/route';
import { POST as suggestions } from './suggestions/route';

it('does not expose AI calls or parse requests outside local mode', async () => {
  const request = new Request('https://example.test/api/studio/shorts/chat', {
    method: 'POST',
    body: '{',
  });
  expect((await chat(request)).status).toBe(404);
  expect((await suggestions(request)).status).toBe(404);
  expect(mocks.projectResponse).not.toHaveBeenCalled();
  expect(request.bodyUsed).toBe(false);
});
