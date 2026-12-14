import { useRef, useState, type KeyboardEvent } from 'react';
import { InputAdornment, Paper, Stack, TextField, Typography } from '@mui/material';
import { useTranslation } from '@duncit/app-settings';
import { fireAndForget, logs } from '@duncit/logs';
import type { VenuePricingInclusion } from '@duncit/utils';
import PricingInclusionLine from '../../../components/PricingInclusionLine';
import { commissionText, commissionValue, isCommissionText } from '@duncit/utils';

interface Props {
  /** The host's own commission; null when they follow the default. 0 is a real 0%. */
  value: number | null;
  /** The host's venue-offer pricing switches, shown read-only (the Hosts console edits them). */
  pricing?: Partial<VenuePricingInclusion> | null;
  /** Finance → Default Deductions, the % settlement applies without an override. */
  defaultPct: number;
  saving: boolean;
  /** Saves the typed percent, or null for an emptied field. Resolves true once
   * persisted, false when the save failed. Never rejects — the container turns
   * every error into an inline alert plus a toast. */
  onSave: (pct: number | null) => Promise<boolean>;
}

/**
 * Duncit's commission on this host's payouts, saved on blur. Optional: left
 * empty the host follows Finance → Default Deductions, and 0 is a real 0%.
 *
 * There is no Save button by design, so the blur only fires when the text
 * actually differs from what is persisted.
 *
 * Seeded once at mount; the parent keys this component per host, so switching
 * hosts remounts it.
 */
export default function HostReviewCommission({ value, pricing, defaultPct, saving, onSave }: Readonly<Props>) {
  const { t } = useTranslation();
  const [text, setText] = useState(() => commissionText(value));
  const savedRef = useRef(text);
  const valid = isCommissionText(text);

  const commit = () => {
    if (!valid || text === savedRef.current) return;
    const attempted = text;
    // onSave never rejects — the container turns every failure into `false`
    // plus an inline alert; a rejection anyway is logged, not dropped. On failure
    // savedRef is left alone, which is what makes the next blur retry.
    fireAndForget(
      onSave(commissionValue(attempted)).then((ok) => {
        if (ok) savedRef.current = attempted;
      }),
      logs.portal.onboarding,
      'HostReviewCommission',
      'save'
    );
  };

  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.key === 'Enter') commit();
  };

  const helperText = valid
    ? t('onboarding.hosts.commissionHint', { vars: { pct: defaultPct } })
    : t('onboarding.common.commissionRange');

  return (
    <Paper variant="outlined" sx={{ p: 1.5, borderRadius: 2 }} data-testid="review-host-commission">
      <Typography variant="subtitle2" component="h3" sx={{
        fontWeight: 800
      }}>
        Host commission
      </Typography>
      <Typography
        variant="caption"
        sx={{
          color: "text.secondary",
          display: "block"
        }}>
        The commission Duncit takes from this host&apos;s payouts. Override the Finance default
        here and it saves when you leave the field.
      </Typography>
      <Stack
        direction="row"
        spacing={1.5}
        sx={{
          alignItems: "center",
          mt: 1.5
        }}>
        <TextField
          label={t('onboarding.hosts.commissionFromHost')}
          type="number"
          size="small"
          value={text}
          placeholder={String(defaultPct)}
          onChange={(e) => setText(e.target.value)}
          onBlur={commit}
          onKeyDown={onKeyDown}
          disabled={saving}
          error={!valid}
          helperText={helperText}
          sx={{ maxWidth: 260 }}
          slotProps={{
            input: { endAdornment: <InputAdornment position="end">%</InputAdornment> },
            htmlInput: { min: 0, max: 100, step: 1, 'aria-label': 'Host commission percentage' },
            inputLabel: { shrink: true }
          }} />
        {saving && (
          <Typography variant="caption" role="status" data-testid="commission-saving" sx={{
            color: "text.secondary"
          }}>
            Saving…
          </Typography>
        )}
      </Stack>
      <PricingInclusionLine own={pricing} level="HOST" />
    </Paper>
  );
}
