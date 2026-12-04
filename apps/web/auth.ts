import { headers } from 'next/headers';
import { db } from '@/server/db';
import { createAuth } from '@/server/auth/config';
import { resolveIdentity } from '@/server/auth/user-jwt';
import { requireEnv } from '@/server/lib/utils';
import { eq } from 'drizzle-orm';
import { users } from '@/server/db/schema';
import { localModeConfig, permitsLocalRequest } from '@/server/auth/local-mode';

export const betterAuthServer = createAuth(db, {
  baseURL: requireEnv('BETTER_AUTH_URL'),
  secret: requireEnv('BETTER_AUTH_SECRET'),
});

export async function auth(request?: Request) {
  const local = localModeConfig();
  if (local) {
    const requestHeaders = request?.headers ?? (await headers());
    if (!permitsLocalRequest(requestHeaders, request?.method ?? 'GET', local)) return null;
    const [user] = await db
      .select({ id: users.id, email: users.email, name: users.name, image: users.image })
      .from(users)
      .where(eq(users.id, local.userId));
    return user ? { user, session: { id: '00000000-0000-4000-8000-000000000000' } } : null;
  }
  return resolveIdentity(
    db,
    betterAuthServer,
    request?.headers ?? (await headers()),
    request?.method
  );
}
