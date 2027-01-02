import { ButtonBase, Stack } from '@mui/material';
import { radii, spacing } from '@duncit/auth-tokens';
import { POD_HISTORY_TABS, type PodHistoryTab } from '@duncit/utils';
import { useTranslation } from '../../i18n/useTranslation';
import { AIRY } from '../../components/ui-standard/layout';

interface Props {
  tab: PodHistoryTab;
  counts: Record<PodHistoryTab, number>;
  onChange: (tab: PodHistoryTab) => void;
}

/** The chips over the list; each carries how many bookings it holds. They
 * filter the list in place, so they are toggle buttons and not page tabs. */
export default function PodHistoryTabs({ tab, counts, onChange }: Readonly<Props>) {
  const { t } = useTranslation();
  return (
    <Stack
      direction="row"
      role="group"
      aria-label={t('mweb.podHistory.tabsAria')}
      sx={{
        gap: `${spacing.sm}px`,
        overflowX: 'auto',
        flexShrink: 0,
        mr: -AIRY.gutter,
        pr: AIRY.gutter,
        scrollbarWidth: 'none',
      }}
    >
      {POD_HISTORY_TABS.map((value) => (
        <ButtonBase
          key={value}
          data-testid={`pod-history-tab-${value.toLowerCase()}`}
          aria-pressed={tab === value}
          onClick={() => onChange(value)}
          focusRipple
          sx={{
            flexShrink: 0,
            minHeight: 44,
            px: `${spacing.lg}px`,
            borderRadius: `${radii.pill}px`,
            fontFamily: 'inherit',
            fontSize: 14,
            fontWeight: 600,
            bgcolor: tab === value ? 'primary.main' : 'background.paper',
            color: tab === value ? 'primary.contrastText' : 'text.primary',
          }}
        >
          {t(`mweb.podHistory.tabs.${value}`, {
            vars: { count: counts[value] },
          })}
        </ButtonBase>
      ))}
    </Stack>
  );
}
