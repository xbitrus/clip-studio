import type { Metadata } from 'next';
import Link from 'next/link';
import type { ReactNode } from 'react';
import {
  ArrowRight,
  BookOpen,
  CircleHelp,
  Clapperboard,
  Download,
  Github,
  Plug,
  Rocket,
  Terminal,
  Video,
} from 'lucide-react';

import { CopyCommand } from './copy-command';
import styles from './documentation.module.css';

export const metadata: Metadata = {
  title: 'Documentation · Video Wizard',
  description:
    'Learn to use Studio, automate clips with the CLI, and connect Codex or Claude Code through MCP.',
};

const source = 'https://github.com/elfrontend-org/video-wizard';
const guide = source + '/blob/main/docs/';

const sections = {
  'primeros-pasos': { id: 'primeros-pasos', title: 'Getting started', icon: Rocket },
  studio: { id: 'studio', title: 'Using Studio', icon: Clapperboard },
  cli: { id: 'cli', title: 'CLI and folder watching', icon: Terminal },
  mcp: { id: 'mcp', title: 'MCP and agents', icon: Plug },
  skills: { id: 'skills', title: 'Video Wizard skills', icon: BookOpen },
  instalacion: { id: 'instalacion', title: 'Local installation', icon: Download },
  diagnostico: { id: 'diagnostico', title: 'Troubleshooting', icon: CircleHelp },
} as const;

const entryPoints = [
  {
    id: 'studio',
    title: 'Studio',
    icon: Clapperboard,
    text: 'Edit scenes, captions, and clips in your browser.',
  },
  {
    id: 'cli',
    title: 'Command line',
    icon: Terminal,
    text: 'Export a video or automate a folder.',
  },
  {
    id: 'mcp',
    title: 'Codex and Claude Code',
    icon: Plug,
    text: 'Work with an agent on a Studio project.',
  },
] as const;

const tools = [
  {
    href: '/shorts',
    title: 'Shorts',
    text: 'Upload a video or paste a YouTube URL. Select source ranges and create an editable project for each clip. You can transcribe before clipping.',
  },
  {
    href: '/subtitle-generator',
    title: 'Subtitle generator',
    text: 'Transcribe a file or YouTube video, correct text and timing, and choose a template. Download SRT, VTT, or a captioned video.',
  },
  {
    href: '/video-wizard',
    title: 'Video analysis',
    text: 'Find highlights in a transcribed video and prepare clips. Analysis uses an OpenAI key configured on the server.',
  },
  {
    href: '/content-intelligence',
    title: 'Content intelligence',
    text: 'Paste a transcript to find ideas, hooks, and promising clips. This tool also requires an OpenAI key.',
  },
  {
    href: '/library',
    title: 'Library',
    text: 'Explore assets, templates, components, styles, and brands. Projects retain selected versions so you can reuse them.',
  },
  {
    href: '/jobs',
    title: 'Activity',
    text: 'Check transcription and export status, review errors, and retrieve available results.',
  },
] as const;

const mcpTools = [
  [
    'studio_get_request_context',
    'Reads the brief, editor selection, engine, and associated revision.',
  ],
  ['studio_read_project', 'Reads the project context, scenes, and layers.'],
  [
    'studio_read_source_ranges',
    'Reads the source, measured duration, and available captions for a Shorts request.',
  ],
  [
    'studio_stage_storyboard',
    'Proposes scenes, narration, and changes through project commands.',
  ],
  [
    'studio_stage_component',
    'Proposes an engine-compatible component and its placement in the composition.',
  ],
] as const;

const productSkills = [
  ['studio', 'Create a short, adjust captions, and export from Designer.'],
  ['cli', 'Export by path or URL, watch a folder, and resume jobs.'],
  ['mcp', 'Read a linked request’s context or prepare a proposal.'],
] as const;

function CodeExample({ label, lines }: { label: string; lines: string[] }) {
  const command = lines.join('\n');
  return (
    <figure className={styles.codeExample}>
      <figcaption>
        <span>{label}</span>
        <CopyCommand command={command} label={label} />
      </figcaption>
      <pre role="region" aria-label={label} tabIndex={0}>
        <code>{command}</code>
      </pre>
    </figure>
  );
}

function GuideSection({
  section: { id, title, icon: Icon },
  children,
}: {
  section: (typeof sections)[keyof typeof sections];
  children: ReactNode;
}) {
  return (
    <section id={id} aria-labelledby={id + '-title'} className={styles.section}>
      <h2 id={id + '-title'}>
        <Icon aria-hidden="true" size={23} />
        {title}
      </h2>
      {children}
    </section>
  );
}

