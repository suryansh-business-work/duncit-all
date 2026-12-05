import { useMemo, useState, type ReactNode } from 'react';
import { useNavigate, useSearchParams } from 'react-router';
import { Chip, Stack } from '@mui/material';
import AddIcon from '@mui/icons-material/Add';
import { DuncitButton } from '@duncit/buttons';
import { PageHeader } from '@duncit/ui';
import { useTranslation } from '@duncit/app-settings';
import { ONLY_DELETED_PARAM, isSocialChannel, newCampaignPath, type CampaignChannel } from '../channels';
import { channelLabel } from '../labels';
import { hasWizard } from '../registry';
import CampaignListKpis from './CampaignListKpis';
import CampaignTable from './CampaignTable';

interface Props {
  channels: readonly CampaignChannel[];
  title: string;
  subtitle: string;
  /** What has to be put right first. */
  notice?: ReactNode;
}

/** The campaigns of one channel, or of several: how they are doing, each one, and a way to start another. */
export default function CampaignListPage({ channels, title, subtitle, notice }: Readonly<Props>) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  // Bumped when something is done to a campaign, so the strip above is read again.
  const [version, setVersion] = useState(0);
  const writable = useMemo(() => channels.filter(hasWizard), [channels]);
  const single = channels.length === 1;
  // The sidebar's "Show campaigns with deleted posts" opens a network's list kept to those.
  const [params, setParams] = useSearchParams();
  const deletedOnly = single && isSocialChannel(channels[0]) && params.get(ONLY_DELETED_PARAM) === '1';
  const showAll = () =>
    setParams((now) => {
      const next = new URLSearchParams(now);
      next.delete(ONLY_DELETED_PARAM);
      return next;
    });

  return (
    <Stack spacing={2} data-testid="campaign-list">
      <PageHeader
        title={title}
        subtitle={subtitle}
        actions={writable.map((channel) => (
          <DuncitButton key={channel} variant="contained" startIcon={<AddIcon />} onClick={() => navigate(newCampaignPath(channel))}>
            {single ? t('marketing.campaigns.newCampaign') : t('marketing.campaigns.newOf', { vars: { channel: channelLabel(t, channel) } })}
          </DuncitButton>
        ))}
      />
      {notice}
      {deletedOnly && <Chip label={t('marketing.campaigns.social.deleted.onlyDeleted')} onDelete={showAll} color="error" variant="outlined" sx={{ alignSelf: 'flex-start' }} data-testid="campaigns-only-deleted" />}
      <CampaignListKpis key={version} channels={channels} />
      <CampaignTable
        title={title}
        tableId={`marketing-campaigns-${channels.join('-').toLowerCase()}`}
        channels={channels}
        deletedOnly={deletedOnly}
        emptyText={writable.length > 0 ? t('marketing.campaigns.empty') : t('marketing.campaigns.emptyNoWizard')}
        onChanged={() => setVersion((now) => now + 1)}
      />
    </Stack>
  );
}
