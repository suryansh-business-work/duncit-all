import { useMemo } from 'react';
import { useQuery } from '@apollo/client/react';
import { Alert, Skeleton, Stack } from '@mui/material';
import { useTranslation } from '@duncit/app-settings';
import { OPENAI_MODEL_OPTIONS } from '@duncit/shell';
import { parseApiError } from '@duncit/utils';
import SettingsCard, { type SectionEditorProps } from '../SettingsCard';
import { mergeModels } from './mergeModels';
import { ChatForm, ModelsForm } from './models.form';

export { ChatForm, ModelsForm } from './models.form';
export { makeChatSchema, makeModelsSchema } from './models.types';

/** The models switched on in the Tech portal, with Intel's own name, on/off and default for each. */
function ModelsEditor({ value, saving, errorMessage, onSave }: Readonly<SectionEditorProps<'models'>>) {
  const { t } = useTranslation();
  const { data, loading, error } = useQuery(OPENAI_MODEL_OPTIONS, { variables: { kind: 'CHAT' }, fetchPolicy: 'cache-and-network' });
  const offered = data?.openAiModelOptions;
  const details = useMemo(() => new Map((offered?.options ?? []).map((m) => [m.id, m])), [offered]);
  const values = useMemo(() => ({ models: mergeModels(value, offered?.options ?? []) }), [value, offered]);
  if (loading && !offered) return <Skeleton variant="rounded" height={180} />;
  return (
    <Stack spacing={1.5}>
      {error ? <Alert severity="warning">{t('intel.settings.models.modelsFailed', { vars: { reason: parseApiError(error, '') } })}</Alert> : null}
      {values.models.length === 0 ? <Alert severity="info">{t('intel.settings.models.none')}</Alert> : null}
      <ModelsForm values={values} details={details} saving={saving} errorMessage={errorMessage} onSubmit={(v) => onSave(v.models)} />
    </Stack>
  );
}

/** Settings › AI Models: the model list, then how answers are generated. */
export default function ModelsSection() {
  const { t } = useTranslation();
  return (
    <Stack spacing={2}>
      <SettingsCard section="models" title={t('intel.settings.sections.models')} subtitle={t('intel.settings.models.subtitle')}>
        {(editor) => <ModelsEditor {...editor} />}
      </SettingsCard>
      <SettingsCard section="chat" title={t('intel.settings.chat.title')} subtitle={t('intel.settings.chat.subtitle')}>
        {({ value, saving, errorMessage, onSave }) => <ChatForm values={value} saving={saving} errorMessage={errorMessage} onSubmit={onSave} />}
      </SettingsCard>
    </Stack>
  );
}