export default function DocumentationPage() {
  return (
    <div className={styles.page} id="inicio">
      <a className={styles.skip} href="#contenido">
        Skip to content
      </a>
      <header className={styles.header}>
        <div className={styles.headerInner}>
          <Link className={styles.brand} href="/">
            <Video aria-hidden="true" size={21} />
            Video Wizard
          </Link>
          <nav className={styles.headerLinks} aria-label="Main links">
            <a href={source} className={styles.repository}>
              <Github aria-hidden="true" size={17} />
              GitHub
            </a>
            <Link className={styles.openStudio} href="/">
              Open Studio <ArrowRight aria-hidden="true" size={16} />
            </Link>
          </nav>
        </div>
      </header>

      <div className={styles.layout}>
        <nav className={styles.index} aria-label="Documentation contents">
          <p>
            <BookOpen aria-hidden="true" size={16} /> In this guide
          </p>
          <ul>
            {Object.values(sections).map(({ id, title }) => (
              <li key={id}>
                <a href={'#' + id}>{title}</a>
              </li>
            ))}
          </ul>
        </nav>

        <main id="contenido" className={styles.main} tabIndex={-1}>
          <div className={styles.intro}>
            <h1>Documentation</h1>
            <p>
              From your first project to the final MP4. Learn to edit in Studio, automate clips
              from the terminal, and connect an agent to your project.
            </p>
            <ul className={styles.entryPoints}>
              {entryPoints.map(({ id, title, icon: Icon, text }) => (
                <li key={id}>
                  <a href={'#' + id}>
                    <Icon className={styles.entryIcon} aria-hidden="true" size={21} />
                    <strong>{title}</strong>
                    <span>{text}</span>
                  </a>
                </li>
              ))}
            </ul>
          </div>

          <GuideSection section={sections['primeros-pasos']}>
            <p>
              If you already have a Video Wizard instance, you can create and export your first clip
              in the browser. To run the services on your computer, see{' '}
              <a href="#instalacion">Local installation</a>.
            </p>
            <ol className={styles.steps}>
              <li>
                <strong>Enter your workspace.</strong>{' '}
                <Link href="/signin">Sign in</Link> or{' '}
                <Link href="/signup">create an account</Link>. Your projects, files, and jobs
                are associated with that account.
              </li>
              <li>
                <strong>Prepare a clip.</strong> Open <Link href="/shorts">Shorts</Link>,
                select a video, and mark a range. Choose a format and create the project. You can also
                start from <Link href="/templates">Templates</Link> or{' '}
                <Link href="/projects#new-project">New project</Link>.
              </li>
              <li>
                <strong>Edit and export.</strong> Open the project in Designer. Review the preview
                and adjust the layers. Select <strong>Save and export</strong> if you made
                changes, or <strong>Export saved revision</strong> if it is already saved. Download
                the MP4 when the job finishes.
              </li>
            </ol>
          </GuideSection>

          <GuideSection section={sections['studio']}>
            <h3>Projects and Designer</h3>
            <p>
              Choose Remotion or HyperFrames when creating a project. In Designer you can edit
              scenes, script, video and audio layers, components, and captions. Select a layer
              to change its properties, review the preview, and save the revision.
            </p>
            <p>
              <strong>Export saved revision</strong> queues that version for the worker, even
              if you continue editing. Retrieve the MP4 from the exports panel or
              check the job in <Link href="/jobs">Activity</Link>.
            </p>
            <h3>Workspace tools</h3>
            <dl className={styles.referenceList}>
              {tools.map(({ href, title, text }) => (
                <div key={href}>
                  <dt>
                    <Link href={href}>{title}</Link>
                  </dt>
                  <dd>{text}</dd>
                </div>
              ))}
            </dl>
          </GuideSection>

          <GuideSection section={sections['cli']}>
            <p>
              Run the CLI from the repository root after installing dependencies.
              Studio, PostgreSQL, the worker, and the renderer must be running. For transcription,
              also start the processing engine with local Whisper.
            </p>
            <h3>Authorize your terminal</h3>
            <p>
              Open the printed link in a browser signed in to your account, check the code, and
              select <strong>Authorize CLI</strong>. CLI sessions are saved per origin. For an
              instance on another host, set <code>origin</code> in <code>defaults.json</code> and
              pass <code>--config ./defaults.json</code> when signing in and exporting.
            </p>
            <CodeExample label="CLI sign-in" lines={['pnpm clip login']} />
            <h3>Import by URL or local path</h3>
            <p>
              Studio supports YouTube URLs and direct HTTPS links from origins listed in{' '}
              <code>STUDIO_CLI_VIDEO_ORIGINS</code>. For local paths, configure{' '}
              <code>STUDIO_CLI_IMPORT_DIR</code> on the server, create a subdirectory using the
              account ID printed during login, and place the video there. Mount that folder
              at the same canonical path if Studio uses containers.
            </p>
            <CodeExample
              label="URL clipping and local folder watching examples"
              lines={[
                'pnpm clip clip --input "/media/incoming/$ACCOUNT_ID/source.mp4" --output ./clips',
                "pnpm clip clip --input 'https://media.example.com/video.mp4' --output ./clips",
                'pnpm clip watch --input "/media/incoming/$ACCOUNT_ID" --output ./clips',
              ]}
            />
            <p>
              <code>watch</code> waits until each file is stable. Use a temporary extension
              while copying if the transfer may pause. To control clipping, pass{' '}
              <code>--ranges ./ranges.json</code> with an array of ranges.
            </p>
            <CodeExample
              label="Ranges in milliseconds"
              lines={['[{ "startMs": 12000, "endMs": 42000 }]']}
            />
            <p>
              Ranges can come from an agent that has inspected the source with MCP. If you omit
              ranges, the CLI generates consecutive clips from the beginning using <code>clipMs</code>{' '}
              and <code>maxClips</code>. Repeat the command with the same input, output, and
              configuration to resume the job.
            </p>
            <a href={guide + 'clip-cli.md'}>Full CLI reference</a>
          </GuideSection>

          <GuideSection section={sections['mcp']}>
            <p>
              The local MCP lets Codex or Claude Code read the brief and propose changes for
              an active request. Studio retains the associated revision, engine, and project.
              You preview and apply proposals in Designer.
            </p>
            <ol className={styles.steps}>
              <li>
                <strong>Register a conversation.</strong> With Codex, use{' '}
                <code>pnpm companion bind codex --session-file RUTA</code> and a private JSON file containing{' '}
                <code>codexThreadId</code> and <code>workspace</code>. When the authenticated Claude CLI
                permits local execution, <code>pnpm companion bind claude</code> creates a
                managed session.
              </li>
              <li>
                <strong>Link it to the project.</strong> In Designer, open{' '}
                <strong>Link a conversation</strong>, download the permission, and pair the
                binding with the editor’s local origin. Create a Storyboard or
                Component request in <strong>Conversation assistant</strong> and dispatch it with the
                companion.
              </li>
              <li>
                <strong>Connect MCP.</strong> Set <code>VIDEO_WIZARD_CHECKOUT</code> to the
                absolute repository path and <code>R</code> to the dispatched request UUID.
                Use the same checkout and private companion directory.
              </li>
            </ol>
            <p>
              Set <code>B</code> to the binding ID, <code>P</code> to the project ID,
              <code>O</code> to the editor’s canonical origin, and the downloaded permission path in{' '}
              <code>PERMISO</code>.
            </p>
            <CodeExample
              label="Pair and dispatch the request"
              lines={[
                'chmod 600 "$PERMISO"',
                'pnpm companion pair --binding-id "$B" --origin "$O" --file "$PERMISO"',
                'pnpm companion dispatch --binding-id "$B" --project-id "$P"',
              ]}
            />
            <CodeExample
              label="Configure MCP in Codex"
              lines={[
                'codex mcp add video-wizard -- pnpm --dir "$VIDEO_WIZARD_CHECKOUT" ' + '\\',
                '  --filter @workspace/companion exec node --import tsx src/mcp.ts --request-id "$R"',
              ]}
            />
            <CodeExample
              label="Configure MCP in Claude Code"
              lines={[
                'claude mcp add --transport stdio video-wizard -- pnpm --dir "$VIDEO_WIZARD_CHECKOUT" ' +
                  '\\',
                '  --filter @workspace/companion exec node --import tsx src/mcp.ts --request-id "$R"',
              ]}
            />
            <h3>Available tools</h3>
            <dl className={styles.referenceList}>
              {mcpTools.map(([name, text]) => (
                <div key={name}>
                  <dt>
                    <code>{name}</code>
                  </dt>
                  <dd>{text}</dd>
                </div>
              ))}
            </dl>
            <p>
              Open <strong>Review proposals</strong> to preview and apply the result.
              You can save an approved component to the Library. When changing requests,
              update the UUID and reconnect the MCP client.
            </p>
            <a href={guide + 'companion.md'}>Companion pairing commands and guide</a>
          </GuideSection>

          <GuideSection section={sections.skills}>
            <p>
              Skills are repository instructions for Video Wizard workflows. Open
              Codex or Claude Code from the checkout root. Codex discovers them in{' '}
              <code>.agents/skills</code> and Claude Code in <code>.claude/skills</code>. Both
              point to shared definitions in <code>skills/</code>.
            </p>
            <dl className={styles.referenceList}>
              {productSkills.map(([name, purpose]) => (
                <div key={name}>
                  <dt>
                    <code>video-wizard-{name}</code>
                  </dt>
                  <dd>
                    {purpose} In Codex use <code>$video-wizard-{name}</code>. In Claude Code use{' '}
                    <code>/video-wizard-{name}</code>.
                  </dd>
                </div>
              ))}
            </dl>
            <h3>Combine Studio, MCP, and CLI</h3>
            <ol className={styles.steps}>
              <li>
                Open the source in Shorts and dispatch a request linked to your conversation.
              </li>
              <li>
                Use the MCP skill to have the agent read the source and prepare <code>ranges.json</code>{' '}
                with clip ranges in milliseconds.
              </li>
              <li>
                Use the CLI skill to export the same video with{' '}
                <code>--ranges ./ranges.json</code>. You can open the resulting projects in
                Studio to edit them.
              </li>
            </ol>
            <p>
              Each workflow has its own access. Studio uses your browser session, the CLI is
              authorized with <code>pnpm clip login</code>, and MCP requires an active companion
              request.
            </p>
            <h3>Add a skill to the repository</h3>
            <p>
              Create <code>skills/nombre-de-la-skill/SKILL.md</code> with the YAML fields{' '}
              <code>name</code> and <code>description</code>. Describe when to use it and what to check
              before the workflow is complete. From the root, create the Codex link. Claude
              Code uses the existing link in <code>.claude/skills</code>.
            </p>
            <CodeExample
              label="Register a repository skill in Codex"
              lines={['ln -s ../../skills/nombre-de-la-skill .agents/skills/nombre-de-la-skill']}
            />
          </GuideSection>

          <GuideSection section={sections['instalacion']}>
            <p>
              For a new installation, use Docker Compose v2 and run commands from the repository
              root. Prepare <code>.env.docker</code> from{' '}
              <code>.env.docker.example</code>. Configure PostgreSQL, the editor and preview origins,
              and two independent secrets for Better Auth and the renderer.
            </p>
            <CodeExample
              label="Build, migrate, and start Studio"
              lines={[
                'docker compose --env-file .env.docker build',
                'docker compose --env-file .env.docker up -d --wait postgres',
                'docker compose --env-file .env.docker run --rm migrate',
                'sh scripts/compose-seed.sh',
                'docker compose --env-file .env.docker up -d',
              ]}
            />
            <p>
              Open <code>http://app.video-wizard.localhost:3000</code>. If the seed generated a
              password for <code>demo@video-wizard.local</code>, find it in the private file{' '}
              <code>.studio/bootstrap-user.json</code>. To use the CLI or MCP from the host,
              install Node and pnpm, then run <code>pnpm install --frozen-lockfile</code>.
            </p>
            <p>
              Local Whisper requires the base model on the processing service. Use the OpenAI key
              for tools that call the provider. For existing installations, follow the migration
              and backup guide before upgrading.
            </p>
            <ul className={styles.inlineLinks}>
              <li>
                <a href={guide + 'DOCKER_SETUP.md'}>Docker installation</a>
              </li>
              <li>
                <a href={guide + 'authentication.md'}>Configuration, migrations, and services</a>
              </li>
            </ul>
          </GuideSection>

          <GuideSection section={sections['diagnostico']}>
            <div className={styles.questions}>
              <details>
                <summary>The CLI returns HTTP 401</summary>
                <p>
                  Run <code>pnpm clip login</code> for the same origin and restart{' '}
                  <code>watch</code>. Use the same directories and configuration to recover
                  the state of previous jobs.
                </p>
              </details>
              <details>
                <summary>Studio cannot find my local video</summary>
                <p>
                  Check that the path is within your account subdirectory in{' '}
                  <code>STUDIO_CLI_IMPORT_DIR</code> and that the web service can read it. If using
                  Docker, check the mount and path inside the container.
                </p>
              </details>
              <details>
                <summary>An export is still pending</summary>
                <p>
                  Check <Link href="/jobs">Activity</Link> for the status or error. If it remains
                  queued, check the worker and renderer. With the CLI, repeat the same command to
                  check or recover the saved job.
                </p>
              </details>
              <details>
                <summary>The agent cannot read the context</summary>
                <p>
                  Check that the request is active, its UUID matches the dispatched request,
                  and MCP uses the companion’s private directory. If the request has finished or
                  expired, dispatch another and update the configuration.
                </p>
              </details>
            </div>
            <p>
              If the problem continues,{' '}
              <a href={source + '/issues'}>view or open an issue</a> with the action,
              error, and steps to reproduce it. Do not include credentials or private files.
            </p>
          </GuideSection>
        </main>
      </div>

      <footer className={styles.footer}>
        <span>Video Wizard</span>
        <a href="#inicio">Back to top</a>
      </footer>
    </div>
  );
}
