import { AssetService } from '@/server/services/studio/asset-service';
import { suggestFromTranscript } from '@/server/services/studio/clip-suggestions';
import { db } from '@/server/db';
import { projectResponse, readJson } from '../../projects/http';
import { isLocalMode } from '@/server/auth/local-mode';

export const runtime = 'nodejs';
const assets = new AssetService(db);

export function POST(request: Request) {
  if (!isLocalMode())
    return Response.json({ success: false, error: 'Not found.' }, { status: 404 });
  return projectResponse(request, async (owner) =>
    suggestFromTranscript(assets, owner, await readJson(request), request.signal)
  );
}
