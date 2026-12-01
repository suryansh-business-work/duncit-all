import { useSearchParams } from 'react-router';
import { COMMENTS_PATH, DM_PATH } from '../lib/routes';
import Redirect from './Redirect';

/** The Inbox became Direct Messages: its DM tab is now the networks' chats, everything else the Comments page. */
export default function InboxRedirect() {
  const [params] = useSearchParams();
  return <Redirect to={params.get('channel') === 'dms' ? DM_PATH : COMMENTS_PATH} />;
}
