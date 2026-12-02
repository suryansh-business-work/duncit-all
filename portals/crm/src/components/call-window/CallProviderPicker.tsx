import { Box, MenuItem, TextField, Typography } from '@mui/material';
import { useTranslation } from '@duncit/shell';
import { CRM_CALL_PROVIDER_LABEL_KEYS, crmConfiguredProviders, crmPickCallProvider, type CrmCallProvider } from '@duncit/utils';
import type { CallSetup } from '../../api/call.gql';

interface Props {
  setup: CallSetup | null | undefined;
  /** The carrier picked so far (null = the server's default). */
  value: CrmCallProvider | null;
  onChange: (provider: CrmCallProvider) => void;
  disabled?: boolean;
}

/**
 * "Call through": a choice only when two or more carriers can place calls;
 * with one, just its name. Nothing when the server does not say (older servers).
 */
export default function CallProviderPicker({ setup, value, onChange, disabled }: Readonly<Props>) {
  const { t } = useTranslation();
  const configured = crmConfiguredProviders(setup);
  const current = crmPickCallProvider(setup, value);
  if (!current) return null;

  if (configured.length < 2) {
    return (
      <Box data-testid="call-provider-name">
        <Typography variant="caption" sx={{ color: 'text.secondary', fontWeight: 700 }}>
          {t('crm.call.providerLabel')}
        </Typography>
        <Typography variant="body2" sx={{ fontWeight: 700 }}>
          {t(CRM_CALL_PROVIDER_LABEL_KEYS[current])}
        </Typography>
      </Box>
    );
  }

  return (
    <TextField
      select
      size="small"
      label={t('crm.call.providerLabel')}
      value={current}
      disabled={disabled}
      fullWidth
    >
      {/* Each option reports its own carrier (mouse or keyboard), so no free-text value needs checking. */}
      {configured.map((p) => (
        <MenuItem key={p} value={p} onClick={() => onChange(p)}>
          {t(CRM_CALL_PROVIDER_LABEL_KEYS[p])}
        </MenuItem>
      ))}
    </TextField>
  );
}
