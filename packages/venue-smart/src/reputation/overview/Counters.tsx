import { Stack, Typography } from '@mui/material';
import { onPhone } from '../../common/phone';
import Figure from '../../insights/Figure';
import { useReputationCopy } from '../copy';
import type { Dashboard } from '../reputation.documents';
import Panel from '../Panel';
import BarRow from './BarRow';

interface Props {
  links: Dashboard['links'];
  complaints: Dashboard['feedback']['complaints'];
}

/** What the review QRs did (a Google click is someone opening Google's page, not a posted review), by placement, and the complaints. */
export default function Counters({ links, complaints }: Readonly<Props>) {
  const { t } = useReputationCopy();
  const most = Math.max(0, ...links.sources.map((source) => source.scans));
  return (
    <Stack spacing={2}>
      <Stack direction="row" sx={[{ flexWrap: 'wrap', gap: 1 }, onPhone({ '& > *': { flex: '1 1 0', textAlign: 'center' } })]}>
        <Figure testId="reputation-scans" label={t('venueReputation.overview.scans')} value={links.scans} />
        <Figure testId="reputation-google-clicks" label={t('venueReputation.overview.googleClicks')} value={links.google_clicks} />
        <Figure testId="reputation-feedback-clicks" label={t('venueReputation.overview.feedbackClicks')} value={links.feedback_clicks} />
        <Figure testId="reputation-complaints-open" label={t('venueReputation.overview.complaintsOpen')} value={complaints.open} />
        <Figure testId="reputation-complaints-progress" label={t('venueReputation.overview.complaintsInProgress')} value={complaints.in_progress} />
        <Figure testId="reputation-complaints-resolved" label={t('venueReputation.overview.complaintsResolved')} value={complaints.resolved} />
      </Stack>
      <Typography variant="caption" sx={{ color: 'text.secondary' }}>
        {t('venueReputation.overview.googleClicksHint')}
      </Typography>
      <Panel title={t('venueReputation.overview.bySource')} testId="reputation-by-source">
        {links.sources.map((source) => (
          <BarRow
            key={source.source}
            testId={`reputation-source-${source.source}`}
            label={t(`venueReputation.links.sources.${source.source}`)}
            value={source.scans}
            max={most}
            caption={String(source.scans)}
          />
        ))}
      </Panel>
    </Stack>
  );
}
