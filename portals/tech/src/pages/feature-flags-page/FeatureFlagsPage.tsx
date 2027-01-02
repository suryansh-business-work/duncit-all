import { useMemo } from 'react';
import { useApolloClient } from '@apollo/client/react';
import { Alert, Box, Snackbar, Stack, Typography } from '@mui/material';
import AddIcon from '@mui/icons-material/Add';
import { DuncitButton } from '@duncit/buttons';
import { DuncitTabs, tabPanelProps, useTabParam } from '@duncit/tabs';
import { useApolloTableFetch } from '@duncit/table';
import { useTranslation } from '@duncit/app-settings';
import { FLAGS_TABLE, type FeatureFlagRow } from './queries';
import FeatureFlagsTable from './FeatureFlagsTable';
import FlagEditDialog from './FlagEditDialog';
import FlagImportExport from './FlagImportExport';
import FlagGroupsView from './FlagGroupsView';
import { useFlagActions } from './useFlagActions';

type TabKey = 'groups' | 'all';
const TAB_ID = 'feature-flags';

export default function FeatureFlagsPage() {
  const { t } = useTranslation();
  const client = useApolloClient();
  const actions = useFlagActions();
  const fetchRows = useApolloTableFetch<FeatureFlagRow>(client, FLAGS_TABLE, 'featureFlagsTable');
  const items = useMemo(
    () => [
      { value: 'groups' as TabKey, label: t('tech.featureFlags.groupsTab') },
      { value: 'all' as TabKey, label: t('tech.featureFlags.allFlagsTab') },
    ],
    [t],
  );
  const tabs = useTabParam<TabKey>({ items, fallback: 'groups' });
  const newFlag = (
    <DuncitButton size="small" variant="contained" startIcon={<AddIcon />} onClick={actions.openCreate}>
      New Flag
    </DuncitButton>
  );

  return (
    <Stack spacing={3}>
      <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2} sx={{ alignItems: 'flex-start', justifyContent: 'space-between' }}>
        <Box>
          <Typography variant="h5" component="h1">{t('shell.nav.featureFlags')}</Typography>
          <Typography variant="body2" sx={{ color: 'text.secondary' }}>
            Toggle features on or off across the platform without deploying code.{' '}
            {t('tech.featureFlags.groupHint')}
          </Typography>
        </Box>
        {tabs.value === 'groups' ? newFlag : null}
      </Stack>

      {/* Above the views, not in a toolbar: these two act on every flag at
          once, so sitting among the row actions would read as if they were
          about the rows. */}
      <Alert
        severity="info"
        variant="outlined"
        action={
          <FlagImportExport
            onImported={() => {
              // An import creates flags as well as switching them, so the
              // whole cache goes rather than just this table's page.
              client.resetStore().catch(() => undefined);
              actions.refetchRef.current?.();
            }}
          />
        }
        sx={{ alignItems: 'center', '& .MuiAlert-action': { pt: 0, alignItems: 'center' } }}
      >
        Carry these flags to another environment as a JSON file. An import matches on key and
        switches matching features straight away.
      </Alert>

      <DuncitTabs {...tabs} idPrefix={TAB_ID} aria-label={t('tech.featureFlags.tabsLabel')} />
      <Box {...tabPanelProps(TAB_ID, tabs.value)}>
        {tabs.value === 'groups' ? (
          <FlagGroupsView onToggle={actions.toggle} onEdit={actions.openEdit} />
        ) : (
          <FeatureFlagsTable
            fetchRows={fetchRows}
            refetchRef={actions.refetchRef}
            toolbarActions={newFlag}
            onToggle={actions.toggle}
            onEdit={actions.openEdit}
            onRemove={actions.remove}
          />
        )}
      </Box>

      <FlagEditDialog
        open={actions.editOpen}
        editing={actions.editing}
        setEditing={actions.setEditing}
        busy={actions.busy}
        opError={actions.opError}
        onClose={actions.closeEdit}
        onSave={actions.submit}
      />

      <Snackbar
        open={!!actions.toast}
        autoHideDuration={3000}
        onClose={actions.closeToast}
        message={actions.toast ?? ''}
      />
    </Stack>
  );
}
