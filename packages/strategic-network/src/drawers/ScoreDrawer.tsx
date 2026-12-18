import { Divider, Link, Stack, Typography } from '@mui/material';
import { useMutation, useQuery } from '@apollo/client/react';
import { DuncitButton } from '@duncit/buttons';
import { notifySuccess } from '@duncit/dialogs';
import { DetailsDrawer, QueryGuard } from '@duncit/ui';
import { strategicWebUrl } from '@duncit/utils';
import { attempt } from '../attempt';
import { useTranslation } from '../i18n';
import { CALCULATE_STRATEGIC_COMPATIBILITY, STRATEGIC_SCORE_EVIDENCE } from '../queries';
import type { ScoreEvidence } from '../types';
import ScoreBreakdown from './ScoreBreakdown';

/** What public pages said, in their own words, each with its page. */
function Proofs({ evidence }: Readonly<{ evidence: ScoreEvidence['evidence'] }>) {
  const { t } = useTranslation();
  return (
    <Stack component="section" spacing={1} aria-label={t('strategic.scores.proofs')}>
      <Typography variant="subtitle2" component="h3">
        {t('strategic.scores.proofs')}
      </Typography>
      {evidence.length === 0 ? <Typography variant="body2">{t('strategic.scores.noProofs')}</Typography> : null}
      <Stack component="ul" spacing={1} sx={{ listStyle: 'none', m: 0, p: 0 }}>
        {evidence.map((fact) => {
          const page = strategicWebUrl(fact.source_url);
          return (
            <li key={`${fact.field}|${fact.value}|${fact.source_url}`}>
              <Typography variant="body2">{`${fact.field.replaceAll('_', ' ')}: ${fact.value}`}</Typography>
              {fact.quote ? (
                <Typography variant="caption" component="blockquote" sx={{ m: 0, color: 'text.secondary' }}>
                  {`“${fact.quote}”`}
                </Typography>
              ) : null}
              {page ? (
                <Link href={page} target="_blank" rel="noopener noreferrer" variant="caption">
                  {t('strategic.scores.openPage')}
                </Link>
              ) : null}
            </li>
          );
        })}
      </Stack>
    </Stack>
  );
}

interface Props {
  anchorId: string;
  targetId: string;
  onClose: () => void;
  onChanged: () => void;
}

/** Both directions of one pair, every point explained, and the pages behind it. */
export default function ScoreDrawer({ anchorId, targetId, onClose, onChanged }: Readonly<Props>) {
  const { t } = useTranslation();
  const variables = { anchor_id: anchorId, target_id: targetId };
  const { data, loading, error, refetch } = useQuery<{ strategicScoreEvidence: ScoreEvidence }>(STRATEGIC_SCORE_EVIDENCE, { variables, fetchPolicy: 'cache-and-network' });
  const [calculate] = useMutation(CALCULATE_STRATEGIC_COMPATIBILITY);
  const pair = data?.strategicScoreEvidence;

  const again = () =>
    attempt(async () => {
      await calculate({ variables });
      await refetch();
      notifySuccess(t('strategic.scores.recalculated'));
      onChanged();
    });

  return (
    <DetailsDrawer open title={t('strategic.scores.title')} subtitle={pair?.target.name} closeLabel={t('strategic.close')} onClose={onClose}>
      <QueryGuard loading={loading && !pair} error={pair ? undefined : error}>
        {pair ? (
          <Stack spacing={2.5}>
            <Typography variant="body2" sx={{ color: 'text.secondary' }}>
              {t('strategic.scores.qualityHint')}
            </Typography>
            <ScoreBreakdown title={t('strategic.scores.forward', { vars: { target: pair.target.name, anchor: pair.anchor.name } })} compatibility={pair.forward} />
            <Divider />
            <ScoreBreakdown title={t('strategic.scores.backward', { vars: { target: pair.target.name, anchor: pair.anchor.name } })} compatibility={pair.backward} />
            <DuncitButton variant="outlined" onClick={again} data-testid="strategic-rescore">
              {t('strategic.scores.recalculate')}
            </DuncitButton>
            <Divider />
            <Proofs evidence={pair.evidence} />
          </Stack>
        ) : null}
      </QueryGuard>
    </DetailsDrawer>
  );
}
