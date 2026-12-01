import { useMemo } from 'react';
import { useQuery } from '@apollo/client/react';
import { Alert, Link, Stack } from '@mui/material';
import { SectionCard } from '@duncit/ui';
import { useTranslation } from '@duncit/app-settings';
import { parseApiError } from '@duncit/utils';
import { AUDIENCE_PATHS } from '../../../audiences-page/paths';
import type { CampaignChannel } from '../../channels';
import { CAMPAIGN_AUDIENCE_LISTS, type CampaignAudienceList } from '../../queries';
import { audienceOptions, optionOf, type AudienceValue, type ReadyMade } from './audience';
import AudienceCheckPanel from './AudienceCheckPanel';
import AudienceField from './AudienceField';
import DevicesField, { type DevicesFieldProps } from './DevicesField';
import ExcludeListsField from './ExcludeListsField';
import UnnamedField, { type UnnamedFieldProps } from './UnnamedField';
import type { AudienceGate } from './useAudienceGate';

interface Props {
  channel: CampaignChannel;
  value: AudienceValue;
  error?: string;
  onChange: (value: AudienceValue) => void;
  gate: AudienceGate;
  /** The ready-made audiences this channel may use beside a saved list. */
  readyMade?: readonly ReadyMade[];
  /** App channels: the devices it is shown on. */
  devices?: DevicesFieldProps;
  /** WhatsApp: whether people with no name get it too. */
  unnamed?: UnnamedFieldProps;
}

const NONE_READY: readonly ReadyMade[] = [];

/** The first step of every message: who it goes to, and how many of them this channel reaches. */
export default function AudienceStep({ channel, value, error, onChange, gate, readyMade = NONE_READY, devices, unnamed }: Readonly<Props>) {
  const { t } = useTranslation();
  const lists = useQuery<{ audienceLists: CampaignAudienceList[] }>(CAMPAIGN_AUDIENCE_LISTS, { fetchPolicy: 'cache-and-network' });
  const saved = lists.data?.audienceLists;
  const options = useMemo(() => audienceOptions(saved ?? [], readyMade), [saved, readyMade]);
  // A list cannot be left out of itself.
  const leavable = useMemo(() => options.filter((option) => option.list && option.key !== value.list_id), [options, value.list_id]);
  const reload = () => {
    lists.refetch().catch(() => undefined);
  };

  return (
    <Stack spacing={2}>
      <SectionCard title={t('marketing.campaigns.audience.title')} subtitle={t('marketing.campaigns.audience.subtitle')}>
        <Stack spacing={2}>
          {lists.error && <Alert severity="error">{parseApiError(lists.error, t('marketing.audiences.loadFailed'))}</Alert>}
          <AudienceField
            options={options}
            value={optionOf(options, value)}
            loading={lists.loading}
            error={error}
            onOpen={reload}
            onChange={(option) =>
              onChange({
                // What a saved campaign was kept for is still there to come back to.
                ...value,
                kind: option?.kind ?? '',
                list_id: option?.list?.id ?? '',
                exclude_list_ids: value.exclude_list_ids.filter((id) => id !== option?.key),
                // They were picked out of the audience there was.
                removed: [],
                forced: [],
              })
            }
          />
          <ExcludeListsField
            options={leavable}
            value={leavable.filter((option) => value.exclude_list_ids.includes(option.key))}
            onChange={(exclude_list_ids) => onChange({ ...value, exclude_list_ids })}
          />
          {devices && <DevicesField {...devices} />}
          {unnamed && <UnnamedField {...unnamed} />}
          <Link href={AUDIENCE_PATHS.hub} target="_blank" rel="noreferrer" variant="body2" sx={{ alignSelf: 'flex-start' }}>
            {t('marketing.campaigns.audience.createNew')}
          </Link>
        </Stack>
      </SectionCard>
      <AudienceCheckPanel channel={channel} gate={gate} value={value} onChange={onChange} />
    </Stack>
  );
}
