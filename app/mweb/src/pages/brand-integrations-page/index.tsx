import { useState } from 'react';
import { Stack, Typography } from '@mui/material';
import LinkRoundedIcon from '@mui/icons-material/LinkRounded';
import type { IntegrationProvider } from '@duncit/forms/schemas';
import StudioPageHeader from '../../components/StudioPageHeader';
import { useTranslation } from '../../i18n/useTranslation';
import DeskBody from '../brand-studio-shared/DeskBody';
import DeskNotice from '../brand-studio-shared/DeskNotice';
import ConnectionDialog from './ConnectionDialog';
import ProviderSection from './ProviderSection';
import type { PartnerIntegration } from './queries';
import { useBrandIntegrations } from './useBrandIntegrations';
import { RISE_CHILDREN_SX } from '../../components/motion/riseChildren';

const PROVIDERS: readonly IntegrationProvider[] = ['RAZORPAY', 'SHIPROCKET'];

type Editing = { provider: IntegrationProvider; connection: PartnerIntegration | null } | null;

/**
 * Brand Studio → Integrations (/products/integrations): the partner's saved
 * Razorpay and ShipRocket connections, shared by their brands — add, edit,
 * recheck and delete. Native twin: BrandIntegrationsScreen.
 */
export default function BrandIntegrationsPage() {
  const { t } = useTranslation();
  const desk = useBrandIntegrations();
  const [editing, setEditing] = useState<Editing>(null);
  const blank = desk.connections.length === 0 && (desk.loading || desk.error !== null);
  const edit = (provider: IntegrationProvider, connection: PartnerIntegration | null) => {
    desk.clearNotice();
    setEditing({ provider, connection });
  };

  return (
    <Stack spacing={2.5} sx={{ maxWidth: 760, mx: 'auto', width: '100%', ...RISE_CHILDREN_SX }} data-testid="brand-integrations-page">
      <StudioPageHeader icon={<LinkRoundedIcon fontSize="small" />} title={t('partners.integrations.title')} />
      <Typography variant="body2" sx={{ color: 'text.secondary' }}>{t('partners.integrations.intro')}</Typography>
      <DeskNotice notice={desk.notice} testId="brand-integrations-notice" />
      <DeskBody
        loading={desk.loading}
        error={desk.error}
        empty={blank}
        emptyTitle={t('partners.integrations.loading')}
        emptyIcon={<LinkRoundedIcon />}
        onRetry={desk.reload}
        testId="brand-integrations"
      >
        {PROVIDERS.map((provider) => (
          <ProviderSection
            key={provider}
            provider={provider}
            connections={desk.connections.filter((c) => c.provider === provider)}
            busy={desk.busy}
            onAdd={() => edit(provider, null)}
            onEdit={(connection) => edit(provider, connection)}
            onRecheck={desk.recheck}
            onDelete={desk.remove}
          />
        ))}
      </DeskBody>
      {editing && (
        <ConnectionDialog
          provider={editing.provider}
          connection={editing.connection}
          saving={desk.saving}
          onSave={(values) => desk.save(editing.provider, editing.connection?.id ?? null, values)}
          onClose={() => setEditing(null)}
        />
      )}
    </Stack>
  );
}
