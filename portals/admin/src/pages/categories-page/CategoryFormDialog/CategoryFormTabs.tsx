import type { ReactElement } from 'react';
import { Chip, Stack, useMediaQuery } from '@mui/material';
import type { Theme } from '@mui/material/styles';
import TuneIcon from '@mui/icons-material/Tune';
import PaletteIcon from '@mui/icons-material/Palette';
import PhotoLibraryIcon from '@mui/icons-material/PhotoLibrary';
import GroupsIcon from '@mui/icons-material/Groups';
import ErrorOutlineIcon from '@mui/icons-material/ErrorOutlineOutlined';
import { DuncitTabs, type DuncitTabItem, type DuncitTabsState } from '@duncit/tabs';
import { useTranslation } from '@duncit/shell';
import { errorTint } from './FormSection';
import type { TabId } from './formLayout';

export const CATEGORY_TABS_ID = 'category-form';

const TAB_META: Record<TabId, { labelKey: string; icon: ReactElement }> = {
  general: { labelKey: 'admin.categories.form.tabGeneral', icon: <TuneIcon fontSize="small" /> },
  appearance: { labelKey: 'admin.categories.form.tabAppearance', icon: <PaletteIcon fontSize="small" /> },
  media: { labelKey: 'admin.categories.form.tabMedia', icon: <PhotoLibraryIcon fontSize="small" /> },
  hosting: { labelKey: 'admin.categories.form.tabHosting', icon: <GroupsIcon fontSize="small" /> },
};

const ERROR_TAB_SX = {
  color: 'error.main',
  bgcolor: errorTint,
  '&.Mui-selected': { color: 'error.main' },
} as const;

interface Props {
  tabs: readonly TabId[];
  state: Pick<DuncitTabsState<TabId>, 'value' | 'onChange'>;
  /** Invalid fields per tab; a tab with any is drawn in the error colour. */
  errorsByTab: Partial<Record<TabId, number>>;
}

/** The dialog's tab strip: scrolls on a phone, shares the width on a wider screen. */
export default function CategoryFormTabs({ tabs, state, errorsByTab }: Readonly<Props>) {
  const { t } = useTranslation();
  const narrow = useMediaQuery((theme: Theme) => theme.breakpoints.down('sm'));
  const items: DuncitTabItem<TabId>[] = tabs.map((tab) => {
    const label = t(TAB_META[tab].labelKey);
    const count = errorsByTab[tab] ?? 0;
    return {
      value: tab,
      testId: `category-tab-${tab}`,
      searchText: label,
      iconPosition: 'start',
      icon: count > 0 ? <ErrorOutlineIcon fontSize="small" /> : TAB_META[tab].icon,
      sx: count > 0 ? ERROR_TAB_SX : undefined,
      label:
        count > 0 ? (
          <Stack
            direction="row"
            spacing={0.75}
            sx={{ alignItems: 'center' }}
            aria-label={t('admin.categories.form.tabWithIssues', { vars: { label, count } })}
          >
            <span>{label}</span>
            <Chip size="small" color="error" label={count} sx={{ height: 20 }} />
          </Stack>
        ) : (
          label
        ),
    };
  });
  const activeHasError = (errorsByTab[state.value] ?? 0) > 0;
  return (
    <DuncitTabs
      items={items}
      value={state.value}
      onChange={state.onChange}
      idPrefix={CATEGORY_TABS_ID}
      searchable={false}
      variant={narrow ? 'scrollable' : 'fullWidth'}
      allowScrollButtonsMobile
      slotProps={{ indicator: { sx: { bgcolor: activeHasError ? 'error.main' : undefined } } }}
      sx={{ minHeight: 48, '& .MuiTab-root': { minHeight: 48, textTransform: 'none', fontWeight: 600 } }}
    />
  );
}
