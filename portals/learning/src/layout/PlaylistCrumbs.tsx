import { useSetBreadcrumbs, useTranslation } from '@duncit/shell';
import { useUploadDefaults } from './uploadDefaults';

/**
 * A playlist's address ends in a slug ("mcp-connectors"), which the breadcrumb
 * would spell out as "Mcp Connectors". Until the page has its playlist the trail
 * says "Playlist", and then the playlist's real name.
 */
export default function PlaylistCrumbs() {
  const { t } = useTranslation();
  // The playlist page tells the shell which playlist it shows.
  const { playlist } = useUploadDefaults();
  useSetBreadcrumbs([{ label: playlist ?? t('learning.nav.playlists') }]);
  return null;
}
