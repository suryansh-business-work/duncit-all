import { useCallback, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router';
import { useApolloClient, useQuery } from '@apollo/client/react';
import { FormControlLabel, FormHelperText, Stack, Switch } from '@mui/material';
import { alpha, useTheme } from '@mui/material/styles';
import RefreshIcon from '@mui/icons-material/Refresh';
import CampaignIcon from '@mui/icons-material/Campaign';
import { DuncitButton } from '@duncit/buttons';
import { DuncitTable, useApolloTableFetch, type TableFilterValue } from '@duncit/table';
import { DuncitTabs, useTabParam } from '@duncit/tabs';
import { PageHeader, usePlatformText } from '@duncit/ui';
import { fireAndForget, logs } from '@duncit/logs';
import { useTranslation } from '@duncit/shell';
import { ENGAGEMENT_PARTNERS_TABLE, ENGAGEMENT_SETTINGS, PARTNER_KINDS, type EngagementPartner, type SettingsData } from '../../lib/queries';
import { useEngagementFormat } from '../../lib/format';
import { useRefreshPartners } from '../../lib/useRefreshPartners';
import { KIND_TAB_LABEL } from '../../lib/labels';
import { partnerColumns } from './partnerColumns';
import PartnerDrawer from './PartnerDrawer';
import SendAudienceDialog from './SendAudienceDialog';

type KindTab = 'ALL' | (typeof PARTNER_KINDS)[number];
const INACTIVE_PARAM = 'inactive';
export const PARTNER_PARAM = 'partner';
const DETAIL_PARAM = 'detail';

/**
 * Engagement > Partners: every onboarded partner, by kind, with every number
 * the desk filters on. A partner quiet for the Settings window is red; ticked
 * rows go to Marketing as an audience; a row opens its full picture.
 */
export default function PartnersPage() {
  const { t } = useTranslation();
  const theme = useTheme();
  const client = useApolloClient();
  const format = useEngagementFormat();
  const platforms = usePlatformText();
  const [params, setParams] = useSearchParams();
  const refetchRef = useRef<(() => void) | null>(null);
  const clearRef = useRef<(() => void) | null>(null);
  const [selected, setSelected] = useState<EngagementPartner[]>([]);
  const [sending, setSending] = useState(false);

  const kindItems = useMemo(
    () => (['ALL', ...PARTNER_KINDS] as KindTab[]).map((kind) => ({ value: kind, label: t(KIND_TAB_LABEL[kind]), testId: `engagement-kind-tab-${kind}` })),
    [t]
  );
  const kindTabs = useTabParam<KindTab>({ items: kindItems, fallback: 'ALL', param: 'kind' });
  const kind = kindTabs.value;
  const inactiveOnly = params.get(INACTIVE_PARAM) === '1';
  const partnerId = params.get(PARTNER_PARAM);

  /** Sets each named URL parameter, or drops it when null. */
  const setParam = useCallback(
    (changes: Readonly<Record<string, string | null>>) => {
      setParams(
        (current) => {
          const next = new URLSearchParams(current);
          for (const [key, value] of Object.entries(changes)) {
            if (value === null) next.delete(key);
            else next.set(key, value);
          }
          return next;
        },
        { replace: true }
      );
    },
    [setParams]
  );

  const { data: settingsData } = useQuery<SettingsData>(ENGAGEMENT_SETTINGS);
  const settings = settingsData?.engagementSettings;
  const highlight = settings?.highlight_inactive ?? true;

  const fetchRows = useApolloTableFetch<EngagementPartner>(
    client,
    ENGAGEMENT_PARTNERS_TABLE,
    'engagementPartnersTable',
    { extraVariables: { inactive_only: inactiveOnly } },
    [inactiveOnly]
  );
  const externalFilters = useMemo<TableFilterValue[]>(() => (kind === 'ALL' ? [] : [{ field: 'kind', op: 'eq', value: kind }]), [kind]);
  const columns = useMemo(() => partnerColumns(t, format, platforms), [t, format, platforms]);
  const getRowStyle = useCallback(
    (row: EngagementPartner) =>
      highlight && row.inactive
        ? { backgroundColor: alpha(theme.palette.error.main, 0.12), boxShadow: `inset 4px 0 0 ${theme.palette.error.main}` }
        : undefined,
    [highlight, theme]
  );
  const selection = useMemo(() => ({ onChange: setSelected, clearRef }), []);
  const reload = useCallback(() => refetchRef.current?.(), []);
  const { refresh, refreshing } = useRefreshPartners(reload);

  const onSent = () => {
    setSending(false);
    clearRef.current?.();
  };

  return (
    <Stack spacing={2}>
      <PageHeader
        title={t('engagement.partners.title')}
        subtitle={t('engagement.partners.subtitle')}
        actions={
          <DuncitButton variant="outlined" startIcon={<RefreshIcon />} onClick={() => fireAndForget(refresh(), logs.portal.engagement, 'PartnersPage', 'refresh')} disabled={refreshing} data-testid="engagement-refresh">
            {refreshing ? t('engagement.refreshing') : t('engagement.refresh')}
          </DuncitButton>
        }
      />
      <DuncitTabs {...kindTabs} idPrefix="engagement-kind" aria-label={t('engagement.partners.kindsLabel')} />
      <div>
        <FormControlLabel
          control={
            <Switch
              checked={inactiveOnly}
              onChange={(_event, checked) => setParam({ [INACTIVE_PARAM]: checked ? '1' : null })}
              slotProps={{ input: { 'aria-describedby': 'engagement-inactive-hint' } }}
              data-testid="engagement-inactive-only"
            />
          }
          label={t('engagement.partners.inactiveOnly')}
        />
        <FormHelperText id="engagement-inactive-hint">
          {t('engagement.partners.inactiveOnlyHint', { vars: { days: settings?.inactive_after_days ?? '' } })}
        </FormHelperText>
      </div>
      <DuncitTable<EngagementPartner>
        tableId="engagement.partners"
        ariaLabel={t('engagement.partners.tableLabel')}
        columns={columns}
        fetchRows={fetchRows}
        getRowId={(row) => row.id}
        getRowStyle={getRowStyle}
        onRowClick={(row) => setParam({ [PARTNER_PARAM]: row.id })}
        externalFilters={externalFilters}
        selection={selection}
        refetchRef={refetchRef}
        defaultSort={{ field: 'last_activity_at', dir: 'asc' }}
        searchPlaceholder={t('engagement.partners.search')}
        emptyText={t('engagement.partners.empty')}
        toolbarActions={
          selected.length > 0 && (
            <DuncitButton variant="contained" startIcon={<CampaignIcon />} onClick={() => setSending(true)} data-testid="engagement-send-marketing">
              {t('engagement.partners.sendToMarketing', { vars: { count: selected.length } })}
            </DuncitButton>
          )
        }
      />
      <PartnerDrawer partnerId={partnerId} onClose={() => setParam({ [PARTNER_PARAM]: null, [DETAIL_PARAM]: null })} onChanged={reload} />
      <SendAudienceDialog open={sending} partners={selected} onClose={() => setSending(false)} onSent={onSent} />
    </Stack>
  );
}
