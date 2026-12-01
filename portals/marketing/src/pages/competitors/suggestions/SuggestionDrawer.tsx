import { Chip, Divider, Stack, Typography } from '@mui/material';
import { DetailsDrawer, StatusChip } from '@duncit/ui';
import { useTranslation } from '@duncit/app-settings';
import { EvidenceList, Line } from '../bits';
import { AREA_LABEL, IMPACT_COLORS, LEVEL_LABEL, SUGGESTION_COLORS, SUGGESTION_LABEL } from '../copy';
import WorkForm from '../suggestion-work-form';
import type { Suggestion } from '../types';

interface Props {
  /** Null keeps the drawer closed. */
  suggestion: Suggestion | null;
  busy: boolean;
  onClose: () => void;
  onSave: (id: string, input: Record<string, unknown>) => Promise<boolean>;
}

/** One action item: what to do, why, what it rests on, and who does it by when. */
export default function SuggestionDrawer({ suggestion, busy, onClose, onSave }: Readonly<Props>) {
  const { t } = useTranslation();
  return (
    <DetailsDrawer open={suggestion !== null} title={suggestion?.title ?? ''} subtitle={suggestion?.business_name} closeLabel={t('marketing.competitors.close')} onClose={onClose}>
      {suggestion && (
        <Stack spacing={2} data-testid="suggestion-drawer">
          <Stack direction="row" spacing={0.5} useFlexGap sx={{ flexWrap: 'wrap' }}>
            <StatusChip status={suggestion.status} colorMap={SUGGESTION_COLORS} label={t(SUGGESTION_LABEL[suggestion.status])} />
            <Chip size="small" variant="outlined" label={t(AREA_LABEL[suggestion.area])} />
            <StatusChip status={suggestion.impact} colorMap={IMPACT_COLORS} label={t('marketing.competitors.impactIs', { vars: { level: t(LEVEL_LABEL[suggestion.impact]) } })} />
            <Chip size="small" variant="outlined" label={t('marketing.competitors.effortIs', { vars: { level: t(LEVEL_LABEL[suggestion.effort]) } })} />
          </Stack>
          {suggestion.detail && (
            <Typography variant="body1" sx={{ whiteSpace: 'pre-line' }}>
              {suggestion.detail}
            </Typography>
          )}
          <Line title={t('marketing.competitors.suggestions.why')} text={suggestion.why} />
          <Line title={t('marketing.competitors.competitors')} text={suggestion.competitor_names.join(', ')} />
          <EvidenceList evidence={suggestion.evidence} />
          {suggestion.origin === 'FOUND' && (
            <Typography variant="caption" sx={{ color: 'text.secondary' }}>
              {t('marketing.competitors.suggestions.byAi', { vars: { count: String(suggestion.times_suggested) } })}
            </Typography>
          )}
          <Divider />
          <WorkForm key={suggestion.id} suggestion={suggestion} busy={busy} onSubmit={(input) => onSave(suggestion.id, input)} />
        </Stack>
      )}
    </DetailsDrawer>
  );
}
