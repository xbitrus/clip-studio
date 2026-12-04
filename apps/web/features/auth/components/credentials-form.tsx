'use client';

import { useState, type FormEvent } from 'react';
import { getGlobalBroadcastChannel } from 'better-auth/client';
import { Button } from '@workspace/ui/components/button';
import { Input } from '@workspace/ui/components/input';
import { Label } from '@workspace/ui/components/label';
import { authClient } from '@/lib/auth-client';
import { MIN_PASSWORD_LENGTH, MAX_PASSWORD_LENGTH } from '@/lib/password-policy';

export function CredentialsForm({
  signup = false,
  initialEmail = '',
  onSuccess,
}: {
  signup?: boolean;
  initialEmail?: string;
  onSuccess: (ownerId: string) => void | Promise<void>;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [visible, setVisible] = useState(false);
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const form = new FormData(event.currentTarget);
    const email = String(form.get('email')).trim();
    const password = String(form.get('password'));
    setBusy(true);
    setError('');
    try {
      const result = signup
        ? await authClient.signUp.email({
            name: String(form.get('name') ?? '').trim() || email,
            email,
            password,
          })
        : await authClient.signIn.email({ email, password });
      if (result.error || !result.data?.user) {
        setError(
          result.error?.status === 429
            ? 'Too many attempts. Wait a moment before trying again.'
            : signup
              ? 'Could not create your account. Check your email and password.'
              : 'Could not sign in. Check your email and password.'
        );
        return;
      }
      // Better Auth 1.7.27 broadcasts sign-out, but successful sign-in only refreshes this tab.
      getGlobalBroadcastChannel().post({
        event: 'session',
        data: { trigger: 'getSession' },
        clientId: Math.random().toString(36).slice(2),
      });
      await onSuccess(result.data.user.id);
    } catch {
      setError('Could not connect to the studio. Please try again.');
    } finally {
      setBusy(false);
    }
  }
  return (
    <form method="post" onSubmit={submit} className="space-y-5">
      {signup && (
        <div className="space-y-2">
          <Label htmlFor="name">Name (optional)</Label>
          <Input className="min-h-12" id="name" name="name" autoComplete="name" />
        </div>
      )}
      <div className="space-y-2">
        <Label htmlFor="email">Email</Label>
        <Input
          className="min-h-12"
          id="email"
          name="email"
          type="email"
          autoComplete="username"
          inputMode="email"
          spellCheck={false}
          defaultValue={initialEmail}
          required
        />
      </div>
      <div className="space-y-2">
        <Label htmlFor="password">Password</Label>
        <Input
          className="min-h-12"
          id="password"
          name="password"
          type={visible ? 'text' : 'password'}
          autoComplete={signup ? 'new-password' : 'current-password'}
          minLength={signup ? MIN_PASSWORD_LENGTH : undefined}
          maxLength={signup ? MAX_PASSWORD_LENGTH : undefined}
          aria-describedby={signup ? 'password-hint' : undefined}
          required
        />
        {signup && (
          <p className="text-sm text-muted-foreground" id="password-hint">
            Between {MIN_PASSWORD_LENGTH} and {MAX_PASSWORD_LENGTH} characters.
          </p>
        )}
        <button
          className="min-h-12 text-sm underline"
          type="button"
          aria-pressed={visible}
          onClick={() => setVisible(!visible)}
        >
          Show password
        </button>
      </div>
      {error && (
        <p role="alert" className="text-destructive text-sm">
          {error}
        </p>
      )}
      <Button type="submit" className="min-h-12 w-full" disabled={busy}>
        {busy ? 'Just a moment…' : signup ? 'Create account' : 'Sign in'}
      </Button>
    </form>
  );
}
