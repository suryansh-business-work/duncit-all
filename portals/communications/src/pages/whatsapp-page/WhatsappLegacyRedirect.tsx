import { Navigate, useLocation } from 'react-router';
import { TAB_PARAM } from '@duncit/tabs';
import { pathForTab } from './tabs';

/**
 * `/whatsapp` was one page with every tab. Old links and bookmarks land on the
 * page that owns their tab now, with the whole query string kept (the tab, and
 * e.g. the Logs campaign filter), and without leaving `/whatsapp` in history.
 */
export default function WhatsappLegacyRedirect() {
  const { search, hash } = useLocation();
  const tab = new URLSearchParams(search).get(TAB_PARAM);
  return <Navigate to={{ pathname: pathForTab(tab), search, hash }} replace />;
}
