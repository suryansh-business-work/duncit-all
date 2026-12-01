import { useWatch, type Control } from 'react-hook-form';
import { useQuery } from '@apollo/client/react';
import { Alert } from '@mui/material';
import { useTranslation } from '@duncit/app-settings';
import { RhfSelect, RhfTextField } from '@duncit/forms';
import { useDebouncedValue } from '@duncit/ui';
import { INTEL_PICKERS_MONGO } from '../../../../graphql/admin';
import { ACCESS_MODES, COLLECTION_MODES, type ConnectorValues } from '../connector-form/connector-form.types';
import TagsField from './TagsField';

const MODE_KEYS = { READ_ONLY: 'intel.settings.connectors.mode.READ_ONLY', WRITE_ONLY: 'intel.settings.connectors.mode.WRITE_ONLY', READ_WRITE: 'intel.settings.connectors.mode.READ_WRITE' } as const;
const RULE_KEYS = { AUTO: 'intel.settings.connectors.collectionRule.AUTO', CUSTOM: 'intel.settings.connectors.collectionRule.CUSTOM' } as const;

interface Props {
  control: Control<ConnectorValues, unknown, unknown>;
  /** Production's or staging's built-in database: its database name is the server's, so it is not asked for. */
  builtin: boolean;
}

/** Database name, which collections Intel may touch (all safe ones, or chosen from the live list) and read/write mode. */
export default function MongoFields({ control, builtin }: Readonly<Props>) {
  const { t } = useTranslation();
  const entryId = String(useWatch({ control, name: 'env_entry_id' }) ?? '');
  const database = useDebouncedValue(String(useWatch({ control, name: 'config.database' }) ?? ''), 400);
  const automatic = useWatch({ control, name: 'config.collection_mode' }) === 'AUTO';
  const picker = useQuery<{ intelMongoCollections: string[] }>(INTEL_PICKERS_MONGO, { variables: { entry_id: entryId, database }, skip: !entryId });
  const options = (picker.data?.intelMongoCollections ?? []).map((c) => ({ value: c, label: c }));
  return (
    <>
      {!builtin && <RhfTextField control={control} name={'config.database'} label={t('intel.settings.connectors.database')} hint={t('intel.settings.connectors.databaseHint')} />}
      {picker.error && <Alert severity="warning">{t('intel.settings.connectors.collectionsFailed')}</Alert>}
      <Alert severity="info">{t('intel.settings.connectors.protectedNote')}</Alert>
      <RhfSelect control={control} name={'config.collection_mode'} label={t('intel.settings.connectors.collectionMode')} hint={t('intel.settings.connectors.collectionModeHint')} options={COLLECTION_MODES.map((m) => ({ value: m, label: t(RULE_KEYS[m]) }))} />
      {automatic ? (
        <TagsField control={control} name={'config.excluded_collections'} label={t('intel.settings.connectors.excluded')} hint={t('intel.settings.connectors.excludedHint')} options={options} loading={picker.loading} freeSolo={Boolean(picker.error)} />
      ) : (
        <TagsField control={control} name={'config.collections'} label={t('intel.settings.connectors.collections')} hint={t('intel.settings.connectors.collectionsHint')} options={options} loading={picker.loading} freeSolo={Boolean(picker.error)} />
      )}
      <RhfSelect control={control} name={'config.access_mode'} label={t('intel.settings.connectors.accessMode')} hint={t('intel.settings.connectors.accessModeHint')} options={ACCESS_MODES.map((m) => ({ value: m, label: t(MODE_KEYS[m]) }))} />
    </>
  );
}
