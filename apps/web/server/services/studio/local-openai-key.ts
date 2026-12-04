import { randomUUID } from 'node:crypto';
import { constants } from 'node:fs';
import { chmod, mkdir, open, readFile, rename, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { resolveStudioDataDir } from '@workspace/render-contract/storage';
import { createOpenAI } from '@ai-sdk/openai';
import { ValidationError } from '@/server/lib/utils';

const name = '.env.openai.local';
const keyPattern = /^sk-[A-Za-z0-9_-]{10,250}$/;
const keyPath = () => join(resolveStudioDataDir(), name);

/** The configured key is never returned to the browser. */
export async function getLocalOpenAIKey() {
  try {
    const value = await readFile(keyPath(), 'utf8');
    const match = /^OPENAI_API_KEY=(sk-[A-Za-z0-9_-]{10,250})\n$/.exec(value);
    if (!match) throw new Error('Invalid private key file');
    return match[1]!;
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error;
    return process.env.OPENAI_API_KEY?.trim() || undefined;
  }
}

export async function saveLocalOpenAIKey(input: unknown) {
  if (typeof input !== 'string' || !keyPattern.test(input.trim()))
    throw new ValidationError('Enter a valid OpenAI API key.');
  const directory = resolveStudioDataDir();
  await mkdir(directory, { recursive: true, mode: 0o700 });
  const temporary = join(directory, `.openai-${randomUUID()}.tmp`);
  try {
    const handle = await open(
      temporary,
      constants.O_WRONLY | constants.O_CREAT | constants.O_EXCL,
      0o600
    );
    try {
      await handle.writeFile(`OPENAI_API_KEY=${input.trim()}\n`, 'utf8');
    } finally {
      await handle.close();
    }
    await rename(temporary, keyPath());
    await chmod(keyPath(), 0o600);
  } finally {
    await rm(temporary, { force: true });
  }
}

export async function clearLocalOpenAIKey() {
  await rm(keyPath(), { force: true });
  return !!(await getLocalOpenAIKey());
}

export function localOpenAIModel(key: string) {
  return createOpenAI({ apiKey: key })('gpt-5-mini');
}
