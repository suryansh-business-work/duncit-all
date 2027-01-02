import { Box, Card, CardContent, Stack, Typography } from '@mui/material';
import { useTranslation } from '../../i18n/useTranslation';
import SectionHeader from '../SectionHeader';
import { StudioPodsBody, type RowActions } from './StudioPodsBody';
import StudioPodsFigures from './StudioPodsFigures';
import type { StudioPod, StudioPodSummary } from './types';

interface Props extends RowActions {
  title: string;
  /** Still accepted from the studios, no longer drawn: the title says it. */
  subtitle: string;
  /** Already-translated word for what the figures cover — Venues or Clubs. */
  scopeLabel: string;
  emptyText: string;
  pods: readonly StudioPod[];
  summary: StudioPodSummary;
  loading: boolean;
  failed: boolean;
  onRetry: () => void;
  /** Test id root for the section and every id derived from it. */
  sectionId?: string;
  /** Each pod in its own card, with no card around the section. */
  carded?: boolean;
}

/**
 * The pods section BOTH partner studios render (rule 34/40): the figures strip
 * and the row list over one shared pod shape. Venue Studio and Club Studio pass
 * different copy — never a different layout, and never different arithmetic.
 */
export default function StudioPodsSection({
  title,
  scopeLabel,
  emptyText,
  pods,
  summary,
  loading,
  failed,
  onRetry,
  onOpenPod,
  onCancelPod,
  onRequestChange,
  requestChangeLabel,
  onChat,
  sectionId = 'studio-pods',
  carded,
}: Readonly<Props>) {
  const { t } = useTranslation();
  // The summary counts every pod in scope while the list is capped, so this is
  // exact — the old `pods.length >= CAP` also fired on a scope of exactly 500
  // where nothing was truncated. Native uses the same test.
  const capped = summary.total > pods.length;

  const content = (
    <Stack spacing={1.5}>
      <SectionHeader testId={`${sectionId}-header`} title={title} />

      {/* Hidden while the first load runs: a strip reading "Total 0 /
          None scheduled" under a spinner states something false. Native
          already withheld it. */}
      {!loading && (
        <StudioPodsFigures summary={summary} scopeLabel={scopeLabel} testId={`${sectionId}-figures`} />
      )}

      {capped && (
        <Typography data-testid={`${sectionId}-capped`} variant="caption" sx={{
          color: "text.secondary"
        }}>
          {t('mweb.studioPods.showingLatest', { vars: { pods: pods.length } })}
        </Typography>
      )}

      <StudioPodsBody
        loading={loading}
        failed={failed}
        pods={pods}
        emptyText={emptyText}
        currencySymbol={summary.currency_symbol}
        onRetry={onRetry}
        onOpenPod={onOpenPod}
        onCancelPod={onCancelPod}
        onRequestChange={onRequestChange}
        requestChangeLabel={requestChangeLabel}
        onChat={onChat}
        sectionId={sectionId}
        carded={carded}
      />
    </Stack>
  );

  // A card per pod: the section itself has none (native twin does the same).
  if (carded) return <Box data-testid={sectionId}>{content}</Box>;
  return (
    <Card data-testid={sectionId}>
      <CardContent sx={{ p: 2, '&:last-child': { pb: 2 } }}>{content}</CardContent>
    </Card>
  );
}
