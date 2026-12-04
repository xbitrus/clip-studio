import Link from 'next/link';
import { redirect } from 'next/navigation';
import { workspacePage } from '@/server/auth/page-policy';
import { isLocalMode } from '@/server/auth/local-mode';
import { db } from '@/server/db';
import { ProjectService } from '@/server/services/studio/project-service';
import { WorkspaceDrafts } from '@/features/studio-projects/components/workspace-drafts';
import { ProjectRow } from '@/features/studio-projects/components/project-library';

const actions = [
  ['Create shorts', '/shorts', 'Select moments from a video.'],
  ['Add captions', '/subtitle-generator', 'Edit captions and download a file or video.'],
  ['Use a template', '/templates', 'Start with a ready-to-edit composition.'],
  ['Blank project', '/projects#new-project', 'Create a video from scratch.'],
  ['Analyze a video', '/video-wizard', 'Find highlights with AI.'],
  ['Analyze a transcript', '/content-intelligence', 'Find ideas in a transcript.'],
] as const;

export default workspacePage('/', async (user) => {
  if (isLocalMode()) redirect('/shorts');
  const projects = await new ProjectService(db).list(user.id);
  const availableActions = actions.filter(
    ([, href]) =>
      process.env.OPENAI_API_KEY || !['/video-wizard', '/content-intelligence'].includes(href)
  );
  return (
    <section className="studio-workspace space-y-8">
      <h1 className="text-3xl font-semibold">Home</h1>
      {projects.items.length > 0 && (
        <section aria-labelledby="continue-title">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <h2 id="continue-title" className="text-xl font-semibold">
              Continue editing
            </h2>
            <Link className="edit-button" href="/projects">
              View projects
            </Link>
          </div>
          <ul className="project-list">
            {projects.items.slice(0, 5).map((item) => (
              <ProjectRow key={item.id} item={item} />
            ))}
          </ul>
        </section>
      )}
      <WorkspaceDrafts ownerId={user.id} />
      <section aria-labelledby="create-title">
        <h2 id="create-title" className="mb-3 text-xl font-semibold">
          Create
        </h2>
        <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {availableActions.map(([title, href, description]) => (
            <li key={href}>
              <Link
                href={href}
                className="block h-full rounded-lg border border-border bg-card p-4 hover:border-primary"
              >
                <strong>{title}</strong>
                <p className="mt-1 text-sm text-muted-foreground">{description}</p>
              </Link>
            </li>
          ))}
        </ul>
      </section>
    </section>
  );
});
