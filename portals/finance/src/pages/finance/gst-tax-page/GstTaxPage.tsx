import { useQuery } from '@apollo/client/react';
import { Alert, Box, CircularProgress, Stack, Typography } from '@mui/material';
import { DuncitButton } from '@duncit/buttons';
import { DuncitTabs, tabPanelProps, useTabParam, type DuncitTabItem } from '@duncit/tabs';
import { useTranslation } from '@duncit/app-settings';
import { parseApiError } from '@duncit/utils';
import GstRegistrationCard from '../default-deductions-page/GstRegistrationCard';
import BusinessTab from './BusinessTab';
import CategoriesTab from './CategoriesTab';
import DeductionsTab from './DeductionsTab';
import PremisesTab from './PremisesTab';
import RatesTab from './RatesTab';
import ReportTab from './ReportTab';
import { gstWarnings } from './warnings';
import { GST_SETUP, type GstSetupData, type GstSetupRow } from './queries';

type GstTab = 'registration' | 'business' | 'rates' | 'categories' | 'premises' | 'deductions' | 'deductionReport';

const TAB_IDS = 'gst-tax';
const TABS: readonly GstTab[] = [
  'registration',
  'business',
  'rates',
  'categories',
  'premises',
  'deductions',
  'deductionReport',
];

/** The government rules the saved setup breaks, then the open tab. */
function Loaded({ setup, onSaved }: Readonly<{ setup: GstSetupRow; onSaved: () => void }>) {
  const { t } = useTranslation();
  const items: DuncitTabItem<GstTab>[] = TABS.map((value) => ({ value, label: t(`finance.gstSetup.tabs.${value}`) }));
  const tabs = useTabParam<GstTab>({ items, fallback: 'registration' });
  return (
    <Stack spacing={2}>
      {gstWarnings(setup, t).map((warning) => (
        <Alert key={warning} severity="warning">
          {warning}
        </Alert>
      ))}
      <DuncitTabs {...tabs} idPrefix={TAB_IDS} aria-label={t('finance.gstSetup.tabs.label')} />
      <Box {...tabPanelProps(TAB_IDS, tabs.value)}>
        {tabs.value === 'registration' && <GstRegistrationCard onSaved={onSaved} />}
        {tabs.value === 'business' && <BusinessTab setup={setup} />}
        {tabs.value === 'rates' && <RatesTab setup={setup} />}
        {tabs.value === 'categories' && <CategoriesTab setup={setup} />}
        {tabs.value === 'premises' && <PremisesTab setup={setup} />}
        {tabs.value === 'deductions' && <DeductionsTab />}
        {tabs.value === 'deductionReport' && <ReportTab />}
      </Box>
    </Stack>
  );
}

/**
 * Finance › GST & tax: Duncit's tax identity and the GST rate of each kind of
 * payment. Every switch starts off, so nothing is billed differently until
 * Finance turns one on.
 */
export default function GstTaxPage() {
  const { t } = useTranslation();
  const { data, loading, error, refetch } = useQuery<GstSetupData>(GST_SETUP, { fetchPolicy: 'cache-and-network' });
  const setup = data?.gstSetup;
  // A failed re-read is not lost: the query's own `error` carries the reason.
  const reload = () => {
    refetch().catch(() => undefined);
  };

  return (
    <Stack spacing={2}>
      <Box>
        <Typography component="h1" variant="h5" sx={{ fontWeight: 700 }}>
          {t('finance.gstSetup.title')}
        </Typography>
        <Typography variant="body2" sx={{ color: 'text.secondary' }}>
          {t('finance.gstSetup.subtitle')}
        </Typography>
      </Box>
      <Alert severity="info">
        {t('finance.gstSetup.caNote')} {t('finance.gstSetup.thresholdNote')}
      </Alert>
      {loading && !setup && (
        <Box sx={{ p: 3, textAlign: 'center' }} role="status" aria-label={t('finance.gstSetup.loading')}>
          <CircularProgress size={24} />
        </Box>
      )}
      {error && !setup && (
        <Alert
          severity="error"
          action={
            <DuncitButton color="inherit" size="small" onClick={reload}>
              {t('shell.common.retry')}
            </DuncitButton>
          }
        >
          {parseApiError(error, t('finance.gstSetup.loadFailed'))}
        </Alert>
      )}
      {setup && <Loaded setup={setup} onSaved={reload} />}
    </Stack>
  );
}
