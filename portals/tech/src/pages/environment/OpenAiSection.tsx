import { Stack } from '@mui/material';
import { useTranslation } from '@duncit/app-settings';
import { DuncitTabs, useTabParam } from '@duncit/tabs';
import EnvVariablesTab from './EnvVariablesTab';
import OpenAiModelsPanel from './openai-models';

/** Environment › OpenAI: the API keys, and the models those keys may be spent on. */
export default function OpenAiSection() {
  const { t } = useTranslation();
  const tabs = useTabParam<'keys' | 'models'>({
    items: [
      { value: 'keys', label: t('tech.openAiModels.keysTab') },
      { value: 'models', label: t('tech.openAiModels.modelsTab') },
    ],
    fallback: 'keys',
    param: 'selectedtab_openai',
  });
  return (
    <Stack spacing={2}>
      <DuncitTabs {...tabs} />
      {tabs.value === 'models' ? <OpenAiModelsPanel /> : <EnvVariablesTab category="OPENAI" />}
    </Stack>
  );
}
