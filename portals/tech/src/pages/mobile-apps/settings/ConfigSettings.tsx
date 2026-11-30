import { useMemo } from 'react';
import { useQuery } from '@apollo/client/react';
import { useNavigate } from 'react-router';
import { Alert, Skeleton, Stack, Typography } from '@mui/material';
import { useTranslation } from '@duncit/shell';
import { parseApiError } from '@duncit/utils';
import { CONFIG_KIND_KEY } from '../labels';
import { MOBILE_APP_CONFIG, type MobileApp, type MobileConfigItem } from '../queries';
import ConfigItemList from './ConfigItemList';

const KINDS = Object.keys(CONFIG_KIND_KEY);

/** Opens the one place a value is kept. */
export function useOpenEnvironment(): (section: string) => void {
  const navigate = useNavigate();
  return (section) => navigate(`/?section=${encodeURIComponent(section)}`);
}

/**
 * Every setting this application depends on, by kind. A view of the one
 * registry: nothing is stored here, and no value is ever shown.
 */
export default function ConfigSettings({ app }: Readonly<{ app: MobileApp }>) {
  const { t } = useTranslation();
  const openEnvironment = useOpenEnvironment();
  const { data, error } = useQuery(MOBILE_APP_CONFIG, { variables: { app: app.app }, fetchPolicy: 'cache-and-network' });
  const items = data?.mobileAppConfig;
  const groups = useMemo(
    () =>
      KINDS.map((kind) => ({ kind, items: (items ?? []).filter((item: MobileConfigItem) => item.kind === kind) })).filter(
        (group) => group.items.length > 0
      ),
    [items]
  );
  if (error) return <Alert severity="error">{parseApiError(error)}</Alert>;
  if (!items) return <Skeleton height={320} data-testid="config-loading" />;
  return (
    <Stack spacing={3} data-testid="config-settings">
      <Alert severity="info">{t('techMobile.configIntro')}</Alert>
      {groups.map((group) => (
        <Stack key={group.kind} spacing={1}>
          <Typography variant="subtitle1" component="h2">
            {t(CONFIG_KIND_KEY[group.kind])}
          </Typography>
          <ConfigItemList items={group.items} onOpen={openEnvironment} />
        </Stack>
      ))}
    </Stack>
  );
}
