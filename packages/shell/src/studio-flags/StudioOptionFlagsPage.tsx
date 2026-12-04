import { useCallback, useMemo, useState } from 'react';
import { useMutation, useQuery } from '@apollo/client/react';
import { Alert, Button, CircularProgress, Divider, Paper, Stack, Typography } from '@mui/material';
import { notifyError, notifySuccess, useConfirm } from '@duncit/dialogs';
import { createLogger } from '@duncit/logs';
import { PageHeader } from '@duncit/ui';
import {
  STUDIO_OPTION_LIST,
  studioMenuSections,
  studioOptionFlagKey,
  type PartnerStudioMode,
  type StudioOptionItem,
} from '@duncit/utils';
import { useTranslation } from '../i18n/useTranslation';
import {
  SET_STUDIO_OPTION_FLAG,
  STUDIO_OPTION_FLAGS,
  type SetStudioOptionFlagVars,
  type StudioOptionFlag,
  type StudioOptionFlagsData,
  type StudioOptionFlagsVars,
} from './queries';
import { StudioOptionFlagRow } from './StudioOptionFlagRow';

const logger = createLogger('portal');

/** Literal keys per studio, so the translation gate sees each one. */
const SUBTITLE_KEY: Readonly<Record<PartnerStudioMode, string>> = {
  VENUE: 'shell.studioFlags.subtitleVenue',
  HOST: 'shell.studioFlags.subtitleHost',
  ECOMM: 'shell.studioFlags.subtitleBrand',
  CLUB: 'shell.studioFlags.subtitleClub',
};

export interface StudioOptionFlagsPageProps {
  studio: PartnerStudioMode;
}

/**
 * Studio Options — one switch per option of a studio's menu, under the same
 * groups and in the same order partners see it. Off hides the option in the
 * Partner app, mobile web and the mobile app (its feature flag,
 * `studioOptionFlagKey`). Mounted by the studio's staff console: Venues,
 * Hosts, Club Admins and Products; the server lets only them (and Tech) switch.
 */
export function StudioOptionFlagsPage({ studio }: Readonly<StudioOptionFlagsPageProps>) {
  const { t } = useTranslation();
  const confirm = useConfirm();
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const { data, loading, error: loadError, refetch } = useQuery<StudioOptionFlagsData, StudioOptionFlagsVars>(STUDIO_OPTION_FLAGS, {
    variables: { studio },
    fetchPolicy: 'cache-and-network',
  });
  const [setFlag] = useMutation<{ setStudioOptionFlag: StudioOptionFlag }, SetStudioOptionFlagVars>(SET_STUDIO_OPTION_FLAG);

  const flags = useMemo(() => new Map((data?.studioOptionFlags ?? []).map((flag) => [flag.key, flag])), [data]);
  const sections = useMemo(() => studioMenuSections(studio, STUDIO_OPTION_LIST[studio]), [studio]);

  const change = useCallback(
    async (option: StudioOptionItem, flag: StudioOptionFlag, enabled: boolean) => {
      const name = t(option.labelKey);
      if (!enabled) {
        const ok = await confirm({
          title: t('shell.studioFlags.hideTitle', { vars: { option: name } }),
          message: t('shell.studioFlags.hideMessage', { vars: { option: name } }),
          confirmLabel: t('shell.studioFlags.hide'),
          cancelLabel: t('shell.common.cancel'),
          destructive: true,
        });
        if (!ok) return;
      }
      setBusyKey(flag.key);
      try {
        await setFlag({ variables: { studio, key: flag.key, enabled } });
        notifySuccess(t(enabled ? 'shell.studioFlags.nowShown' : 'shell.studioFlags.nowHidden', { vars: { option: name } }));
      } catch (error) {
        logger.error('StudioOptionFlagsPage', 'setStudioOptionFlag', { error, studio, key: flag.key, enabled });
        notifyError(t('shell.studioFlags.saveFailed', { vars: { option: name } }));
      } finally {
        setBusyKey(null);
      }
    },
    [confirm, setFlag, studio, t],
  );
  const onChange = useCallback(
    (option: StudioOptionItem, flag: StudioOptionFlag, enabled: boolean) => {
      change(option, flag, enabled).catch((error: unknown) =>
        logger.error('StudioOptionFlagsPage', 'confirm', { error, studio, key: flag.key }),
      );
    },
    [change, studio],
  );

  const retry = () => {
    refetch().catch((error: unknown) => logger.warn('StudioOptionFlagsPage', 'refetch', { error, studio }));
  };

  return (
    <Stack spacing={3} sx={{ width: '100%', maxWidth: 880 }} data-testid={`studio-flags-${studio}`}>
      <PageHeader title={t('shell.studioFlags.title')} subtitle={t(SUBTITLE_KEY[studio])} />
      {loadError && !data && (
        <Alert
          severity="error"
          action={
            <Button color="inherit" size="small" onClick={retry}>
              {t('shell.common.retry')}
            </Button>
          }
        >
          {t('shell.studioFlags.loadFailed')}
        </Alert>
      )}
      {loading && !data && (
        <Stack sx={{ py: 4, alignItems: 'center' }}>
          <CircularProgress aria-label={t('shell.studioFlags.title')} />
        </Stack>
      )}
      {data &&
        sections.map((section) => (
          <Paper key={section.key} variant="outlined" sx={{ px: 2, py: 1 }} component="section">
            {section.labelKey && (
              <Typography variant="subtitle1" component="h2" sx={{ pt: 1, fontWeight: 'fontWeightBold' }}>
                {t(section.labelKey)}
              </Typography>
            )}
            {section.items.map((option, index) => {
              const flagKey = studioOptionFlagKey(studio, option.key);
              return (
                <Stack key={option.key}>
                  {index > 0 && <Divider />}
                  <StudioOptionFlagRow
                    option={option}
                    flagKey={flagKey}
                    flag={flags.get(flagKey)}
                    busy={busyKey === flagKey}
                    onChange={onChange}
                  />
                </Stack>
              );
            })}
          </Paper>
        ))}
    </Stack>
  );
}
