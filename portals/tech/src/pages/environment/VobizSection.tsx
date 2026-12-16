import { Stack } from '@mui/material';
import { useTranslation } from '@duncit/app-settings';
import { DuncitTabs, useTabParam } from '@duncit/tabs';
import EnvVariablesTab from './EnvVariablesTab';
import AgentsPanel from './vobiz/agents';
import AppsPanel from './vobiz/apps';
import NumbersPanel from './vobiz/numbers';

type VobizTab = 'credentials' | 'apps' | 'numbers' | 'agents';

/**
 * Environment › Vobiz: the account keys, the voice applications Vobiz calls back, the numbers they
 * answer, and the agents calling from the CRM web or app.
 */
export default function VobizSection() {
  const { t } = useTranslation();
  const tabs = useTabParam<VobizTab>({
    items: [
      { value: 'credentials', label: t('tech.environment.vobiz.tabs.credentials') },
      { value: 'apps', label: t('tech.environment.vobiz.tabs.apps') },
      { value: 'numbers', label: t('tech.environment.vobiz.tabs.numbers') },
      { value: 'agents', label: t('tech.environment.vobiz.tabs.agents') },
    ],
    fallback: 'credentials',
    param: 'selectedtab_vobiz',
  });
  let panel = <EnvVariablesTab category="VOBIZ" />;
  if (tabs.value === 'apps') panel = <AppsPanel />;
  else if (tabs.value === 'numbers') panel = <NumbersPanel />;
  else if (tabs.value === 'agents') panel = <AgentsPanel />;
  return (
    <Stack spacing={2}>
      <DuncitTabs {...tabs} />
      {panel}
    </Stack>
  );
}
