import { useTranslation } from '@duncit/app-settings';
import TabbedPage, { type PageTab } from '../../components/TabbedPage';
import PayrollRunsPanel from './runs/PayrollRunsPanel';
import PayrollSettingsPanel from './settings/PayrollSettingsPanel';

type PayrollTab = 'runs' | 'settings';

const PAYROLL_TABS: readonly PageTab<PayrollTab>[] = [
  { value: 'runs', labelKey: 'hrOps.payroll.tab.runs' },
  { value: 'settings', labelKey: 'hrOps.payroll.tab.settings' },
];

/**
 * HR > Payroll: HR prepares a month's run, fixes and approves it; Finance
 * releases the money from the Finance console.
 */
export default function PayrollPage() {
  const { t } = useTranslation();
  return (
    <TabbedPage title={t('hrOps.payroll.title')} subtitle={t('hrOps.payroll.subtitle')} tabs={PAYROLL_TABS} fallback="runs">
      {(tab) => (tab === 'settings' ? <PayrollSettingsPanel /> : <PayrollRunsPanel />)}
    </TabbedPage>
  );
}
