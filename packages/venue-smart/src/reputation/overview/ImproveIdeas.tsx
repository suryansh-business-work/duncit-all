import { useState } from 'react';
import { useMutation } from '@apollo/client/react';
import { Alert, Typography } from '@mui/material';
import AutoAwesomeIcon from '@mui/icons-material/AutoAwesomeOutlined';
import { useDateFormat } from '@duncit/app-settings';
import { DuncitButton } from '@duncit/buttons';
import { useSmartAction } from '../../common/useSmartAction';
import { useReputationCopy } from '../copy';
import { SUGGEST_IMPROVEMENTS, type AiText } from '../reputation.documents';
import Panel from '../Panel';

interface Props {
  venueId: string;
  /** The last suggestion the server saved, shown until a new one is asked for. */
  saved: AiText | null;
}

/** AI improvement ideas from the last 90 days of Duncit feedback; the same feedback answers from the saved result. */
export default function ImproveIdeas({ venueId, saved }: Readonly<Props>) {
  const { t } = useReputationCopy();
  const { formatDate } = useDateFormat({ timeZoneAware: true });
  const [suggest] = useMutation(SUGGEST_IMPROVEMENTS);
  const action = useSmartAction(t, 'venueReputation.common.failed', 'reputation.improvements');
  const [idea, setIdea] = useState<AiText | null>(saved);
  const ask = async () => {
    const answer = await action.run(async () => (await suggest({ variables: { venue_id: venueId } })).data?.suggestVenueImprovements);
    if (answer) setIdea(answer);
  };
  return (
    <Panel title={t('venueReputation.overview.ideas')} testId="reputation-ideas">
      {idea ? (
        <Typography variant="body2" sx={{ whiteSpace: 'pre-line' }} data-testid="reputation-ideas-text">
          {idea.text}
        </Typography>
      ) : null}
      {idea?.at ? (
        <Typography variant="caption" sx={{ color: 'text.secondary' }} data-testid="reputation-ideas-at">
          {t('venueReputation.overview.ideasCached', { vars: { date: formatDate(idea.at) } })}
        </Typography>
      ) : null}
      <Typography variant="caption" sx={{ color: 'text.secondary' }}>
        {t('venueReputation.overview.aiNote')}
      </Typography>
      <DuncitButton variant="outlined" startIcon={<AutoAwesomeIcon />} disabled={action.busy} onClick={ask} sx={{ alignSelf: 'flex-start' }} data-testid="reputation-ideas-ask">
        {t('venueReputation.overview.ideasButton')}
      </DuncitButton>
      {action.error ? (
        <Alert severity="error" role="alert" data-testid="reputation-ideas-error">
          {action.error}
        </Alert>
      ) : null}
    </Panel>
  );
}
