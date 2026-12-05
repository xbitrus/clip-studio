import { afterEach, expect, it, vi } from 'vitest';
import { DriveStorage } from './drive-storage';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

afterEach(() => vi.unstubAllGlobals());

it('looks up only the requested owner and content hash', async () => {
  const fetchMock = vi.fn(async () => Response.json({ files: [{ id: 'drive-file_123' }] }));
  vi.stubGlobal('fetch', fetchMock);
  const storage = new DriveStorage(async () => 'test-token');
  const owner = '4e70552f-eaa8-4c4e-a783-2d83abbd8993';
  expect(await storage.find(owner, 'a'.repeat(64))).toBe('drive-file_123');
  const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
  expect(new URL(url).searchParams.get('q')).toContain(owner);
  expect(new URL(url).searchParams.get('q')).toContain('a'.repeat(64));
  expect(new Headers(init.headers).get('authorization')).toBe('Bearer test-token');
});

it('rejects invalid keys before sending a request', async () => {
  const fetchMock = vi.fn();
  vi.stubGlobal('fetch', fetchMock);
  const storage = new DriveStorage(async () => 'test-token');
  await expect(storage.find("' or true", 'a'.repeat(64))).rejects.toThrow('Invalid storage key');
  await expect(storage.download('../bad', '/tmp/unneeded', 1)).rejects.toThrow(
    'Invalid Google Drive file ID'
  );
  expect(fetchMock).not.toHaveBeenCalled();
});

it('streams a private file to Drive and restores its exact bytes', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'drive-storage-test-'));
  try {
    const source = join(dir, 'source'),
      restored = join(dir, 'restored');
    await writeFile(source, 'clip bytes');
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        new Response(null, {
          status: 200,
          headers: { location: 'https://www.googleapis.com/upload/drive/v3/files?upload_id=test' },
        })
      )
      .mockResolvedValueOnce(Response.json({ id: 'file_123' }))
      .mockResolvedValueOnce(new Response('clip bytes'));
    vi.stubGlobal('fetch', fetchMock);
    const storage = new DriveStorage(async () => 'test-token');
    expect(
      await storage.upload(
        '4e70552f-eaa8-4c4e-a783-2d83abbd8993',
        'a'.repeat(64),
        source,
        'video/mp4'
      )
    ).toBe('file_123');
    await storage.download('file_123', restored, 10);
    expect(await readFile(restored, 'utf8')).toBe('clip bytes');
    expect(new Headers(fetchMock.mock.calls[1][1].headers).get('content-length')).toBe('10');
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

it('rejects a Drive response larger than its expected size', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'drive-storage-test-'));
  try {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response('too large'))
    );
    await expect(
      new DriveStorage(async () => 'test-token').download('file_123', join(dir, 'result'), 3)
    ).rejects.toThrow('exceeds expected size');
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});
