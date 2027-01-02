import { Badge, Box, ButtonBase, Stack, Typography } from '@mui/material';
import ChevronRightIcon from '@mui/icons-material/ChevronRight';
import type { StudioOptionItem } from '@duncit/utils';
import { profileIcon } from '../../components/app-header/profile-drawer/profileIcons';
import { STUDIO_OPTION_ICON } from '../../components/app-header/profile-drawer/studioOptionIcons';
import SectionHeader from '../../components/SectionHeader';
import { AIRY } from '../../components/ui-standard';
import { SURFACE_SX } from '../../theme';
import { useStudioCopy } from '../useStudioCopy';
import IconDisc from '../IconDisc';

type Open = (item: StudioOptionItem) => void;

export interface AttentionItem {
  item: StudioOptionItem;
  count: number;
}

/** What is waiting on the partner right now: the options with a red count, each opening its page. Native twin: AttentionCard. */
export function AttentionCard({ waiting, onOpen }: Readonly<{ waiting: readonly AttentionItem[]; onOpen: Open }>) {
  const { t } = useStudioCopy();
  if (waiting.length === 0) return null;
  return (
    <Stack component="section" spacing={1.5} data-testid="studio-attention">
      <SectionHeader testId="studio-attention-header" title={t('studioApp.dashboard.attention')} />
      <Box sx={{ ...SURFACE_SX, borderRadius: AIRY.radius, overflow: 'hidden' }}>
        {waiting.map(({ item, count }) => (
          <ButtonBase
            key={item.key}
            data-testid={`attention-${item.key}`}
            aria-label={`${t(item.labelKey)}, ${count}`}
            onClick={() => onOpen(item)}
            sx={{ width: '100%', minHeight: 68, px: 2, py: 1.5, gap: 2, textAlign: 'left', '& + &': { borderTop: 1, borderColor: 'divider' } }}
          >
            <IconDisc>{profileIcon(STUDIO_OPTION_ICON[item.icon])}</IconDisc>
            <Typography sx={{ flex: 1, fontSize: 15, fontWeight: 600 }}>{t(item.labelKey)}</Typography>
            <Badge badgeContent={count} color="error" max={99} sx={{ mr: 1.5 }} />
            <ChevronRightIcon aria-hidden sx={{ color: 'text.secondary' }} />
          </ButtonBase>
        ))}
      </Box>
    </Stack>
  );
}

/** The partner's everyday options, three to a row; nothing when none is on. Native twin: QuickActions. */
export function QuickActions({ actions, onOpen }: Readonly<{ actions: readonly StudioOptionItem[]; onOpen: Open }>) {
  const { t } = useStudioCopy();
  if (actions.length === 0) return null;
  return (
    <Stack component="section" spacing={1.5} data-testid="studio-quick-actions">
      <SectionHeader testId="studio-quick-actions-header" title={t('studioApp.dashboard.quickActions')} />
      <Box sx={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: 1.5 }}>
        {actions.map((item) => (
          <ButtonBase
            key={item.key}
            data-testid={`quick-action-${item.key}`}
            onClick={() => onOpen(item)}
            sx={{ ...SURFACE_SX, minHeight: 96, px: 1, py: 2, gap: 1, flexDirection: 'column', justifyContent: 'flex-start', textAlign: 'center', borderRadius: 1.25 }}
          >
            <IconDisc>{profileIcon(STUDIO_OPTION_ICON[item.icon])}</IconDisc>
            <Typography component="span" sx={{ fontSize: 13, fontWeight: 600, lineHeight: '16px' }}>
              {t(item.labelKey)}
            </Typography>
          </ButtonBase>
        ))}
      </Box>
    </Stack>
  );
}
