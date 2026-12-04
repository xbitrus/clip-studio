import { PublicAuth } from '@/features/auth/components/public-auth';
import { safeReturnPath } from '@/lib/safe-return-path';
import { isLocalMode } from '@/server/auth/local-mode';
import { redirect } from 'next/navigation';

export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{ callbackUrl?: string | string[] }>;
}) {
  if (isLocalMode()) redirect('/shorts');
  const raw = (await searchParams).callbackUrl;
  return (
    <PublicAuth
      signup
      returnTo={safeReturnPath(typeof raw === 'string' ? raw : raw === undefined ? '/' : null)}
    />
  );
}
