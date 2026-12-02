import { useNavigate } from 'react-router';
import { Tooltip } from '@mui/material';
import SearchIcon from '@mui/icons-material/Search';
import { DuncitIconButton } from '@duncit/buttons';
import { HEADER_ROUND_BUTTON_SX } from './headerButtonSx';
import { useTranslation } from '../../i18n/useTranslation';

interface Props {
  locationId: string;
  zoneName: string;
  /** In a Host, Venue, Club or brand studio: that studio's Options path. The
   * button then searches the Studio — every studio's options, the twin of the
   * Partner console's top-bar search — instead of pods and clubs. */
  studioPath?: string | null;
}

/** Global header search, available from every page: the full Search
 * experience (clubs, pods, categories, suggestions, sort & filter) in the
 * user studio, and the Studio search — opened focused — in a partner studio. */
export default function HeaderSearchButton({ studioPath }: Readonly<Props>) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const label = studioPath ? t('studioMenu.search.label') : t('mweb.common.search');
  return (
    <Tooltip title={label}>
      <DuncitIconButton
        data-testid={studioPath ? 'header-studio-search-button' : 'header-search-button'}
        aria-label={label}
        onClick={() => navigate(studioPath ? `${studioPath}?search=1` : '/search')}
        sx={HEADER_ROUND_BUTTON_SX}
      >
        <SearchIcon sx={{ fontSize: 22 }} />
      </DuncitIconButton>
    </Tooltip>
  );
}
