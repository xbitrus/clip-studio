#!/usr/bin/env node
// Authorize the owner's Google Drive for a private test deployment.
// Pass the path to the Google OAuth client JSON downloaded from Cloud Console.
import { randomBytes, createHash, timingSafeEqual } from 'node:crypto';
import { createServer } from 'node:http';
import { readFile, open } from 'node:fs/promises';
import { resolve } from 'node:path';

const redirect = 'http://localhost:3097/oauth/callback';
const output = resolve('.env.drive.local');
const clientPath = process.argv[2];
if (!clientPath) throw new Error('Usage: node scripts/authorize-drive.mjs /path/to/oauth-client.json');
const file = JSON.parse(await readFile(clientPath, 'utf8'));
const client = file.web;
if (typeof client?.client_id !== 'string' || !/^[\w.-]+\.apps\.googleusercontent\.com$/.test(client.client_id) ||
    typeof client?.client_secret !== 'string' || !/^[\w-]+$/.test(client.client_secret))
  throw new Error('Expected a Google web OAuth client JSON file.');
const state = randomBytes(32).toString('base64url');
const verifier = randomBytes(48).toString('base64url');
const challenge = createHash('sha256').update(verifier).digest('base64url');
const authUrl = new URL('https://accounts.google.com/o/oauth2/v2/auth');
for (const [key, value] of Object.entries({
  client_id: client.client_id, redirect_uri: redirect, response_type: 'code',
  scope: 'https://www.googleapis.com/auth/drive.file', access_type: 'offline',
  prompt: 'consent', state, code_challenge: challenge, code_challenge_method: 'S256',
})) authUrl.searchParams.set(key, value);

let completed = false;
const server = createServer(async (request, response) => {
  const url = new URL(request.url ?? '/', redirect);
  if (request.method !== 'GET' || url.pathname !== '/oauth/callback' || completed) {
    response.writeHead(404).end('Not found'); return;
  }
  const received = Buffer.from(url.searchParams.get('state') ?? '');
  const expected = Buffer.from(state);
  if (received.length !== expected.length || !timingSafeEqual(received, expected)) {
    response.writeHead(400).end('Invalid authorization response.'); return;
  }
  completed = true;
  try {
    const code = url.searchParams.get('code');
    if (!code) throw new Error('Authorization was declined.');
    const tokenResponse = await fetch('https://oauth2.googleapis.com/token', {
      method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ code, client_id: client.client_id, client_secret: client.client_secret,
        redirect_uri: redirect, grant_type: 'authorization_code', code_verifier: verifier }),
      redirect: 'error',
    });
    if (!tokenResponse.ok) throw new Error('Google did not accept the authorization response.');
    const token = await tokenResponse.json();
    if (typeof token.refresh_token !== 'string' || !/^[\w/.-]+$/.test(token.refresh_token)) throw new Error('Google did not return an offline authorization.');
    const out = await open(output, 'wx', 0o600);
    try {
      await out.writeFile([
        'CLIP_STUDIO_STORAGE=google-drive',
        `GOOGLE_DRIVE_CLIENT_ID=${client.client_id}`,
        `GOOGLE_DRIVE_CLIENT_SECRET=${client.client_secret}`,
        `GOOGLE_DRIVE_REFRESH_TOKEN=${token.refresh_token}`,
        '',
      ].join('\n'));
    } finally { await out.close(); }
    response.writeHead(200, { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'no-store' }).end('Drive authorization saved. You can close this tab.');
    console.log(`Authorization saved securely to ${output}. Do not share this file.`);
  } catch (error) {
    response.writeHead(400, { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'no-store' }).end('Authorization did not complete. Return to Clip Studio for help.');
    console.error(error instanceof Error ? error.message : 'Authorization failed.');
    process.exitCode = 1;
  } finally { server.close(); }
});
server.listen(3097, '127.0.0.1', () => {
  console.log('Open this link to authorize Clip Studio for files it creates:');
  console.log(authUrl.toString());
});
setTimeout(() => { if (!completed) { console.error('Authorization timed out.'); server.close(); process.exitCode = 1; } }, 10 * 60 * 1000).unref();
