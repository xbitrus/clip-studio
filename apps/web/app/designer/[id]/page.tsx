import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { workspacePage } from '@/server/auth/page-policy';
import { db } from '@/server/db';
import { ProjectNotFoundError, ProjectService } from '@/server/services/studio/project-service';
import { Designer } from '@/features/studio-designer/components/designer';

export const metadata: Metadata = { title: 'Designer · Video Wizard' };

export default workspacePage('/designer/[id]', async (user, { params, searchParams }) => {
  const { id } = await params;
  const initial = await new ProjectService(db).get(user.id, id!).catch((error: unknown) => {
    if (error instanceof ProjectNotFoundError) notFound();
    throw error;
  });
  if (initial.importContext?.mode === 'original')
    return (
      <main className="studio-workspace">
        <h1>{initial.document.title}</h1>
        <h2>Original file · Read-only</h2>
        <p>This source does not have an editable scene model.</p>
        {initial.importContext.originalAssetId ? (
          <video
            controls
            className="max-h-[70vh] max-w-full"
            aria-label="Play original file"
            src={'/api/studio/assets/' + encodeURIComponent(initial.importContext.originalAssetId)}
          />
        ) : (
          <p>The registered original video is missing.</p>
        )}
      </main>
    );
  const { shorts } = await searchParams;
  const shortsSource =
    typeof shorts === 'string' && initial.document.assetIds.includes(shorts) ? shorts : undefined;
  return <Designer key={id} initial={initial} shortsSource={shortsSource} />;
});
