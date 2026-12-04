import { db } from '@/server/db';
import { AssetService } from '@/server/services/studio/asset-service';
import { chatAboutClip } from '@/server/services/studio/clip-chat';
import { projectResponse, readJson } from '../../projects/http';
import { isLocalMode } from '@/server/auth/local-mode';

const assets = new AssetService(db);

export function POST(request: Request) {
  if (!isLocalMode())
    return Response.json({ success: false, error: 'Not found.' }, { status: 404 });
  return projectResponse(request, async (owner) =>
    chatAboutClip(assets, owner, await readJson(request))
  );
}
