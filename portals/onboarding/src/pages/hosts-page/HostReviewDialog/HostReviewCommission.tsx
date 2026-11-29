import { useRef, useState, type KeyboardEvent } from 'react';
import { InputAdornment, Paper, Stack, TextField, Typography } from '@mui/material';
import { useTranslation } from '@duncit/app-settings';
import { fireAndForget, logs } from '@duncit/logs';
import type { VenuePricingInclusion } from '@duncit/utils';
import PricingInclusionLine from '../../../components/PricingInclusionLine';

interface Props {
  /** The host's stored override. 0 means "no override — inherit the default". */
  value: number;
  /** The host's venue-offer pricing switches, shown read-only (the Hosts console edits them). */
  pricing?: Partial<VenuePricingInclusion> | null;
  /** Finance → Default Deductions, the % settlement applies without an override. */
  defaultPct: number;
  saving: boolean;
  /** Resolves true once persisted, false when the save failed. Never rejects —
   * the container turns every error into an inline alert plus a toast. */
  onSave: (pct: number) => Promise<boolean>;
}

const isValidPct = (text: string) => {
  const n = Number(text);
  return text.trim() !== '' && Number.isFinite(n) && n >= 0 && n <= 100;
};

/**
 * Duncit's commission on this host's payouts, seeded from the finance default
 * and saved on blur.
 *
 * There is no Save button by design: the field starts at the global default, so
 * an untouched field must NOT write anything — writing the default as a
 * per-host override would silently pin this host to today's number and cut them
 * out of any future change in Finance → Default Deductions. Hence the blur only
 * fires when the text actually differs from what is persisted.
 *
 * Seeded once at mount; the parent keys this component per host, so switching
 * hosts remounts it. That is what stops a saved 0 from snapping back to the
 * default the instant the parent merges the new value.
 */
export default function HostReviewCommission({ value, pricing, defaultPct, saving, onSave }: Readonly<Props>) {
  const { t } = useTranslation();
  const [text, setText] = useState(() => String(value > 0 ? value : defaultPct));
  const savedRef = useRef(text);
  const valid = isValidPct(text);

  const commit = () => {
    if (!valid || text === savedRef.current) return;
    const attempted = text;
    // onSave never rejects — the container turns every failure into `false`
    // plus an inline alert; a rejection anyway is logged, not dropped. On failure
    // savedRef is left alone, which is what makes the next blur retry.
    fireAndForget(
      onSave(Number(attempted)).then((ok) => {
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
    ? `Finance default is ${defaultPct}%. Set 0 to always follow it.`
    : 'Enter a number between 0 and 100.';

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
        The commission Duncit takes from this host&apos;s payouts. Defaults to the{' '}
        {defaultPct}% set in Finance → Default Deductions; override it here and it saves when you
        leave the field.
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
          onChange={(e) => setText(e.target.value)}
          onBlur={commit}
          onKeyDown={onKeyDown}
          disabled={saving}
          error={!valid}
          helperText={helperText}
          sx={{ maxWidth: 260 }}
          slotProps={{
            input: { endAdornment: <InputAdornment position="end">%</InputAdornment> },
            htmlInput: { min: 0, max: 100, step: 1, 'aria-label': 'Host commission percentage' }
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
