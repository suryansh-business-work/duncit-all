import { Card, CardContent, Skeleton, Stack, Typography } from '@mui/material';
import CloseIcon from '@mui/icons-material/Close';
import { useMutation, useQuery } from '@apollo/client/react';
import { DuncitButton, DuncitIconButton } from '@duncit/buttons';
import { notify } from '@duncit/dialogs';
import { QueryGuard } from '@duncit/ui';
import { strategicDistanceText, strategicPlaceText, strategicRouteText } from '@duncit/utils';
import { answerOf, attempt } from '../attempt';
import FactList from '../FactList';
import { useTranslation } from '../i18n';
import LinkButton from '../LinkButton';
import { REFRESH_STRATEGIC_ROUTE, STRATEGIC_SCORE_EVIDENCE } from '../queries';
import { CrmStatusChip, ScoreChip, TypeChip } from '../StrategicChips';
import type { Route, ScoreEvidence } from '../types';

interface Props {
  anchorId: string;
  targetId: string;
  onContact: (id: string) => void;
  onScores: (id: string) => void;
  /** Absent where the centre cannot change. */
  onAnchor?: (id: string) => void;
  onClear: () => void;
}

/** The partner picked on the map or in the table: how far, how long, how well it fits, and what to do next. */
export default function SelectedCard({ anchorId, targetId, onContact, onScores, onAnchor, onClear }: Readonly<Props>) {
  const { t } = useTranslation();
  const { data, loading, error, refetch } = useQuery<{ strategicScoreEvidence: ScoreEvidence }>(STRATEGIC_SCORE_EVIDENCE, {
    variables: { anchor_id: anchorId, target_id: targetId },
    fetchPolicy: 'cache-and-network',
  });
  const [measure] = useMutation<{ refreshStrategicRoute: { walking?: Route | null; driving?: Route | null; notes: string[] } }>(REFRESH_STRATEGIC_ROUTE);

  const route = () =>
    attempt(async () => {
      const { refreshStrategicRoute } = answerOf(await measure({ variables: { anchor_id: anchorId, target_id: targetId } }));
      if (!refreshStrategicRoute.driving) notify(t('strategic.selected.routeFailed', { vars: { reason: refreshStrategicRoute.notes.join(' ') || t('strategic.notKnown') } }), 'warning');
      await refetch();
    });

  const pair = data?.strategicScoreEvidence;
  return (
    <Card variant="outlined" component="section" aria-label={t('strategic.selected.heading')} data-testid="strategic-selected">
      <CardContent>
        <Stack direction="row" spacing={1} sx={{ justifyContent: 'space-between', alignItems: 'flex-start' }}>
          <Typography variant="overline" component="p">
            {t('strategic.selected.heading')}
          </Typography>
          <DuncitIconButton size="small" aria-label={t('strategic.selected.clear')} onClick={onClear}>
            <CloseIcon fontSize="small" />
          </DuncitIconButton>
        </Stack>
        <QueryGuard loading={loading && !pair} error={pair ? undefined : error} skeleton={<Skeleton variant="rounded" sx={{ height: (theme) => theme.spacing(20) }} />}>
          {pair ? (
            <Stack spacing={1.5}>
              <Typography variant="subtitle1" component="h3">
                {pair.target.name}
              </Typography>
              <Stack direction="row" sx={{ flexWrap: 'wrap', gap: 1 }}>
                <TypeChip type={pair.target.entity_type} />
                <CrmStatusChip status={pair.target.crm_status} />
                <ScoreChip label={t('strategic.anchor.quality')} score={pair.target.quality_score} />
                <ScoreChip label={t('strategic.anchor.compatibility')} score={pair.forward?.score} />
              </Stack>
              <FactList
                facts={[
                  { label: t('strategic.contact.address'), value: pair.target.address || strategicPlaceText(pair.target) || t('strategic.notKnown') },
                  { label: t('strategic.selected.straight'), value: strategicDistanceText(t, pair.distance_km, pair.distance_approximate) },
                  { label: t('strategic.selected.driving'), value: strategicRouteText(t, pair.driving) },
                  { label: t('strategic.selected.walking'), value: strategicRouteText(t, pair.walking) },
                ]}
              />
              {pair.matching_topics.length > 0 ? <Typography variant="body2">{t('strategic.selected.sharedInterests', { vars: { topics: pair.matching_topics.join(', ') } })}</Typography> : null}
              <Stack direction="row" sx={{ flexWrap: 'wrap', gap: 1 }}>
                <DuncitButton size="small" variant="contained" onClick={() => onContact(targetId)} data-testid="strategic-selected-contact">
                  {t('strategic.results.viewContact')}
                </DuncitButton>
                <DuncitButton size="small" onClick={() => onScores(targetId)} data-testid="strategic-selected-scores">
                  {t('strategic.results.scores')}
                </DuncitButton>
                <DuncitButton size="small" onClick={route} data-testid="strategic-selected-route">
                  {t('strategic.selected.getRoute')}
                </DuncitButton>
                <LinkButton href={pair.target.crm_url}>{t('strategic.anchor.openCrm')}</LinkButton>
                <LinkButton href={pair.target.directions_url}>{t('strategic.anchor.directions')}</LinkButton>
                {onAnchor ? (
                  <DuncitButton size="small" onClick={() => onAnchor(targetId)} data-testid="strategic-selected-anchor">
                    {t('strategic.results.makeAnchor')}
                  </DuncitButton>
                ) : null}
              </Stack>
            </Stack>
          ) : null}
        </QueryGuard>
      </CardContent>
    </Card>
  );
}
