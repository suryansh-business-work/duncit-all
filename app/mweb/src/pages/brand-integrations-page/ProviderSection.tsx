import { Stack, Typography } from '@mui/material';
import AddRoundedIcon from '@mui/icons-material/AddRounded';
import { DuncitButton } from '@duncit/buttons';
import { integrationIntro, integrationTitle, type IntegrationProvider } from '@duncit/forms/schemas';
import { useTranslation } from '../../i18n/useTranslation';
import ConnectionCard from './ConnectionCard';
import type { PartnerIntegration } from './queries';
import type { ConnectionAction } from './useBrandIntegrations';

interface Props {
  provider: IntegrationProvider;
  connections: PartnerIntegration[];
  busy: { id: string; action: ConnectionAction } | null;
  onAdd: () => void;
  onEdit: (connection: PartnerIntegration) => void;
  onRecheck: (id: string) => Promise<void>;
  onDelete: (id: string) => Promise<void>;
}

/** One provider: what it is for, Add, and its saved connections. Native twin: ProviderSection. */
export default function ProviderSection({ provider, connections, busy, onAdd, onEdit, onRecheck, onDelete }: Readonly<Props>) {
  const { t } = useTranslation();
  const title = integrationTitle(t, provider);
  const key = provider.toLowerCase();
  return (
    <Stack component="section" spacing={1.5} aria-labelledby={`integrations-${key}-title`} data-testid={`integrations-${key}`}>
      <Stack direction="row" sx={{ alignItems: 'center', justifyContent: 'space-between', gap: 1.5 }}>
        <Stack spacing={0.25} sx={{ flex: 1 }}>
          <Typography id={`integrations-${key}-title`} component="h2" variant="subtitle1" sx={{ fontWeight: 700 }}>{title}</Typography>
          <Typography variant="body2" sx={{ color: 'text.secondary' }}>{integrationIntro(t, provider)}</Typography>
        </Stack>
        <DuncitButton variant="contained" size="small" startIcon={<AddRoundedIcon />} onClick={onAdd} data-testid={`integrations-add-${key}`}>
          {t('partners.integrations.add')}
        </DuncitButton>
      </Stack>
      {connections.length === 0 && (
        <Typography variant="body2" sx={{ color: 'text.secondary' }} data-testid={`integrations-${key}-empty`}>
          {t('partners.integrations.empty', { vars: { provider: title } })}
        </Typography>
      )}
      {connections.map((connection) => (
        <ConnectionCard
          key={connection.id}
          connection={connection}
          busy={busy?.id === connection.id ? busy.action : null}
          onEdit={() => onEdit(connection)}
          onRecheck={() => onRecheck(connection.id)}
          onDelete={() => onDelete(connection.id)}
        />
      ))}
    </Stack>
  );
}
