import { Badge, Box, ButtonBase, IconButton, Typography } from '@mui/material';
import ChevronRightIcon from '@mui/icons-material/ChevronRight';
import InfoOutlinedIcon from '@mui/icons-material/InfoOutlined';
import OpenInNewIcon from '@mui/icons-material/OpenInNew';
import { layout } from '@duncit/auth-tokens';
import type { StudioOptionItem } from '@duncit/utils';
import { profileIcon } from '../../components/app-header/profile-drawer/profileIcons';
import { STUDIO_OPTION_ICON } from '../../components/app-header/profile-drawer/studioOptionIcons';
import { useTranslation } from '../../i18n/useTranslation';

interface Props {
  item: StudioOptionItem;
  /** The studio's name, shown after the title in search results ("Food Orders · Venue"). */
  studioTag?: string;
  /** Work waiting behind the option — the red count. */
  count?: number;
  onOpen: (item: StudioOptionItem) => void;
  onInfo: (item: StudioOptionItem) => void;
}

/**
 * One Studio row, the same on every studio and in search results: icon, title,
 * its one-line hint, a red count when work waits, then a chevron (or the
 * "opens in the Partner app" glyph). The ⓘ beside it is its own button, never
 * inside the row's link, and opens the option's longer explanation.
 */
export default function StudioOptionRow({ item, studioTag, count = 0, onOpen, onInfo }: Readonly<Props>) {
  const { t } = useTranslation();
  const label = t(item.labelKey);
  const outside = item.path === undefined;
  return (
    <Box sx={{ display: 'flex', alignItems: 'center', minHeight: layout.menuRowMinHeight }}>
      <ButtonBase
        data-testid={`studio-option-${item.key}`}
        onClick={() => onOpen(item)}
        sx={{ flex: 1, minWidth: 0, display: 'flex', alignItems: 'center', gap: 1.5, px: 2, py: 1.5, textAlign: 'left' }}
      >
        <Box
          aria-hidden
          sx={{ width: 36, height: 36, flexShrink: 0, borderRadius: '50%', display: 'grid', placeItems: 'center', bgcolor: 'action.hover', '& svg': { fontSize: 20 } }}
        >
          {profileIcon(STUDIO_OPTION_ICON[item.icon])}
        </Box>
        <Box sx={{ flex: 1, minWidth: 0 }}>
          <Typography noWrap sx={{ fontSize: 15, fontWeight: 500 }}>
            {studioTag ? t('studioMenu.search.inStudio', { vars: { label, studio: studioTag } }) : label}
          </Typography>
          <Typography noWrap sx={{ fontSize: 13, color: 'text.secondary' }}>
            {t(item.hintKey)}
          </Typography>
        </Box>
        {count > 0 ? (
          <Badge badgeContent={count} color="error" max={99} data-testid={`studio-option-${item.key}-count`} sx={{ mr: 1.5 }} />
        ) : null}
        {outside ? (
          <OpenInNewIcon
            data-testid={`studio-option-${item.key}-external`}
            titleAccess={t('mweb.studioOptions.opensInPartnerApp')}
            sx={{ fontSize: 20, color: 'text.secondary' }}
          />
        ) : (
          <ChevronRightIcon aria-hidden sx={{ fontSize: 20, color: 'text.secondary' }} />
        )}
      </ButtonBase>
      <IconButton
        aria-label={t('studioMenu.infoButton', { vars: { label } })}
        data-testid={`studio-option-${item.key}-info`}
        onClick={() => onInfo(item)}
        sx={{ width: 48, height: 48, mr: 0.5, color: 'text.secondary' }}
      >
        <InfoOutlinedIcon fontSize="small" />
      </IconButton>
    </Box>
  );
}
