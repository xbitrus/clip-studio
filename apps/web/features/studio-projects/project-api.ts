import { authenticatedFetch } from '@/lib/authenticated-fetch';
import type { ProjectRecord } from '@workspace/video-project';

export class ProjectRequestError extends Error {
  constructor(
    message: string,
    readonly current: ProjectRecord | null = null
  ) {
    super(message);
  }
}

const savedProjects = new EventTarget();

export function notifyProjectSaved(ownerId: string) {
  savedProjects.dispatchEvent(new Event(ownerId));
}

export function onProjectSaved(ownerId: string, listener: () => void) {
  savedProjects.addEventListener(ownerId, listener);
  return () => savedProjects.removeEventListener(ownerId, listener);
}

export const projectsUrl = '/api/studio/projects';

export async function projectRequest<T>(url: string, options?: RequestInit): Promise<T> {
  let response: Response;
  try {
    response = await authenticatedFetch(url, { cache: 'no-store', ...options });
  } catch {
    throw new ProjectRequestError('Could not connect to the studio.');
  }
  const body:
    | { success: true; data: T }
    | { success: false; error: string; current?: ProjectRecord } = await response
    .json()
    .catch(() => ({ success: false, error: 'The studio returned an unexpected response.' }));
  if (!body.success)
    throw new ProjectRequestError(
      body.error,
      response.status === 409 ? (body.current ?? null) : null
    );
  if (!response.ok) throw new ProjectRequestError('Could not complete the request.');
  return body.data;
}
