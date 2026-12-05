import { workspacePage } from '@/server/auth/page-policy';
import { AssetBrowser } from '@/features/studio-libraries/components/library-browser';
export const metadata = { title: 'Recursos · Clip Studio' };
export default workspacePage('/assets', async (user) => {
  return <AssetBrowser key={user.id} />;
});
