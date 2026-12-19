import type { ReactNode } from 'react';
import { Box } from '@mui/material';
import { useNavigate } from 'react-router';
import { useStrategicTranslation } from '@duncit/strategic-network';
import { DuncitTabs, tabPanelProps } from '@duncit/tabs';
import { STRATEGIC_TYPE_TAB_KEY } from '@duncit/utils';
import { STRATEGIC_TAB_TYPE, STRATEGIC_TABS, type StrategicTab } from './tabs';

interface Props {
  /** The page these tabs belong to: a tab is the last part of its address. */
  home: string;
  tab: StrategicTab;
  children: ReactNode;
}

/** Hosts, venues and communities, as Strategic Onboarding and External Lead Discovery both list them. */
export default function TypeTabs({ home, tab, children }: Readonly<Props>) {
  const { t } = useStrategicTranslation();
  const navigate = useNavigate();
  return (
    <>
      <DuncitTabs
        items={STRATEGIC_TABS.map((value) => ({ value, label: t(STRATEGIC_TYPE_TAB_KEY[STRATEGIC_TAB_TYPE[value]]) }))}
        value={tab}
        onChange={(next) => navigate(`${home}/${next}`)}
        idPrefix="strategic"
      />
      <Box {...tabPanelProps('strategic', tab)}>{children}</Box>
    </>
  );
}
