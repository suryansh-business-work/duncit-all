import { Alert, Card, CardContent, CircularProgress, Divider, Stack, Typography } from '@mui/material';
import { DuncitButton } from '@duncit/buttons';
import { useTranslation } from '../../i18n/useTranslation';
import SectionHeader from '../SectionHeader';
import StudioPodRow from './StudioPodRow';
import StudioPodsFigures from './StudioPodsFigures';
import type { StudioPod, StudioPodSummary } from './types';
import { RISE_CHILDREN_SX } from '../motion/riseChildren';

/** Per-row hooks a studio may add; Club Studio passes neither. */
interface RowActions {
  /** Tapping a row — Venue Studio opens the pod's detail sheet. */
  onOpenPod?: (pod: StudioPod) => void;
  /** "Cancel pod" behind the row's overflow menu — Venue Studio only. */
  onCancelPod?: (pod: StudioPod) => void;
  /**
   * "Request Change …" behind the same menu. Both studios pass it — a venue
   * owner asks for a different venue, a club admin for a different club admin —
   * so the LABEL comes from the caller rather than being decided here.
   */
  onRequestChange?: (pod: StudioPod) => void;
  requestChangeLabel?: string;
  /** "Chat with host" behind the same menu — Venue Studio only. */
  onChat?: (pod: StudioPod) => void;
}

export interface StudioPodsBodyProps extends RowActions {
  loading: boolean;
  failed: boolean;
  pods: readonly StudioPod[];
  emptyText: string;
  currencySymbol: string;
  onRetry: () => void;
  sectionId: string;
}

/** Loading / error / empty / list — hoisted so it is not redefined per render.
 * Exported for a page that lists a slice of the pods without the figures (the
 * phase tabs of "Pods at Your Venue"). */
export function StudioPodsBody({
  loading,
  failed,
  pods,
  emptyText,
  currencySymbol,
  onRetry,
  onOpenPod,
  onCancelPod,
  onRequestChange,
  requestChangeLabel,
  onChat,
  sectionId,
}: Readonly<StudioPodsBodyProps>) {
  const { t } = useTranslation();
  if (loading) {
    return (
      <Stack
        data-testid={`${sectionId}-loading`}
        sx={{
          alignItems: "center",
          py: 3
        }}>
        <CircularProgress aria-label={t('mweb.a11y.loading')} size={22} />
      </Stack>
    );
  }
  if (failed) {
    return (
      <Alert
        data-testid={`${sectionId}-error`}
        severity="error"
        action={
          <DuncitButton data-testid={`${sectionId}-retry`} color="inherit" size="small" onClick={onRetry}>
            {t('mweb.studioPods.retry')}
          </DuncitButton>
        }
      >
        {t('mweb.studioPods.error')}
      </Alert>
    );
  }
  if (pods.length === 0) {
    return (
      <Typography data-testid={`${sectionId}-empty`} variant="body2" sx={{
        color: "text.secondary"
      }}>
        {emptyText}
      </Typography>
    );
  }
  return (
    <Stack divider={<Divider flexItem />} sx={RISE_CHILDREN_SX}>
      {pods.map((pod) => (
        <StudioPodRow
          key={pod.id}
          pod={pod}
          currencySymbol={currencySymbol}
          onOpen={onOpenPod}
          onCancel={onCancelPod}
          onRequestChange={onRequestChange}
          requestChangeLabel={requestChangeLabel}
          onChat={onChat}
          testId={`${sectionId}-row-${pod.id}`}
        />
      ))}
    </Stack>
  );
}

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
}: Readonly<Props>) {
  const { t } = useTranslation();
  // The summary counts every pod in scope while the list is capped, so this is
  // exact — the old `pods.length >= CAP` also fired on a scope of exactly 500
  // where nothing was truncated. Native uses the same test.
  const capped = summary.total > pods.length;

  return (
    <Card data-testid={sectionId}>
      <CardContent sx={{ p: 2, '&:last-child': { pb: 2 } }}>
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
          />
        </Stack>
      </CardContent>
    </Card>
  );
}
