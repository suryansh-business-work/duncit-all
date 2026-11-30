import { useMemo } from 'react';
import { useMutation, useQuery } from '@apollo/client/react';
import { Alert, Skeleton, Stack, Typography } from '@mui/material';
import { useConfirm, notifyError, notifySuccess } from '@duncit/dialogs';
import { useTranslation } from '@duncit/shell';
import { clientTableFetch, DuncitTable } from '@duncit/table';
import { parseApiError } from '@duncit/utils';
import {
  ADD_TESTFLIGHT_BUILD,
  DISABLE_TESTFLIGHT_LINK,
  TEST_FLIGHT,
  type MobileApp,
  type TestFlightBuild,
  type TestFlightGroup,
  type TestFlightPage,
} from '../queries';
import PushToTesting from './PushToTesting';
import { makeTestFlightBuildColumns, makeTestFlightGroupColumns } from './testFlightColumns';

const getId = (row: { id: string }) => row.id;
const buildText = (row: TestFlightBuild) => `${row.version} ${row.build_number} ${row.processing_state}`;
const groupText = (row: TestFlightGroup) => row.name;

/** The newest build testers can be given: processed and not expired. */
const newestReady = (builds: readonly TestFlightBuild[]): TestFlightBuild | null =>
  builds.find((build) => build.processing_state === 'VALID' && !build.expired) ?? null;

/** Give a build to a group, or turn a group's public link off — each confirmed, each then read again. */
function useGroupActions(app: MobileApp, refetch: () => Promise<unknown>) {
  const { t } = useTranslation();
  const confirm = useConfirm();
  const [add, adding] = useMutation(ADD_TESTFLIGHT_BUILD);
  const [disable, disabling] = useMutation(DISABLE_TESTFLIGHT_LINK);

  const run = async (group: TestFlightGroup, message: string, done: string, action: () => Promise<unknown>) => {
    if (!(await confirm({ title: group.name, message, confirmLabel: t('techMobile.continue') }))) return;
    try {
      await action();
      notifySuccess(done);
      await refetch();
    } catch (err) {
      notifyError(parseApiError(err));
    }
  };

  return {
    busy: adding.loading || disabling.loading,
    onAdd: (group: TestFlightGroup, build: TestFlightBuild) =>
      run(
        group,
        t('techMobile.giveBuildConfirm', { vars: { build: buildText(build), group: group.name } }),
        t('techMobile.giveBuildDone', { vars: { group: group.name } }),
        () => add({ variables: { app: app.app, build_id: build.id, group_id: group.id } })
      ),
    onDisableLink: (group: TestFlightGroup) =>
      run(group, t('techMobile.turnLinkOffConfirm'), t('techMobile.turnLinkOffDone'), () =>
        disable({ variables: { app: app.app, group_id: group.id } })
      ),
  };
}

function TestFlightTables({ app, page, refetch }: Readonly<{ app: MobileApp; page: TestFlightPage; refetch: () => Promise<unknown> }>) {
  const { t } = useTranslation();
  const build = newestReady(page.builds);
  const { busy, onAdd, onDisableLink } = useGroupActions(app, refetch);
  const buildColumns = useMemo(() => makeTestFlightBuildColumns(t), [t]);
  const groupColumns = makeTestFlightGroupColumns(t, { build, busy, onAdd, onDisableLink });
  const fetchBuilds = useMemo(() => clientTableFetch(page.builds, buildText, buildColumns), [page.builds, buildColumns]);
  const fetchGroups = useMemo(() => clientTableFetch(page.groups, groupText, []), [page.groups]);
  const openLink = app.audience === 'ORGANIZATION' && page.groups.some((group) => group.public_link_enabled);

  return (
    <>
      {openLink && <Alert severity="error">{t('techMobile.publicLinkOnPrivate')}</Alert>}
      <Typography variant="subtitle1" component="h2">
        {t('techMobile.testFlightBuilds')}
      </Typography>
      <DuncitTable<TestFlightBuild>
        tableId="tech-mobile-testflight-builds"
        columns={buildColumns}
        fetchRows={fetchBuilds}
        getRowId={getId}
        emptyText={t('techMobile.testFlightNoBuilds')}
        defaultSort={{ field: 'uploaded_at', dir: 'desc' }}
        ariaLabel={t('techMobile.testFlightBuilds')}
      />
      <Typography variant="subtitle1" component="h2">
        {t('techMobile.testFlightGroups')}
      </Typography>
      <DuncitTable<TestFlightGroup>
        tableId="tech-mobile-testflight-groups"
        columns={groupColumns}
        fetchRows={fetchGroups}
        getRowId={getId}
        emptyText={t('techMobile.testFlightNoGroups')}
        ariaLabel={t('techMobile.testFlightGroups')}
      />
    </>
  );
}

/** TestFlight for one application, live from App Store Connect. */
export default function TestFlightPanel({ app }: Readonly<{ app: MobileApp }>) {
  const { t } = useTranslation();
  const query = useQuery(TEST_FLIGHT, { variables: { app: app.app }, fetchPolicy: 'network-only' });
  if (query.error) return <Alert severity="error">{parseApiError(query.error)}</Alert>;
  const page = query.data?.testFlight;
  if (!page) return <Skeleton height={320} data-testid="testing-loading" />;
  return (
    <Stack spacing={2} data-testid="testflight-panel">
      {app.audience === 'ORGANIZATION' && <Alert severity="info">{t('techMobile.testFlightOrganizationOnly')}</Alert>}
      {!page.configured && <Alert severity="warning">{t('techMobile.storeNotConfiguredHint')}</Alert>}
      {page.error && <Alert severity="error">{page.error}</Alert>}
      <PushToTesting app={app} platform="IOS" targets={['TESTFLIGHT']} onPushed={() => query.refetch()} />
      <TestFlightTables app={app} page={page} refetch={() => query.refetch()} />
    </Stack>
  );
}
