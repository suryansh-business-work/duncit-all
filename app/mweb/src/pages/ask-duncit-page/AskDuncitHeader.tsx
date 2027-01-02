import { Box, Stack, Typography } from '@mui/material';
import HistoryIcon from '@mui/icons-material/History';
import AddCommentOutlinedIcon from '@mui/icons-material/AddCommentOutlined';
import SupportAgentIcon from '@mui/icons-material/SupportAgent';
import { DuncitRoundButton } from '@duncit/buttons';
import { roleLabelKey } from '@duncit/utils';
import { useTranslation } from '../../i18n/useTranslation';
import { useGoBack } from '../../hooks/useGoBack';
import AskBackButton from './AskBackButton';
import { ASK_ROUND_SX } from './askSurface';
import { AIRY } from '../../components/ui-standard/layout';

interface Props {
  roleKey: string | null;
  showHistory: boolean;
  canHandOver: boolean;
  onHistory: () => void;
  onNew: () => void;
  onHandOver: () => void;
}

/**
 * The title bar: back, the assistant's name with its Beta tag, and under it the
 * role it is acting for — what it may see and do follows from that role. Both
 * are labels, not controls, so they are drawn as text. Native twin: AskHeader.
 */
export default function AskDuncitHeader({ roleKey, showHistory, canHandOver, onHistory, onNew, onHandOver }: Readonly<Props>) {
  const { t } = useTranslation();
  const goBack = useGoBack();
  return (
    <Stack direction="row" sx={{ alignItems: 'center', gap: 0.75, px: AIRY.gutter, py: 1 }}>
      <AskBackButton onClick={goBack} />
      <Stack sx={{ flex: 1, minWidth: 0, pl: 0.25 }}>
        <Stack direction="row" sx={{ alignItems: 'center', gap: 0.75, minWidth: 0 }}>
          <Typography variant="subtitle1" component="h1" noWrap sx={{ fontWeight: 700, lineHeight: 1.25 }}>
            {t('askDuncit.title')}
          </Typography>
          <Box
            component="span"
            data-testid="ask-duncit-beta"
            title={t('askDuncit.betaHint')}
            sx={{ flexShrink: 0, px: 1, borderRadius: '99px', bgcolor: 'action.selected', color: 'text.primary', typography: 'caption', fontWeight: 700, lineHeight: 1.6 }}
          >
            {t('askDuncit.beta')}
          </Box>
        </Stack>
        {roleKey && (
          <Typography variant="caption" noWrap sx={{ color: 'text.secondary', lineHeight: 1.35 }}>
            {t('askDuncit.actingAs')}{' '}
            <Box component="span" data-testid="ask-duncit-role" sx={{ color: 'text.primary', fontWeight: 700 }}>
              {t(roleLabelKey(roleKey))}
            </Box>
          </Typography>
        )}
      </Stack>
      {canHandOver && (
        <DuncitRoundButton tone="paper" sx={ASK_ROUND_SX} aria-label={t('askDuncit.handover.open')} onClick={onHandOver}>
          <SupportAgentIcon />
        </DuncitRoundButton>
      )}
      <DuncitRoundButton tone="paper" sx={ASK_ROUND_SX} aria-label={t('askDuncit.newChat')} onClick={onNew}>
        <AddCommentOutlinedIcon />
      </DuncitRoundButton>
      {showHistory && (
        <DuncitRoundButton tone="paper" sx={ASK_ROUND_SX} aria-label={t('askDuncit.history.open')} onClick={onHistory}>
          <HistoryIcon />
        </DuncitRoundButton>
      )}
    </Stack>
  );
}
