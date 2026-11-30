import { Alert, Card, CardContent, Stack, Typography } from '@mui/material';
import Grid from '@mui/material/Grid';
import { useTranslation } from '@duncit/app-settings';
import { ModelSelect } from '@duncit/shell';
import { DEFAULT_KINDS, kindHint, kindLabel } from './kinds';
import type { DefaultRow } from './queries';
import type { ModelActions } from './useModelActions';

interface Props {
  defaults: readonly DefaultRow[];
  actions: Pick<ModelActions, 'setDefault' | 'pending'>;
}

/** One picker per kind of work: what every feature runs on unless it names its own model. */
export default function DefaultsCard({ defaults, actions }: Readonly<Props>) {
  const { t } = useTranslation();
  return (
    <Card variant="outlined" component="section" aria-labelledby="openai-defaults-title">
      <CardContent>
        <Stack spacing={2}>
          <Stack>
            <Typography id="openai-defaults-title" variant="subtitle1" component="h3" sx={{ fontWeight: 700 }}>
              {t('tech.openAiModels.defaultsTitle')}
            </Typography>
            <Typography variant="body2" sx={{ color: 'text.secondary' }}>
              {t('tech.openAiModels.defaultsSubtitle')}
            </Typography>
          </Stack>
          <Grid container spacing={2}>
            {DEFAULT_KINDS.map((kind) => {
              const row = defaults.find((d) => d.kind === kind);
              const replaced = row?.model && row.runs_on !== row.model;
              return (
                <Grid key={kind} size={{ xs: 12, md: 6 }} data-testid={`openai-default-${kind}`}>
                  <ModelSelect
                    kind={kind}
                    required
                    value={row?.model ?? ''}
                    label={kindLabel(kind, t)}
                    hint={kindHint(kind, t)}
                    disabled={actions.pending !== null}
                    onChange={(id, model) => {
                      if (model && id !== row?.model) actions.setDefault(kind, model);
                    }}
                  />
                  {replaced ? (
                    <Alert severity="warning" sx={{ mt: 1 }}>
                      {t('tech.openAiModels.runsOn', { vars: { model: row.model, current: row.runs_on } })}
                    </Alert>
                  ) : null}
                </Grid>
              );
            })}
          </Grid>
        </Stack>
      </CardContent>
    </Card>
  );
}
