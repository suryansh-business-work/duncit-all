import { Stack } from '@mui/material';
import { SectionCard, StatusChip } from '@duncit/ui';
import { useTranslation } from '@duncit/app-settings';
import Facts from '../../security/Facts';
import { timeOf } from '../../security/labels';
import EnvironmentChip from '../shared/EnvironmentChip';
import { labelOf } from '../shared/labels';
import { useRoles } from '../settings/forms/useRoles';
import { ACCOUNT_STATUS_COLOR, ACCOUNT_STATUS_KEY, AUTH_TYPE_KEY, OPERATION_KEY, ROTATION_COLOR, ROTATION_KEY, applicationLabel, stateOf } from './labels';
import type { AccountRow } from './queries';

/** One account's metadata: what it is, who may use it, and how its sign-ins went. */
export default function AccountFacts({ account }: Readonly<{ account: AccountRow }>) {
  const { t } = useTranslation();
  const { nameOf } = useRoles();
  const state = stateOf(account);
  const yesNo = account.ai_allowed ? t('shell.common.yes') : t('shell.common.no');
  const every = account.rotate_every_days > 0 ? t('simulatorAdmin.vault.everyDays', { vars: { days: account.rotate_every_days } }) : t('simulatorAdmin.vault.rotation.none');
  return (
    <Stack spacing={2}>
      <SectionCard title={t('simulatorAdmin.vault.aboutTitle')}>
        <Facts
          items={[
            { label: t('shell.common.status'), value: <StatusChip status={state} colorMap={ACCOUNT_STATUS_COLOR} label={labelOf(ACCOUNT_STATUS_KEY, state, t)} /> },
            { label: t('simulatorAdmin.common.environment'), value: <EnvironmentChip environment={account.environment} /> },
            { label: t('simulatorAdmin.common.application'), value: applicationLabel(account.application_key, t) },
            { label: t('simulatorAdmin.vault.method'), value: labelOf(AUTH_TYPE_KEY, account.auth_type, t) },
            { label: t('simulatorAdmin.vault.identifier'), value: account.identifier_hint, mono: true },
            // An older account may still say what it was for and which roles it requires; newer ones leave both empty.
            ...(account.role_label ? [{ label: t('simulatorAdmin.vault.purpose'), value: account.role_label }] : []),
            ...(account.expected_roles.length > 0 ? [{ label: t('simulatorAdmin.vault.expectedRoles'), value: account.expected_roles.map(nameOf).join(', '), wide: true }] : []),
            { label: t('simulatorAdmin.common.notes'), value: account.notes, wide: true },
            { label: t('simulatorAdmin.vault.revokedAt'), value: timeOf(account.revoked_at) },
            { label: t('simulatorAdmin.vault.reason'), value: account.revoke_reason },
          ]}
        />
      </SectionCard>
      <SectionCard title={t('simulatorAdmin.vault.useTitle')}>
        <Facts
          items={[
            { label: t('simulatorAdmin.vault.owner'), value: account.owner_name },
            { label: t('simulatorAdmin.vault.people'), value: String(account.authorized_user_ids.length) },
            { label: t('simulatorAdmin.vault.roles'), value: account.authorized_roles.map(nameOf).join(', '), wide: true },
            { label: t('simulatorAdmin.vault.operations'), value: account.allowed_operations.map((operation) => labelOf(OPERATION_KEY, operation, t)).join(', ') },
            { label: t('simulatorAdmin.vault.aiAllowed'), value: yesNo },
          ]}
        />
      </SectionCard>
      <SectionCard title={t('simulatorAdmin.vault.healthTitle')}>
        <Facts
          items={[
            { label: t('simulatorAdmin.vault.lastUsed'), value: timeOf(account.last_used_at) },
            { label: t('simulatorAdmin.vault.lastSuccess'), value: timeOf(account.last_success_at) },
            { label: t('simulatorAdmin.vault.lastFailure'), value: timeOf(account.last_failure_at) },
            { label: t('simulatorAdmin.vault.failureCode'), value: account.last_failure_code, mono: true },
            { label: t('simulatorAdmin.vault.failuresInRow'), value: String(account.failures_in_a_row) },
            { label: t('simulatorAdmin.vault.expires'), value: timeOf(account.expires_at) },
            { label: t('simulatorAdmin.vault.rotated'), value: timeOf(account.rotated_at) },
            { label: t('simulatorAdmin.vault.rotateDays'), value: every },
            { label: t('simulatorAdmin.vault.rotationCol'), value: <StatusChip status={account.rotation_status} colorMap={ROTATION_COLOR} label={labelOf(ROTATION_KEY, account.rotation_status, t)} /> },
          ]}
        />
      </SectionCard>
    </Stack>
  );
}
