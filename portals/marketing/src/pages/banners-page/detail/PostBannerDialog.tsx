import ComposerDialog from '../../social-accounts-page/publish/ComposerDialog';
import { useSocialSetup } from '../../social-accounts-page/useSocialSetup';

interface Props {
  imageUrl: string;
  onClose: () => void;
}

/**
 * The calendar's own composer, opened with the banner as its picture — the
 * same networks, rules and approvals as any other post (a Marketing Editor's
 * post waits for a manager). Mounted only while open, so the connected
 * accounts are read when a banner is about to be posted.
 */
export default function PostBannerDialog({ imageUrl, onClose }: Readonly<Props>) {
  const { accounts } = useSocialSetup();
  return <ComposerDialog request={{ media_url: imageUrl }} accounts={accounts} onClose={onClose} />;
}
