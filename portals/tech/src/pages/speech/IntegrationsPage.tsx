import { useMutation, useQuery } from '@apollo/client/react';
import { Alert, Card, CardContent, Chip, FormControlLabel, MenuItem, Stack, Switch, TextField, Typography } from '@mui/material';
import Grid from '@mui/material/Grid';
import { useTranslation } from '@duncit/app-settings';
import { PageHeader, QueryGuard } from '@duncit/ui';
import { parseApiError } from '@duncit/utils';
import { SPEECH_SETTINGS, UPDATE_INTEGRATION, type IntegrationView } from './queries';
import { providerLabel, useAction } from './shared';

const PROVIDERS = ['AUTO', 'LOCAL_WHISPER', 'SARVAM', 'OPENAI'] as const;
type Change = Partial<Pick<IntegrationView, 'enabled' | 'provider' | 'allow_external' | 'analyze'>>;

interface Props {
  row: IntegrationView;
  fallbackOn: boolean;
  disabled: boolean;
  onChange: (row: IntegrationView, change: Change) => void;
}

function IntegrationCard({ row, fallbackOn, disabled, onChange }: Readonly<Props>) {
  const { t } = useTranslation();
  const notes = [
    row.legacy_provider ? t('speech.integrations.legacy', { vars: { provider: providerLabel(row.legacy_provider, t) } }) : '',
    row.ephemeral ? t('speech.integrations.ephemeral') : '',
    row.read_roles.length > 0 ? t('speech.integrations.readers', { vars: { roles: row.read_roles.join(', ') } }) : t('speech.integrations.readersNone'),
  ].filter(Boolean);
  return (
    <Card variant="outlined" data-testid={`integration-${row.key}`} sx={{ height: '100%' }}>
      <CardContent>
        <Stack spacing={1.5}>
          <Stack direction="row" spacing={1} sx={{ justifyContent: 'space-between', alignItems: 'flex-start' }}>
            <Stack>
              <Typography variant="subtitle1" component="h2" sx={{ fontWeight: 700 }}>
                {row.label}
              </Typography>
              <Typography variant="body2" sx={{ color: 'text.secondary' }}>
                {row.description}
              </Typography>
            </Stack>
            <Chip size="small" label={row.portal} />
          </Stack>
          <FormControlLabel control={<Switch checked={row.enabled} disabled={disabled} onChange={(_event, enabled) => onChange(row, { enabled })} />} label={t('speech.integrations.enabled')} />
          <TextField select size="small" label={t('speech.integrations.provider')} value={row.provider} disabled={disabled} onChange={(event) => onChange(row, { provider: event.target.value })}>
            {PROVIDERS.map((key) => (
              <MenuItem key={key} value={key}>
                {providerLabel(key, t)}
              </MenuItem>
            ))}
          </TextField>
          <FormControlLabel control={<Switch checked={row.allow_external} disabled={disabled || !fallbackOn} onChange={(_event, allow_external) => onChange(row, { allow_external })} />} label={t('speech.integrations.external')} />
          <FormControlLabel control={<Switch checked={row.analyze} disabled={disabled || row.ephemeral} onChange={(_event, analyze) => onChange(row, { analyze })} />} label={t('speech.integrations.analyze')} />
          {notes.map((note) => (
            <Typography key={note} variant="caption" sx={{ color: 'text.secondary' }}>
              {note}
            </Typography>
          ))}
        </Stack>
      </CardContent>
    </Card>
  );
}

/** Tech › Speech Intelligence › Provider Integrations. */
export default function SpeechIntegrationsPage() {
  const { t } = useTranslation();
  const { data, loading, error, refetch } = useQuery(SPEECH_SETTINGS, { fetchPolicy: 'cache-and-network' });
  const [save] = useMutation(UPDATE_INTEGRATION);
  const { run, pending } = useAction();
  const settings = data?.speechSettings;

  const onChange = async (revision: number, row: IntegrationView, change: Change) => {
    const { enabled, provider, allow_external, analyze } = { ...row, ...change };
    const input = { enabled, provider, allow_external, analyze };
    await run(row.key, () => save({ variables: { key: row.key, input, revision } }), t('speech.integrations.saved', { vars: { name: row.label } }));
    await refetch();
  };

  return (
    <Stack spacing={2.5}>
      <PageHeader title={t('speech.integrations.title')} subtitle={t('speech.integrations.subtitle')} />
      <QueryGuard loading={loading && !settings} error={settings ? undefined : error} errorText={parseApiError(error)}>
        {settings ? (
          <Stack spacing={2}>
            {settings.external_fallback_enabled ? null : <Alert severity="info">{t('speech.integrations.externalOff')}</Alert>}
            <Grid container spacing={2}>
              {settings.integrations.map((row) => (
                <Grid key={row.key} size={{ xs: 12, md: 6 }}>
                  <IntegrationCard row={row} fallbackOn={settings.external_fallback_enabled} disabled={pending !== ''} onChange={(changed, change) => onChange(settings.revision, changed, change)} />
                </Grid>
              ))}
            </Grid>
          </Stack>
        ) : null}
      </QueryGuard>
    </Stack>
  );
}
