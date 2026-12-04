import { isLocalMode } from '@/server/auth/local-mode';
import { requireAuth, UnauthorizedError } from '@/server/lib/auth';
import { ValidationError } from '@/server/lib/utils';
import {
  clearLocalOpenAIKey,
  getLocalOpenAIKey,
  saveLocalOpenAIKey,
} from '@/server/services/studio/local-openai-key';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
const reply = (data: unknown, status = 200) =>
  Response.json(data, { status, headers: { 'Cache-Control': 'no-store' } });

async function handle(request: Request, operation: 'get' | 'save' | 'clear') {
  if (!isLocalMode()) return reply({ success: false, error: 'Not found.' }, 404);
  try {
    await requireAuth(request);
    if (operation === 'get')
      return reply({ success: true, data: { configured: !!(await getLocalOpenAIKey()) } });
    if (operation === 'clear')
      return reply({ success: true, data: { configured: await clearLocalOpenAIKey() } });
    const length = Number(request.headers.get('content-length') ?? 0);
    if (length > 4096) throw new ValidationError('Invalid key request.');
    const reader = request.body?.getReader();
    if (!reader) throw new ValidationError('Enter an OpenAI API key.');
    const chunks: Uint8Array[] = [];
    let total = 0;
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      total += value.byteLength;
      if (total > 4096) {
        await reader.cancel();
        throw new ValidationError('Invalid key request.');
      }
      chunks.push(value);
    }
    const body = Buffer.concat(chunks).toString('utf8');
    let parsed: unknown;
    try {
      parsed = JSON.parse(body);
    } catch {
      throw new ValidationError('Invalid key request.');
    }
    if (
      !parsed ||
      typeof parsed !== 'object' ||
      Object.keys(parsed).length !== 1 ||
      !('apiKey' in parsed)
    )
      throw new ValidationError('Invalid key request.');
    await saveLocalOpenAIKey(parsed.apiKey);
    return reply({ success: true, data: { configured: true } });
  } catch (error) {
    if (error instanceof UnauthorizedError)
      return reply({ success: false, error: 'Request not authorized.' }, 401);
    if (error instanceof ValidationError)
      return reply({ success: false, error: error.message }, 400);
    return reply({ success: false, error: 'Could not update local AI settings.' }, 500);
  }
}
export const GET = (request: Request) => handle(request, 'get');
export const POST = (request: Request) => handle(request, 'save');
export const DELETE = (request: Request) => handle(request, 'clear');
