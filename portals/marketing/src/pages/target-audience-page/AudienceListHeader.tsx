import type { ReactNode } from 'react';
import { Chip, Stack, Typography } from '@mui/material';
import { useNavigate } from 'react-router';
import { BackHeader } from '@duncit/ui';
import { useDateFormat, useTranslation } from '@duncit/app-settings';
import { AUDIENCE_PATHS } from '../audiences-page/paths';
import { modeLabel, syncedText } from '../audiences-page/mode';
import type { AudienceListRow } from './helpers';

interface Props {
  list: AudienceListRow;
  /** What is worth saying about this list besides its size and how it updates. */
  chips?: ReactNode;
  actions?: ReactNode;
}

/** A saved list's name, owner, size and how it updates — the same for both kinds. */
export default function AudienceListHeader({ list, chips, actions }: Readonly<Props>) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { formatDateTime } = useDateFormat();
  const synced = syncedText(t, list.mode, list.members_synced_at ? formatDateTime(list.members_synced_at) : '');
  const count = list.member_count.toLocaleString();
  const size = list.mode === 'FIXED' ? t('marketing.audiences.membersFixed', { vars: { count } }) : t('marketing.audiences.membersNow', { vars: { count } });

  return (
    <Stack spacing={2}>
      <BackHeader
        onBack={() => navigate(list.kind === 'CRM' ? AUDIENCE_PATHS.crm : AUDIENCE_PATHS.inApp)}
        backAriaLabel={t('marketing.audiences.backToAudiences')}
        eyebrow={t('marketing.audiences.ownedBy', { vars: { owner: list.owner } })}
        title={list.name}
        actions={actions}
      />
      {list.description && (
        <Typography variant="body2" sx={{ color: 'text.secondary' }}>
          {list.description}
        </Typography>
      )}
      <Stack direction="row" spacing={0.75} useFlexGap sx={{ flexWrap: 'wrap', alignItems: 'center' }}>
        <Chip
          size="small"
          color="primary"
          label={list.kind === 'CRM' ? t('marketing.crmAudience.previewTotal', { vars: { count } }) : size}
        />
        <Chip size="small" label={modeLabel(t, list.mode)} />
        {synced && <Chip size="small" variant="outlined" label={synced} />}
        {chips}
      </Stack>
    </Stack>
  );
}
