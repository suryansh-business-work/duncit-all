import { useState } from 'react';
import { useQuery } from '@apollo/client/react';
import { Alert, Card, CardContent, MenuItem, Stack, TextField, Typography } from '@mui/material';
import { DuncitButton } from '@duncit/buttons';
import { useTranslation } from '@duncit/shell';
import { parseApiError } from '@duncit/utils';
import { appBuildsTableOf, type AppBuildPlatform, type AppBuildRow } from '../../app-builds/queries';
import { targetKey } from '../labels';
import type { MobileApp, ReleasePreflight } from '../queries';
import { useReleaseDialog } from '../release/useReleaseDialog';

/** How many of the newest builds the picker offers. */
const PICKER_SIZE = 20;

interface Props {
  app: MobileApp;
  platform: AppBuildPlatform;
  /** The testing targets this application's store really has. */
  targets: ReleasePreflight['target'][];
  onPushed: () => void;
}

/** A production build that finished, with the file this store takes. */
const isPushable = (row: AppBuildRow): boolean =>
  row.status === 'SUCCESS' && row.artifacts.some((a) => a.url && a.kind === (row.platform === 'IOS' ? 'IPA' : 'AAB'));

/** Pick a build, pick where testers get it, and read the release check before it goes. */
export default function PushToTesting({ app, platform, targets, onPushed }: Readonly<Props>) {
  const { t } = useTranslation();
  const isPrivate = app.audience === 'ORGANIZATION';
  const tableOf = appBuildsTableOf(app.app);
  const { data, error } = useQuery<{ appBuildsTable: { rows: AppBuildRow[] } }>(
    tableOf.document,
    {
      variables: { platform, app_env: 'PRODUCTION', query: { page: 1, page_size: PICKER_SIZE }, ...tableOf.variables },
      fetchPolicy: 'cache-and-network',
    }
  );
  const builds = (data?.appBuildsTable.rows ?? []).filter(isPushable);
  const [chosen, setChosen] = useState('');
  const buildId = chosen || (builds[0]?.id ?? '');
  const release = useReleaseDialog(onPushed);

  return (
    <Card data-testid="push-to-testing">
      <CardContent>
        <Stack spacing={1.5}>
          <Typography variant="subtitle1" component="h2">
            {t('techMobile.pushTitle')}
          </Typography>
          {error && <Alert severity="error">{parseApiError(error)}</Alert>}
          {builds.length === 0 ? (
            <Typography variant="body2" sx={{ color: 'text.secondary' }}>
              {t('techMobile.pushNoBuilds')}
            </Typography>
          ) : (
            <Stack direction="row" useFlexGap sx={{ gap: 1, flexWrap: 'wrap', alignItems: 'center' }}>
              <TextField
                select
                size="small"
                label={t('techMobile.pushBuild')}
                value={buildId}
                onChange={(event) => setChosen(event.target.value)}
                sx={{ minWidth: 280 }}
              >
                {builds.map((build) => (
                  <MenuItem key={build.id} value={build.id}>
                    {t('techMobile.pushOption', { vars: { version: build.version, build: build.build_no } })}
                  </MenuItem>
                ))}
              </TextField>
              {targets.map((target) => (
                <DuncitButton
                  key={target}
                  variant="contained"
                  onClick={() => release.open({ kind: 'build', buildId, target })}
                  data-testid={`push-${target.toLowerCase()}`}
                >
                  {t(targetKey(target, isPrivate))}
                </DuncitButton>
              ))}
            </Stack>
          )}
        </Stack>
      </CardContent>
      {release.dialog}
    </Card>
  );
}
