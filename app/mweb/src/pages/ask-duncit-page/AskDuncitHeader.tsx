import { Box, Stack, Typography } from '@mui/material';
import AssistantIcon from '@mui/icons-material/Assistant';
import HistoryIcon from '@mui/icons-material/History';
import AddCommentOutlinedIcon from '@mui/icons-material/AddCommentOutlined';
import SupportAgentIcon from '@mui/icons-material/SupportAgent';
import { DuncitIconButton } from '@duncit/buttons';
import { roleLabelKey } from '@duncit/utils';
import { useTranslation } from '../../i18n/useTranslation';

interface Props {
  roleKey: string | null;
  showHistory: boolean;
  canHandOver: boolean;
  onHistory: () => void;
  onNew: () => void;
  onHandOver: () => void;
}

/**
 * The title bar: the assistant's name with its Beta tag, and under it the role
 * it is acting for — what it may see and do follows from that role. Both are
 * labels, not controls, so they are drawn as text: two chips here were 32px
 * tall each, touched one another and looked like buttons that did nothing.
 * Native twin: AskHeader.
 */
export default function AskDuncitHeader({ roleKey, showHistory, canHandOver, onHistory, onNew, onHandOver }: Readonly<Props>) {
  const { t } = useTranslation();
  return (
    <Stack direction="row" sx={{ alignItems: 'center', gap: 1.5, px: 2, pb: 1.5, borderBottom: 1, borderColor: 'divider' }}>
      {/* On a phone a third button takes the picture's place, so the title and the role keep theirs. */}
      <AssistantIcon color="primary" aria-hidden sx={{ flexShrink: 0, display: { xs: canHandOver ? 'none' : 'block', sm: 'block' } }} />
      <Stack sx={{ flex: 1, minWidth: 0, gap: 0.5 }}>
        <Stack direction="row" sx={{ alignItems: 'center', gap: 1, minWidth: 0 }}>
          <Typography variant="subtitle1" component="h1" noWrap sx={{ fontWeight: 700, lineHeight: 1.25 }}>
            {t('askDuncit.title')}
          </Typography>
          <Box
            component="span"
            data-testid="ask-duncit-beta"
            title={t('askDuncit.betaHint')}
            sx={{ flexShrink: 0, px: 1, borderRadius: 1, bgcolor: 'warning.main', color: 'warning.contrastText', typography: 'caption', fontWeight: 700, lineHeight: 1.6 }}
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
      <Stack direction="row" sx={{ flexShrink: 0 }}>
        {canHandOver && (
          <DuncitIconButton aria-label={t('askDuncit.handover.open')} onClick={onHandOver}>
            <SupportAgentIcon />
          </DuncitIconButton>
        )}
        <DuncitIconButton aria-label={t('askDuncit.newChat')} onClick={onNew}>
          <AddCommentOutlinedIcon />
        </DuncitIconButton>
        {showHistory && (
          <DuncitIconButton aria-label={t('askDuncit.history.open')} onClick={onHistory}>
            <HistoryIcon />
          </DuncitIconButton>
        )}
      </Stack>
    </Stack>
  );
}
