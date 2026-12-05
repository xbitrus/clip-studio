import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Readable } from 'node:stream';
import { afterEach, expect, it, vi } from 'vitest';

const fake = vi.hoisted(() => ({
  storage: undefined as
    | undefined
    | {
        find: ReturnType<typeof vi.fn>;
        upload: ReturnType<typeof vi.fn>;
        download: ReturnType<typeof vi.fn>;
      },
}));
vi.mock('./drive-storage', () => ({ configuredDriveStorage: () => fake.storage }));
import { AssetService } from './asset-service';

afterEach(() => {
  fake.storage = undefined;
});

it('persists uploaded bytes and restores a verified asset after local storage is lost', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'clip-drive-asset-'));
  const remote = new Map<string, Buffer>();
  let row: Record<string, unknown> | undefined;
  const db = {
    insert: () => ({
      values: (value: Record<string, unknown>) => ({
        onConflictDoNothing: () => ({
          returning: async () => {
            row = { ...value, durationMs: null, width: null, height: null };
            return [row];
          },
        }),
      }),
    }),
    select: () => ({ from: () => ({ where: async () => (row ? [row] : []) }) }),
  };
  fake.storage = {
    find: vi.fn(async () => (remote.has('bytes') ? 'file-id' : undefined)),
    upload: vi.fn(async (_owner: string, _hash: string, path: string) => {
      remote.set('bytes', await readFile(path));
      return 'file-id';
    }),
    download: vi.fn(async (_id: string, path: string) => writeFile(path, remote.get('bytes')!)),
  };
  try {
    const service = new AssetService(db as never, dir);
    const owner = '4e70552f-eaa8-4c4e-a783-2d83abbd8993';
    const asset = await service.ingest(owner, {
      filename: 'data.json',
      mediaType: 'application/json',
      stream: Readable.from(['{"ok":true}']),
    });
    expect(fake.storage.upload).toHaveBeenCalledOnce();
    await rm(join(dir, 'assets'), { recursive: true });
    expect(await readFile(await service.resolveFile(owner, asset.id), 'utf8')).toBe('{"ok":true}');
    expect(fake.storage.download).toHaveBeenCalledOnce();
    await rm(join(dir, 'assets'), { recursive: true });
    remote.set('bytes', Buffer.from('{"ok":false}'));
    await expect(service.resolveFile(owner, asset.id)).rejects.toThrow();
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});
