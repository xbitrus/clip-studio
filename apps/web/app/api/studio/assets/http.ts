import { NextResponse } from 'next/server';

import { db } from '@/server/db';
import { requireAuth, UnauthorizedError } from '@/server/lib/auth';
import { ValidationError } from '@/server/lib/utils';
import { AssetNotFoundError, AssetService } from '@/server/services/studio/asset-service';

export const assetService = new AssetService(db);

export async function assetResponse(
  request: Request,
  action: (ownerId: string) => Promise<Response>
) {
  try {
    return await action((await requireAuth(request)).id);
  } catch (error) {
    if (error instanceof UnauthorizedError) {
      return NextResponse.json(
        { success: false, error: 'Sign in to access assets.' },
        { status: 401 }
      );
    }
    if (error instanceof ValidationError || error instanceof AssetNotFoundError) {
      return NextResponse.json(
        { success: false, error: error.message },
        { status: error instanceof ValidationError ? 400 : 404 }
      );
    }
    console.error('Studio asset request failed:', error);
    return NextResponse.json(
      { success: false, error: 'Could not complete the asset operation.' },
      { status: 500 }
    );
  }
}
