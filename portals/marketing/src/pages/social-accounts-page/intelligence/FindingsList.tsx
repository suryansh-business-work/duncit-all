import { Chip, Link, Stack, Typography } from '@mui/material';
import { CRM_FINDING_STATUS_TONE } from '@duncit/utils';
import { useTranslation } from '@duncit/app-settings';
import type { SocialIntelligence } from './intelligence.queries';

/** What each finding looked for (the API's signal codes), in this console's own namespace. */
const SIGNAL_KEY: Record<string, string> = {
  PROFILE: 'marketing.socialIntel.signalProfile',
  CITY: 'marketing.socialIntel.signalCity',
  OWN_EVENTS: 'marketing.socialIntel.signalOwnEvents',
  EVENT_PROMOTIONS: 'marketing.socialIntel.signalEventPromotions',
  TICKETED_EVENTS: 'marketing.socialIntel.signalTicketedEvents',
  BOOKING_LINK: 'marketing.socialIntel.signalBookingLink',
  LOCAL_HASHTAGS: 'marketing.socialIntel.signalLocalHashtags',
  COLLABORATIONS: 'marketing.socialIntel.signalCollaborations',
  ENGAGEMENT: 'marketing.socialIntel.signalEngagement',
  POSTING: 'marketing.socialIntel.signalPosting',
  PUBLIC_CONTACT: 'marketing.socialIntel.signalPublicContact',
};

const STATUS_KEY: Record<string, string> = {
  FOUND: 'marketing.socialIntel.findingFound',
  REVIEW: 'marketing.socialIntel.findingReview',
  NOT_FOUND: 'marketing.socialIntel.findingNotFound',
};

/** The findings, signal by signal, with the posts each rests on (coloured as on a CRM lead's Quality Score tab). */
export default function FindingsList({ findings }: Readonly<{ findings: SocialIntelligence['findings'] }>) {
  const { t } = useTranslation();
  if (findings.length === 0) return null;
  return (
    <Stack spacing={1} data-testid="social-intel-findings">
      <Typography component="h3" variant="subtitle1" sx={{ fontWeight: 700 }}>
        {t('marketing.socialIntel.findingsTitle')}
      </Typography>
      <Stack component="ul" spacing={1} sx={{ m: 0, p: 0, listStyle: 'none' }}>
        {findings.map((finding) => (
          <Stack component="li" key={finding.signal} spacing={0.25} data-testid={`social-intel-finding-${finding.signal}`}>
            <Stack direction="row" spacing={1} sx={{ alignItems: 'center' }}>
              <Typography variant="body2" sx={{ fontWeight: 600 }}>
                {t(SIGNAL_KEY[finding.signal] ?? 'marketing.socialIntel.signalProfile')}
              </Typography>
              <Chip size="small" color={CRM_FINDING_STATUS_TONE[finding.status] ?? 'default'} label={t(STATUS_KEY[finding.status] ?? 'marketing.socialIntel.findingNotFound')} />
            </Stack>
            <Typography variant="body2">{finding.summary}</Typography>
            {finding.source_urls.length > 0 && (
              <Stack direction="row" spacing={1.5} useFlexGap sx={{ flexWrap: 'wrap' }}>
                {finding.source_urls.map((url) => (
                  <Link key={url} href={url} target="_blank" rel="noreferrer" variant="caption">
                    {url}
                  </Link>
                ))}
              </Stack>
            )}
          </Stack>
        ))}
      </Stack>
    </Stack>
  );
}
