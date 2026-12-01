import { Box, Link } from '@mui/material';
import { EM_DASH } from '@duncit/table';
import { InfoRow } from '@duncit/ui';
import { useTranslation } from '@duncit/app-settings';
import { useCampaignNumbers } from '../../rates';
import type { WhatsappCampaignContent, WhatsappMedia } from '../queries';
import { categoryLabel, unnamedText } from '../whatsapp-copy';

const FACTS = { display: 'grid', gap: 2, gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr', md: 'repeat(3, 1fr)' } } as const;

/** What stands above the message, to open. */
function Media({ media }: Readonly<{ media: WhatsappMedia }>) {
  return (
    <Link href={media.url} target="_blank" rel="noreferrer" sx={{ wordBreak: 'break-all' }}>
      {media.filename || media.url}
    </Link>
  );
}

/** What a WhatsApp campaign is made of. */
export default function ContentFacts({ whatsapp }: Readonly<{ whatsapp: WhatsappCampaignContent }>) {
  const { t } = useTranslation();
  const numbers = useCampaignNumbers();
  const { wa_campaign_name, template_name, template_category, media, repeat_every_days: every, include_unnamed, ignore_quiet } = whatsapp;
  const again = every > 0 ? t('marketing.campaigns.whatsapp.everyDays', { count: every, vars: { n: numbers.count(every) } }) : t('marketing.campaigns.whatsapp.once');

  return (
    <Box sx={FACTS} data-testid="whatsapp-facts">
      <InfoRow label={t('marketing.campaigns.whatsapp.campaign')} value={wa_campaign_name || EM_DASH} />
      <InfoRow label={t('marketing.whatsappCampaigns.template')} value={template_name || EM_DASH} />
      <InfoRow label={t('marketing.whatsappCampaigns.category')} value={categoryLabel(t, template_category)} />
      <InfoRow label={t('marketingWhatsapp.mediaTitle')} value={media ? <Media media={media} /> : EM_DASH} />
      <InfoRow label={t('marketing.campaigns.whatsapp.repeatTitle')} value={again} />
      <InfoRow label={t('marketing.campaigns.whatsapp.unnamed.people')} value={unnamedText(t, include_unnamed)} />
      {ignore_quiet && <InfoRow label={t('marketing.campaigns.settings.quiet')} value={t('marketing.campaigns.schedule.ignoreQuiet')} />}
    </Box>
  );
}
