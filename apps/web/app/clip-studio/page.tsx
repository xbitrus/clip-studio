import { workspacePage } from '@/server/auth/page-policy';
import { VideoContainer } from '@/features/video/containers/video-container';

/**
 * Clip Studio Page
 *
 * Server component that renders the video processing feature
 */
export default workspacePage('/clip-studio', async (user, { searchParams }) => {
  const { review } = await searchParams;
  return <VideoContainer ownerId={user.id} reviewOnly={review === 'shorts'} />;
});
