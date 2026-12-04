import Link from 'next/link';
import { headers } from 'next/headers';
import { redirect } from 'next/navigation';

import { auth, betterAuthServer } from '@/auth';
import { Button } from '@workspace/ui/components/button';

export const metadata = { referrer: 'no-referrer' } as const;

const authorizePath = '/cli/authorize';
const codeFormat = /^[A-Z0-9]{4}-?[A-Z0-9]{4}$/;

async function answerRequest(expectedAccount: string, form: FormData) {
  const userCode = form.get('user_code');
  const decision = form.get('decision');
  if (
    typeof userCode !== 'string' ||
    !codeFormat.test(userCode) ||
    (decision !== 'approve' && decision !== 'deny')
  ) {
    redirect(authorizePath + '?result=invalid');
  }

  const requestHeaders = await headers();
  if (requestHeaders.get('origin') !== betterAuthServer.options.baseURL) {
    redirect(authorizePath + '?result=invalid');
  }
  const identity = await auth();
  if (!identity) {
    redirect('/signin?callbackUrl=' + encodeURIComponent(authorizePath + '?user_code=' + userCode));
  }

  if (identity.user.id !== expectedAccount) {
    redirect(authorizePath + '?user_code=' + userCode + '&result=account-changed');
  }

  try {
    // Better Auth links the code to the current account before accepting a decision.
    await betterAuthServer.api.deviceVerify({
      headers: requestHeaders,
      query: { user_code: userCode },
    });
    const body = { userCode };
    if (decision === 'approve') {
      await betterAuthServer.api.deviceApprove({ headers: requestHeaders, body });
    } else {
      await betterAuthServer.api.deviceDeny({ headers: requestHeaders, body });
    }
  } catch {
    redirect(authorizePath + '?result=invalid');
  }

  redirect(authorizePath + '?result=' + decision);
}

export default async function AuthorizeCliPage({
  searchParams,
}: {
  searchParams: Promise<{ user_code?: string | string[]; result?: string | string[] }>;
}) {
  const { user_code: userCode, result } = await searchParams;
  const validCode = typeof userCode === 'string' && codeFormat.test(userCode);
  const status =
    result === 'approve'
      ? 'CLI authorized. You can close this tab and return to your terminal.'
      : result === 'deny'
        ? 'Request denied.'
        : result === 'invalid' || !validCode
          ? 'The request is invalid or has expired. Run the sign-in command again.'
          : null;
  const identity = status ? null : await auth();
  const displayedAccount = identity?.user.id;
  async function submit(form: FormData) {
    'use server';
    if (!displayedAccount) redirect(authorizePath + '?result=invalid');
    await answerRequest(displayedAccount, form);
  }

  const signIn =
    '/signin?callbackUrl=' + encodeURIComponent(authorizePath + '?user_code=' + userCode);

  return (
    <main className="mx-auto flex min-h-[60vh] w-full max-w-md flex-col justify-center gap-5 p-6">
      <h1 className="text-2xl font-semibold">Authorize Video Wizard CLI</h1>
      {status ? (
        <p role="status">{status}</p>
      ) : identity ? (
        <>
          <p>
            The CLI will be able to access Studio using <strong>{identity.user.email}</strong>.
            Check that this code matches the one in your terminal, and authorize only if you started the request.
          </p>
          <p className="font-mono text-xl font-semibold">{userCode}</p>
          {result === 'account-changed' && (
            <p role="status">Your account changed. Check the current account before authorizing.</p>
          )}
          <form action={submit} className="flex flex-wrap gap-3">
            <input type="hidden" name="user_code" value={userCode} />
            <Button type="submit" name="decision" value="approve" className="min-h-12">
              Authorize CLI
            </Button>
            <Button
              type="submit"
              name="decision"
              value="deny"
              variant="outline"
              className="min-h-12"
            >
              Deny
            </Button>
          </form>
        </>
      ) : (
        <Button asChild className="min-h-12">
          <Link href={signIn}>Sign in to continue</Link>
        </Button>
      )}
    </main>
  );
}
