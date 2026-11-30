import { useId } from 'react';
import { Stack, Typography } from '@mui/material';
import RefreshIcon from '@mui/icons-material/Refresh';
import FactCheckIcon from '@mui/icons-material/FactCheck';
import TravelExploreIcon from '@mui/icons-material/TravelExplore';
import PreviewIcon from '@mui/icons-material/Preview';
import { DuncitButton } from '@duncit/buttons';
import { fireAndForget, logs } from '@duncit/logs';
import { useTranslation } from '@duncit/shell';
import type { LeadQualityActions, RecalcMode } from './useLeadQualityActions';

interface Props {
  actions: LeadQualityActions;
  onPreview: () => void;
}

const SUBTLE = { color: 'text.secondary' } as const;

/**
 * Quick recheck (Recalculate), Reverify (also the Instagram, Maps and website
 * checks), Deep verification (Instagram read afresh, findings kept) and
 * Preview changes (nothing saved). One runs at a time.
 */
export default function QualityActions({ actions, onPreview }: Readonly<Props>) {
  const { t } = useTranslation();
  const reverifyHint = useId();
  const deepHint = useId();
  const busy = actions.running !== null;
  const run = (mode: RecalcMode) => fireAndForget(actions.recalculate(mode), logs.portal.crm, 'LeadQualityTab', mode);

  return (
    <Stack direction={{ xs: 'row', sm: 'column' }} spacing={1} useFlexGap sx={{ flexWrap: 'wrap', maxWidth: (theme) => theme.spacing(32) }}>
      <DuncitButton
        variant="contained"
        startIcon={<RefreshIcon />}
        loading={actions.running === 'recalculate'}
        disabled={busy}
        onClick={() => run('recalculate')}
        data-testid="lead-quality-recalculate"
      >
        {t('crm.leadQualityTab.recalculate')}
      </DuncitButton>
      <DuncitButton
        variant="outlined"
        startIcon={<FactCheckIcon />}
        loading={actions.running === 'reverify'}
        disabled={busy}
        onClick={() => run('reverify')}
        aria-describedby={reverifyHint}
        data-testid="lead-quality-reverify"
      >
        {t('crm.leadQualityTab.reverify')}
      </DuncitButton>
      <Typography id={reverifyHint} variant="caption" sx={SUBTLE}>
        {t('crm.leadQualityTab.reverifyHint')}
      </Typography>
      <DuncitButton
        variant="outlined"
        startIcon={<TravelExploreIcon />}
        loading={actions.running === 'deep'}
        disabled={busy}
        onClick={() => run('deep')}
        aria-describedby={deepHint}
        data-testid="lead-quality-deep"
      >
        {t('crm.leadQualityTab.deepVerify')}
      </DuncitButton>
      <Typography id={deepHint} variant="caption" sx={SUBTLE}>
        {t('crm.leadQualityTab.deepVerifyHint')}
      </Typography>
      <DuncitButton variant="text" startIcon={<PreviewIcon />} disabled={busy} onClick={onPreview} data-testid="lead-quality-preview">
        {t('crm.leadQualityTab.preview')}
      </DuncitButton>
    </Stack>
  );
}
