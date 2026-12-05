import { workspacePage } from '@/server/auth/page-policy';
import { ShortsWorkspace } from '@/features/studio-shorts/components/shorts-workspace';
import { isLocalMode } from '@/server/auth/local-mode';
import { hostedTestMediaEnabled } from '@/server/auth/hosted-test';
export const metadata = { title: 'Clip studio · Clip Studio' };
export default workspacePage('/shorts', async (user, { searchParams }) => {
  const { source } = await searchParams;
  const sourceId = typeof source === 'string' ? source : undefined;
  return (
    <ShortsWorkspace
      key={user.id + (sourceId ?? '')}
      ownerId={user.id}
      sourceId={sourceId}
      analysisAvailable={!!process.env.OPENAI_API_KEY}
      localMode={isLocalMode()}
      hostedMode={hostedTestMediaEnabled()}
    />
  );
});
