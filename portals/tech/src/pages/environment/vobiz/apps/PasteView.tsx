import { Alert, Card, CardContent, Stack, Typography } from '@mui/material';
import { useTranslation } from '@duncit/app-settings';
import HookUrl from '../HookUrl';
import { HOOKS, appKey, hookLabel } from '../labels';
import type { AppRow } from '../queries';

interface Props {
  apps: AppRow[];
  baseUrl: string;
}

/**
 * Exactly what to type into each application on the Vobiz console: the three
 * webhook URLs and their method. Read-only, with a copy button on each.
 */
export default function PasteView({ apps, baseUrl }: Readonly<Props>) {
  const { t } = useTranslation();
  return (
    <Stack spacing={1.5} component="section" aria-labelledby="vobiz-paste-title">
      <Stack>
        <Typography id="vobiz-paste-title" variant="subtitle1" component="h3" sx={{ fontWeight: 700 }}>
          {t('tech.environment.vobiz.paste.title')}
        </Typography>
        <Typography variant="body2" sx={{ color: 'text.secondary' }}>
          {t('tech.environment.vobiz.paste.subtitle', { vars: { base: baseUrl } })}
        </Typography>
      </Stack>
      <Alert severity="info">{t('tech.environment.vobiz.paste.keepOff')}</Alert>
      {apps.map((app) => (
        <Card key={appKey(app)} variant="outlined" data-testid={`vobiz-paste-${appKey(app)}`}>
          <CardContent>
            <Stack spacing={1.5}>
              <Typography variant="subtitle2" component="h4">
                {t('tech.environment.vobiz.paste.appHeading', { vars: { label: app.label, name: app.name } })}
              </Typography>
              {HOOKS.map((hook) => {
                const label = hookLabel(hook, t);
                return (
                  <HookUrl
                    key={hook}
                    label={t('tech.environment.vobiz.paste.urlLabel', { vars: { hook: label, method: app[hook].method } })}
                    url={app[hook].url}
                    copyLabel={t('tech.environment.vobiz.copyUrl', { vars: { hook: label, name: app.name } })}
                  />
                );
              })}
            </Stack>
          </CardContent>
        </Card>
      ))}
    </Stack>
  );
}
