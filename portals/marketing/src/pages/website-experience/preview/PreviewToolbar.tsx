import { MenuItem, Stack, TextField, ToggleButton, ToggleButtonGroup, Tooltip } from '@mui/material';
import DesktopWindowsOutlinedIcon from '@mui/icons-material/DesktopWindowsOutlined';
import FullscreenExitIcon from '@mui/icons-material/FullscreenExit';
import FullscreenIcon from '@mui/icons-material/Fullscreen';
import OpenInNewIcon from '@mui/icons-material/OpenInNew';
import PhoneIphoneOutlinedIcon from '@mui/icons-material/PhoneIphoneOutlined';
import RefreshIcon from '@mui/icons-material/Refresh';
import TabletMacOutlinedIcon from '@mui/icons-material/TabletMacOutlined';
import TuneIcon from '@mui/icons-material/Tune';
import { DuncitIconButton } from '@duncit/buttons';
import { useTranslation } from '@duncit/app-settings';
import type { ReactElement } from 'react';
import { SITE_LABEL } from '../copy/words';
import type { SiteDef } from '../types';
import type { PreviewTheme } from './bridge';
import { SCREEN_LIMITS, SIZES, type PreviewSize } from './sizes';
import type { PreviewControls, PreviewView } from './usePreviewControls';

interface Props {
  controls: PreviewControls;
  sites: readonly SiteDef[];
  /** The preview link, once there is one. */
  url?: string;
  onReload: () => void;
}

const SIZE_ICON: Readonly<Record<PreviewSize, ReactElement>> = {
  DESKTOP: <DesktopWindowsOutlinedIcon fontSize="small" />,
  TABLET: <TabletMacOutlinedIcon fontSize="small" />,
  MOBILE: <PhoneIphoneOutlinedIcon fontSize="small" />,
  CUSTOM: <TuneIcon fontSize="small" />,
};

const SIZE_LABEL: Readonly<Record<PreviewSize, string>> = {
  DESKTOP: 'marketing.websiteExperience.device.desktop',
  TABLET: 'marketing.websiteExperience.device.tablet',
  MOBILE: 'marketing.websiteExperience.device.mobile',
  CUSTOM: 'marketing.websiteExperience.preview.customSize',
};

const VIEWS: readonly PreviewView[] = ['ENABLED', 'ORIGINAL', 'COMPARE'];

const VIEW_LABEL: Readonly<Record<PreviewView, string>> = {
  ENABLED: 'marketing.websiteExperience.preview.enabled',
  ORIGINAL: 'marketing.websiteExperience.preview.original',
  COMPARE: 'marketing.websiteExperience.preview.compare',
};

const THEMES: readonly PreviewTheme[] = ['light', 'dark'];

const THEME_LABEL: Readonly<Record<PreviewTheme, string>> = {
  light: 'marketing.websiteExperience.option.themeLight',
  dark: 'marketing.websiteExperience.option.themeDark',
};

/** The width and the height of a custom screen. */
function CustomSize({ controls }: Readonly<{ controls: PreviewControls }>) {
  const { t } = useTranslation();
  const { custom, setCustom } = controls;
  const htmlInput = { min: SCREEN_LIMITS.min, max: SCREEN_LIMITS.max };
  return (
    <>
      <TextField size="small" type="number" label={t('marketing.websiteExperience.preview.width')} value={custom.width} onChange={(event) => setCustom({ ...custom, width: Number(event.target.value) })} slotProps={{ htmlInput }} sx={{ width: 110 }} />
      <TextField size="small" type="number" label={t('marketing.websiteExperience.preview.height')} value={custom.height} onChange={(event) => setCustom({ ...custom, height: Number(event.target.value) })} slotProps={{ htmlInput }} sx={{ width: 110 }} />
    </>
  );
}

/** Which website and page, on what screen, in which theme, with or without the changes. */
export default function PreviewToolbar({ controls, sites, url, onReload }: Readonly<Props>) {
  const { t } = useTranslation();
  const { site, page, pages, size, view, theme, full } = controls;
  const fullLabel = t(full ? 'marketing.websiteExperience.preview.exitFull' : 'marketing.websiteExperience.preview.full');
  return (
    <Stack direction="row" spacing={1} useFlexGap sx={{ flexWrap: 'wrap', alignItems: 'center' }} role="toolbar" aria-label={t('marketing.websiteExperience.preview.controls')}>
      <TextField select size="small" label={t('marketing.websiteExperience.website')} value={site?.site ?? ''} onChange={(event) => controls.setSite(event.target.value as SiteDef['site'])} sx={{ minWidth: 170 }}>
        {sites.map((one) => (
          <MenuItem key={one.site} value={one.site}>
            {t(SITE_LABEL[one.site])}
          </MenuItem>
        ))}
      </TextField>
      <TextField select size="small" label={t('marketing.websiteExperience.page')} value={page.path} onChange={(event) => controls.setPath(event.target.value)} sx={{ minWidth: 150 }}>
        {(pages.length > 0 ? pages : [page]).map(({ path, label }) => (
          <MenuItem key={path} value={path}>
            {label}
          </MenuItem>
        ))}
      </TextField>
      <ToggleButtonGroup exclusive size="small" value={size} onChange={(_event, next: PreviewSize | null) => controls.setSize(next ?? size)} aria-label={t('marketing.websiteExperience.preview.screen')}>
        {SIZES.map((one) => (
          <ToggleButton key={one} value={one} aria-label={t(SIZE_LABEL[one])}>
            {SIZE_ICON[one]}
          </ToggleButton>
        ))}
      </ToggleButtonGroup>
      {size === 'CUSTOM' && <CustomSize controls={controls} />}
      <ToggleButtonGroup exclusive size="small" value={view} onChange={(_event, next: PreviewView | null) => controls.setView(next ?? view)} aria-label={t('marketing.websiteExperience.preview.view')}>
        {VIEWS.map((one) => (
          <ToggleButton key={one} value={one}>
            {t(VIEW_LABEL[one])}
          </ToggleButton>
        ))}
      </ToggleButtonGroup>
      <ToggleButtonGroup exclusive size="small" value={theme} onChange={(_event, next: PreviewTheme | null) => controls.setTheme(next ?? theme)} aria-label={t('marketing.websiteExperience.preview.theme')}>
        {THEMES.map((one) => (
          <ToggleButton key={one} value={one}>
            {t(THEME_LABEL[one])}
          </ToggleButton>
        ))}
      </ToggleButtonGroup>
      <Tooltip title={t('marketing.websiteExperience.preview.reload')}>
        <DuncitIconButton aria-label={t('marketing.websiteExperience.preview.reload')} onClick={onReload}>
          <RefreshIcon fontSize="small" />
        </DuncitIconButton>
      </Tooltip>
      {url && (
        <Tooltip title={t('marketing.websiteExperience.preview.newTab')}>
          <DuncitIconButton component="a" href={url} target="_blank" rel="noopener noreferrer" aria-label={t('marketing.websiteExperience.preview.newTab')}>
            <OpenInNewIcon fontSize="small" />
          </DuncitIconButton>
        </Tooltip>
      )}
      <Tooltip title={fullLabel}>
        <DuncitIconButton aria-label={fullLabel} onClick={() => controls.setFull(!full)}>
          {full ? <FullscreenExitIcon fontSize="small" /> : <FullscreenIcon fontSize="small" />}
        </DuncitIconButton>
      </Tooltip>
    </Stack>
  );
}
