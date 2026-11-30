import { useQuery } from '@apollo/client/react';
import { Alert, Stack, Typography } from '@mui/material';
import { CopyButton, SectionCard } from '@duncit/ui';
import { useTranslation } from '@duncit/app-settings';
import { written } from '../../email/email-copy';
import { CAMPAIGN_SETTINGS, type CampaignSettings } from '../../settings/queries';
import LinkList from './LinkList';
import type { MessageLink } from './links';

/** The tags a link to a Duncit page carries on. The last is made from the campaign's own name. */
const UTM_SAMPLE = 'utm_source=whatsapp&utm_medium=campaign&utm_campaign=…';

interface Props {
  links: readonly MessageLink[];
  /** Where our own links start; empty until it is known. */
  base: string;
}

/** Every link of the message, how each is followed, and how to make a button one that says who pressed it. */
export default function LinksCard({ links, base }: Readonly<Props>) {
  const { t } = useTranslation();
  const settings = useQuery<{ campaignSettings: CampaignSettings }>(CAMPAIGN_SETTINGS).data?.campaignSettings;
  const tagged = settings?.utm_enabled !== false;
  const pattern = `${base}${written('1')}`;

  return (
    <SectionCard title={t('marketing.campaigns.whatsapp.linksTitle')} subtitle={t('marketing.campaigns.whatsapp.linksText')}>
      <Stack spacing={2}>
        <LinkList links={links} none={t('marketing.campaigns.whatsapp.noLinks')} />
        <Typography variant="caption" sx={{ color: 'text.secondary', wordBreak: 'break-word' }}>
          {tagged ? t('marketing.campaigns.email.utm', { vars: { tags: UTM_SAMPLE } }) : t('marketing.campaigns.email.utmOff')}
        </Typography>
        {base && (
          <Alert
            severity="info"
            sx={{ wordBreak: 'break-word' }}
            action={
              <CopyButton
                text={pattern}
                label={t('marketing.campaigns.whatsapp.copyPattern')}
                doneMessage={t('marketing.campaigns.whatsapp.patternCopied')}
                failedMessage={t('marketing.campaigns.email.variableNotCopied')}
              />
            }
          >
            <Stack spacing={0.5}>
              <span>{t('marketing.campaigns.whatsapp.trackButton')}</span>
              <Typography variant="body2" sx={{ fontFamily: 'monospace' }} data-testid="track-pattern">
                {pattern}
              </Typography>
              <span>{t('marketing.campaigns.whatsapp.trackButtonThen')}</span>
            </Stack>
          </Alert>
        )}
      </Stack>
    </SectionCard>
  );
}
