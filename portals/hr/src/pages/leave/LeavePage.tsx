import type { ComponentType } from 'react';
import { useTranslation } from '@duncit/app-settings';
import TabbedPage, { type PageTab } from '../../components/TabbedPage';
import HolidaysPanel from './holidays/HolidaysPanel';
import LeaveRequestsPanel from './requests/LeaveRequestsPanel';
import LeaveSettingsPanel from './settings/LeaveSettingsPanel';
import LeaveTypesPanel from './types/LeaveTypesPanel';

type LeaveTab = 'requests' | 'types' | 'holidays' | 'settings';

const LEAVE_TABS: readonly PageTab<LeaveTab>[] = [
  { value: 'requests', labelKey: 'hrOps.leave.tab.requests' },
  { value: 'types', labelKey: 'hrOps.leave.tab.types' },
  { value: 'holidays', labelKey: 'hrOps.leave.tab.holidays' },
  { value: 'settings', labelKey: 'hrOps.leave.tab.settings' },
];

const PANELS: Record<LeaveTab, ComponentType> = {
  requests: LeaveRequestsPanel,
  types: LeaveTypesPanel,
  holidays: HolidaysPanel,
  settings: LeaveSettingsPanel,
};

/**
 * HR > Leave: every request (a reporting manager decides their team's in the
 * Employee console; HR decides the rest and can decide or cancel any), the
 * leave types, the holiday calendar and the leave settings.
 */
export default function LeavePage() {
  const { t } = useTranslation();
  return (
    <TabbedPage title={t('hrOps.leave.title')} subtitle={t('hrOps.leave.subtitle')} tabs={LEAVE_TABS} fallback="requests">
      {(tab) => {
        const Panel = PANELS[tab];
        return <Panel />;
      }}
    </TabbedPage>
  );
}
