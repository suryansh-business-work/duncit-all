import { useState } from 'react';
import { CircularProgress, Stack, Typography } from '@mui/material';
import MoreVertRoundedIcon from '@mui/icons-material/MoreVertRounded';
import { DuncitIconButton } from '@duncit/buttons';
import { fireAndForget, logs } from '@duncit/logs';
import ConfirmDialog from '../../components/ConfirmDialog';
import { SURFACE_SX } from '../../theme';
import { useTranslation } from '../../i18n/useTranslation';
import ConnectionActionsSheet, { type ConnectionMenuKey } from './ConnectionActionsSheet';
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

/** One saved connection: its standing and the brands on it; edit / test again / delete
 * sit in the three-dot menu. Native twin: ConnectionCard. */
export default function ConnectionCard({ connection, busy, onEdit, onRecheck, onDelete }: Readonly<Props>) {
  const { t } = useTranslation();
  const [menuOpen, setMenuOpen] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const { status, brands } = connection;
  const inUse = brands.length > 0;
  const testId = `connection-row-${connection.id}`;
  const run = (send: Promise<void>, component: string) => fireAndForget(send, logs.mWeb, 'BrandIntegrationsPage', component);
  const actions: Readonly<Record<ConnectionMenuKey, () => void>> = {
    edit: onEdit,
    recheck: () => run(onRecheck(), 'recheck'),
    delete: () => setConfirmOpen(true),
  };
  return (
    <Stack spacing={1.25} sx={{ ...SURFACE_SX, p: 2 }} data-testid={testId}>
      <Stack direction="row" sx={{ alignItems: 'flex-start', gap: 1 }}>
        <Stack spacing={0.25} sx={{ flex: 1, minWidth: 0 }}>
          <Typography variant="subtitle2" sx={{ fontWeight: 700 }}>{connection.label}</Typography>
          <Typography variant="body2" sx={{ color: 'text.secondary', wordBreak: 'break-all' }}>{status.identifier}</Typography>
        </Stack>
        <DuncitIconButton
          aria-label={`${t('partners.integrations.actions')}, ${connection.label}`}
          aria-haspopup="dialog"
          aria-busy={busy !== null}
          disabled={busy !== null}
          onClick={() => setMenuOpen(true)}
          data-testid={`${testId}-menu`}
        >
          {busy === null ? <MoreVertRoundedIcon fontSize="small" /> : <CircularProgress size={20} aria-label={t('mweb.a11y.loading')} />}
        </DuncitIconButton>
      </Stack>
      <IntegrationChips status={status} />
      {!status.connected && status.message && <IntegrationResult status={status} />}
      <Typography variant="body2" sx={{ color: 'text.secondary' }} data-testid={`${testId}-brands`}>
        {inUse
          ? t('partners.integrations.usedBy', { vars: { brands: brands.map((b) => b.brand_name).join(', ') } })
          : t('partners.integrations.unused')}
      </Typography>
      {menuOpen && (
        <ConnectionActionsSheet
          testId={testId}
          title={connection.label}
          inUse={inUse}
          onPick={(key) => {
            setMenuOpen(false);
            actions[key]();
          }}
          onClose={() => setMenuOpen(false)}
        />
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
