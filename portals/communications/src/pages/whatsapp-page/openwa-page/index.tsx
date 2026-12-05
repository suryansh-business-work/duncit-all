import { Box } from '@mui/material';
import { DuncitTabs, tabPanelProps, useTabParam } from '@duncit/tabs';
import { WhatsappGroupsPanel as WaGroups } from '@duncit/whatsapp-groups';
import { useTranslation } from '@duncit/app-settings';
import WaAccountsPanel from '../wa-hub/accounts';
import WaPageHeader from '../WaPageHeader';
import { openwaTabs, type OpenwaTab } from '../tabs';

/** WhatsApp › OpenWA: the groups Duncit's own numbers run, and those numbers. */
export default function OpenwaWhatsappPage() {
  const { t } = useTranslation();
  const tabs = useTabParam<OpenwaTab>({ items: openwaTabs(t), fallback: 'groups' });

  return (
    <Box sx={{ p: 2 }}>
      <WaPageHeader title={t('shell.nav.openwa')} />
      <DuncitTabs {...tabs} idPrefix="whatsapp-openwa" sx={{ mb: 2 }} />
      <Box {...tabPanelProps('whatsapp-openwa', tabs.value)}>
        {tabs.value === 'groups' && <WaGroups />}
        {tabs.value === 'accounts' && <WaAccountsPanel />}
      </Box>
    </Box>
  );
}
