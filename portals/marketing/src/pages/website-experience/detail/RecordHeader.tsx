import type { ReactNode } from 'react';
import { Alert, Stack } from '@mui/material';
import { DuncitButton } from '@duncit/buttons';
import { BackHeader, StatusChip } from '@duncit/ui';
import { useTranslation } from '@duncit/app-settings';
import { STATUS_COLORS, STATUS_LABEL } from '../copy/words';
import { ACTION_ICON, ACTION_LABEL, isDestructive } from '../lifecycle/action-copy';
import type { Action } from '../lifecycle/actions';
import type { ExperienceRecord } from '../system';

interface Props {
  record: ExperienceRecord;
  eyebrow: string;
  backTo: string;
  backLabel: string;
  actions: readonly Action[];
  busy: boolean;
  onAction: (action: Action) => void;
  children?: ReactNode;
}

/** A record's name, where it stands and what can be done with it now. */
export default function RecordHeader({ record, eyebrow, backTo, backLabel, actions, busy, onAction, children }: Readonly<Props>) {
  const { t } = useTranslation();
  const waiting = record.has_unpublished_changes && Boolean(record.live_version);
  return (
    <Stack spacing={2}>
      <BackHeader title={record.name} eyebrow={eyebrow} backTo={backTo} backAriaLabel={backLabel} actions={<StatusChip status={record.status} colorMap={STATUS_COLORS} label={t(STATUS_LABEL[record.status])} />} />
      {actions.length > 0 && (
        <Stack direction="row" spacing={1} useFlexGap sx={{ flexWrap: 'wrap' }} role="group" aria-label={t('marketing.websiteExperience.optionsFor', { vars: { name: record.name } })}>
          {actions.map((action) => (
            <DuncitButton key={action} size="small" variant={action === 'PUBLISH' ? 'contained' : 'outlined'} color={isDestructive(action) ? 'error' : 'primary'} startIcon={ACTION_ICON[action]} disabled={busy} onClick={() => onAction(action)}>
              {t(action === 'PUBLISH' && record.live_version ? 'marketing.websiteExperience.action.publishChanges' : ACTION_LABEL[action])}
            </DuncitButton>
          ))}
        </Stack>
      )}
      {waiting && <Alert severity="info">{t('marketing.websiteExperience.unpublishedText')}</Alert>}
      {record.enabled === false && <Alert severity="warning">{t('marketing.websiteExperience.switchedOff')}</Alert>}
      {children}
    </Stack>
  );
}
