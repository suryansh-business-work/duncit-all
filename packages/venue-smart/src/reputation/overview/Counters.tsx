import { Stack, Typography } from '@mui/material';
import { reportFiguresSx, useIsPhone } from '../../common/phone';
import Figure from '../../insights/Figure';
import { useReputationCopy } from '../copy';
import type { Dashboard } from '../reputation.documents';
import Panel from '../Panel';
import BarRow from './BarRow';

interface Props {
  links: Dashboard['links'];
  complaints: Dashboard['feedback']['complaints'];
}

/**
 * What the review QRs did (a Google click is someone opening Google's page, not
 * a posted review), by placement, and the complaints. At phone width the QR
 * figures and the complaints are two cards, as in the app.
 */
export default function Counters({ links, complaints }: Readonly<Props>) {
  const { t } = useReputationCopy();
  const phone = useIsPhone();
  const most = Math.max(0, ...links.sources.map((source) => source.scans));
  const scanFigures = (
    <>
      <Figure testId="reputation-scans" label={t('venueReputation.overview.scans')} value={links.scans} />
      <Figure testId="reputation-google-clicks" label={t('venueReputation.overview.googleClicks')} value={links.google_clicks} />
      <Figure testId="reputation-feedback-clicks" label={t('venueReputation.overview.feedbackClicks')} value={links.feedback_clicks} />
    </>
  );
  const complaintFigures = (
    <>
      <Figure testId="reputation-complaints-open" label={t('venueReputation.overview.complaintsOpen')} value={complaints.open} />
      <Figure testId="reputation-complaints-progress" label={t('venueReputation.overview.complaintsInProgress')} value={complaints.in_progress} />
      <Figure testId="reputation-complaints-resolved" label={t('venueReputation.overview.complaintsResolved')} value={complaints.resolved} />
    </>
  );
  const clicksHint = (
    <Typography variant="caption" sx={{ color: 'text.secondary' }}>
      {t('venueReputation.overview.googleClicksHint')}
    </Typography>
  );
  return (
    <Stack spacing={2}>
      {phone ? (
        <>
          <Panel title={t('venueReputation.overview.scans')} testId="reputation-scan-card">
            <Stack direction="row" sx={[{ gap: 1 }, reportFiguresSx]}>
              {scanFigures}
            </Stack>
            {clicksHint}
          </Panel>
          <Panel title={t('venueReputation.overview.complaintsOpen')} testId="reputation-complaint-card">
            <Stack direction="row" sx={[{ gap: 1 }, reportFiguresSx]}>
              {complaintFigures}
            </Stack>
          </Panel>
        </>
      ) : (
        <>
          <Stack direction="row" sx={{ flexWrap: 'wrap', gap: 1 }}>
            {scanFigures}
            {complaintFigures}
          </Stack>
          {clicksHint}
        </>
      )}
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
