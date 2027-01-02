import { Alert, Card, CardContent, CircularProgress, Divider, Stack, Typography } from '@mui/material';
import { DuncitButton } from '@duncit/buttons';
import { useTranslation } from '../../i18n/useTranslation';
import StudioPodRow from './StudioPodRow';
import type { StudioPod } from './types';
import { RISE_CHILDREN_SX } from '../motion/riseChildren';

/** Per-row hooks a studio may add; Club Studio passes neither. */
export interface RowActions {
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
  /** Pods at Your Venue: each pod in a card of its own. */
  carded?: boolean;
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
  carded = false,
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
  const rows = pods.map((pod) => (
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
  ));
  if (carded) {
    return (
      <Stack spacing={1} sx={RISE_CHILDREN_SX}>
        {rows.map((row) => (
          <Card key={row.key} data-testid={`${sectionId}-card`}>
            <CardContent sx={{ px: 2, py: 0, '&:last-child': { pb: 0 } }}>{row}</CardContent>
          </Card>
        ))}
      </Stack>
    );
  }
  return (
    <Stack divider={<Divider flexItem />} sx={RISE_CHILDREN_SX}>
      {rows}
    </Stack>
  );
}
