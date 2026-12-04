import { useState } from 'react';
import { Stack, Typography } from '@mui/material';
import { DuncitButton } from '@duncit/buttons';
import { fireAndForget, logs } from '@duncit/logs';
import ConfirmDialog from '../../components/ConfirmDialog';
import { SURFACE_SX } from '../../theme';
import { useTranslation } from '../../i18n/useTranslation';
import { IntegrationChips, IntegrationResult } from './IntegrationChips';
import type { PartnerIntegration } from './queries';
import type { ConnectionAction } from './useBrandIntegrations';

interface Props {
  connection: PartnerIntegration;
  busy: ConnectionAction | null;
  onEdit: () => void;
  onRecheck: () => Promise<void>;
  onDelete: () => Promise<void>;
}

/** One saved connection: its standing, the brands on it, edit / recheck / delete. Native twin: ConnectionCard. */
export default function ConnectionCard({ connection, busy, onEdit, onRecheck, onDelete }: Readonly<Props>) {
  const { t } = useTranslation();
  const [confirmOpen, setConfirmOpen] = useState(false);
  const { status, brands } = connection;
  const inUse = brands.length > 0;
  const testId = `connection-row-${connection.id}`;
  const run = (send: Promise<void>, component: string) => fireAndForget(send, logs.mWeb, 'BrandIntegrationsPage', component);
  return (
    <Stack spacing={1.25} sx={{ ...SURFACE_SX, p: 2 }} data-testid={testId}>
      <Stack spacing={0.25}>
        <Typography variant="subtitle2" sx={{ fontWeight: 700 }}>{connection.label}</Typography>
        <Typography variant="body2" sx={{ color: 'text.secondary' }}>{status.identifier}</Typography>
      </Stack>
      <IntegrationChips status={status} />
      {!status.connected && status.message && <IntegrationResult status={status} />}
      <Typography variant="body2" sx={{ color: 'text.secondary' }} data-testid={`${testId}-brands`}>
        {inUse
          ? t('partners.integrations.usedBy', { vars: { brands: brands.map((b) => b.brand_name).join(', ') } })
          : t('partners.integrations.unused')}
      </Typography>
      <Stack direction="row" sx={{ gap: 1, flexWrap: 'wrap' }}>
        <DuncitButton variant="outlined" size="small" disabled={busy !== null} onClick={onEdit} data-testid={`${testId}-edit`}>
          {t('partners.integrations.edit')}
        </DuncitButton>
        <DuncitButton
          variant="outlined"
          size="small"
          loading={busy === 'recheck'}
          disabled={busy !== null}
          onClick={() => run(onRecheck(), 'recheck')}
          data-testid={`${testId}-recheck`}
        >
          {t('partners.brandWizard.integration.recheck')}
        </DuncitButton>
        <DuncitButton
          color="error"
          size="small"
          disabled={busy !== null || inUse}
          onClick={() => setConfirmOpen(true)}
          aria-describedby={inUse ? `${testId}-delete-hint` : undefined}
          data-testid={`${testId}-delete`}
        >
          {t('partners.integrations.delete')}
        </DuncitButton>
      </Stack>
      {inUse && (
        <Typography id={`${testId}-delete-hint`} variant="caption" sx={{ color: 'text.secondary' }} data-testid={`${testId}-delete-hint`}>
          {t('partners.integrations.deleteInUse')}
        </Typography>
      )}
      <ConfirmDialog
        open={confirmOpen}
        title={t('partners.integrations.deleteTitle', { vars: { name: connection.label } })}
        message={t('partners.integrations.deleteBody')}
        confirmLabel={t('partners.integrations.delete')}
        cancelLabel={t('shell.common.cancel')}
        destructive
        busy={busy === 'delete'}
        testId={`${testId}-confirm`}
        onClose={() => setConfirmOpen(false)}
        onConfirm={() => run(onDelete().finally(() => setConfirmOpen(false)), 'delete')}
      />
    </Stack>
  );
}
