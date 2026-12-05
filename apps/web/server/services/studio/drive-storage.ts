import { createReadStream } from 'node:fs';
import { stat } from 'node:fs/promises';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { createWriteStream } from 'node:fs';

export function configuredDriveStorage(env: NodeJS.ProcessEnv = process.env) {
  if (env.CLIP_STUDIO_STORAGE !== 'google-drive') return undefined;
  const {
    GOOGLE_DRIVE_CLIENT_ID: clientId,
    GOOGLE_DRIVE_CLIENT_SECRET: secret,
    GOOGLE_DRIVE_REFRESH_TOKEN: refresh,
  } = env;
  if (!clientId || !secret || !refresh) throw new Error('Google Drive storage is not configured.');
  return new DriveStorage(async () => {
    const response = await fetch('https://oauth2.googleapis.com/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        client_id: clientId,
        client_secret: secret,
        refresh_token: refresh,
        grant_type: 'refresh_token',
      }),
      redirect: 'error',
    });
    if (!response.ok) throw new Error('Google Drive authorization needs attention.');
    const data = (await response.json()) as { access_token?: unknown };
    if (typeof data.access_token !== 'string' || !data.access_token)
      throw new Error('Google Drive authorization failed.');
    return data.access_token;
  });
}

/** Drive storage is private; tokens and resumable-upload URLs must never be logged. */
export class DriveStorage {
  constructor(private readonly getToken: () => Promise<string>) {}

  private async request(url: string, init: RequestInit = {}) {
    const headers = new Headers(init.headers);
    headers.set('Authorization', `Bearer ${await this.getToken()}`);
    const response = await fetch(url, { ...init, headers, redirect: 'error' });
    if (!response.ok) throw new Error(`Google Drive request failed (${response.status}).`);
    return response;
  }

  async find(owner: string, hash: string): Promise<string | undefined> {
    if (!/^[0-9a-f-]{36}$/.test(owner) || !/^[0-9a-f]{64}$/.test(hash))
      throw new Error('Invalid storage key.');
    const q = `trashed = false and appProperties has { key='owner' and value='${owner}' } and appProperties has { key='hash' and value='${hash}' }`;
    const url = new URL('https://www.googleapis.com/drive/v3/files');
    url.searchParams.set('q', q);
    url.searchParams.set('fields', 'files(id),nextPageToken');
    url.searchParams.set('pageSize', '2');
    const result = (await (await this.request(url.toString())).json()) as {
      files?: { id?: unknown }[];
    };
    const id = result.files?.[0]?.id;
    return typeof id === 'string' && /^[\w-]+$/.test(id) ? id : undefined;
  }

  async upload(owner: string, hash: string, path: string, mediaType: string) {
    if (!/^[0-9a-f-]{36}$/.test(owner) || !/^[0-9a-f]{64}$/.test(hash))
      throw new Error('Invalid storage key.');
    const { size } = await stat(path);
    if (!size) throw new Error('Cannot upload an empty file.');
    const response = await this.request(
      'https://www.googleapis.com/upload/drive/v3/files?uploadType=resumable&fields=id',
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Upload-Content-Type': mediaType,
          'X-Upload-Content-Length': String(size),
        },
        body: JSON.stringify({ name: hash, appProperties: { owner, hash } }),
      }
    );
    const location = response.headers.get('location');
    if (!location) throw new Error('Google Drive did not return an upload session.');
    const session = new URL(location);
    if (session.protocol !== 'https:' || session.hostname !== 'www.googleapis.com')
      throw new Error('Invalid Google Drive upload session.');
    const upload = await this.request(session.toString(), {
      method: 'PUT',
      headers: { 'Content-Type': mediaType, 'Content-Length': String(size) },
      body: Readable.toWeb(createReadStream(path)) as ReadableStream,
      duplex: 'half',
    } as RequestInit);
    const result = (await upload.json()) as { id?: unknown };
    if (typeof result.id !== 'string' || !/^[\w-]+$/.test(result.id))
      throw new Error('Google Drive did not confirm the uploaded file.');
    return result.id;
  }

  async download(id: string, destination: string, maxBytes: number) {
    if (!/^[\w-]+$/.test(id)) throw new Error('Invalid Google Drive file ID.');
    if (!Number.isSafeInteger(maxBytes) || maxBytes < 1) throw new Error('Invalid file size.');
    const response = await this.request(
      `https://www.googleapis.com/drive/v3/files/${id}?alt=media`
    );
    if (!response.body) throw new Error('Google Drive returned an empty response.');
    let received = 0;
    await pipeline(
      Readable.fromWeb(response.body as import('node:stream/web').ReadableStream),
      async function* (chunks: AsyncIterable<Uint8Array>) {
        for await (const chunk of chunks) {
          received += chunk.byteLength;
          if (received > maxBytes) throw new Error('Google Drive file exceeds expected size.');
          yield chunk;
        }
        if (received !== maxBytes) throw new Error('Google Drive file has unexpected size.');
      },
      createWriteStream(destination, { flags: 'wx', mode: 0o600 })
    );
  }
}
