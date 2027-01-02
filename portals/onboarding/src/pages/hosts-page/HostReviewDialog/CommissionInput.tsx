import { useRef, useState, type KeyboardEvent } from 'react';
import { InputAdornment, TextField } from '@mui/material';
import { useTranslation } from '@duncit/app-settings';
import { fireAndForget, logs } from '@duncit/logs';
import { commissionText, commissionValue, isCommissionText } from '@duncit/utils';

interface Props {
  label: string;
  ariaLabel: string;
  /** The stored percent; null when the host follows the default. 0 is a real 0%. */
  value: number | null;
  /** Finance's default, shown as the placeholder; null when none is set. */
  placeholderPct: number | null;
  /** The line under a valid field. */
  hint: string;
  saving: boolean;
  /** Saves the typed percent, or null for an emptied field. Resolves true once
   * persisted, false when the save failed. Never rejects. */
  onSave: (pct: number | null) => Promise<boolean>;
}

/**
 * One commission percent, saved on blur. There is no Save button by design, so
 * the blur only fires when the text differs from what is persisted. Seeded once
 * at mount; the parent keys it per host.
 */
export default function CommissionInput({ label, ariaLabel, value, placeholderPct, hint, saving, onSave }: Readonly<Props>) {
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

  return (
    <TextField
      label={label}
      type="number"
      size="small"
      value={text}
      placeholder={placeholderPct === null ? '' : String(placeholderPct)}
      onChange={(e) => setText(e.target.value)}
      onBlur={commit}
      onKeyDown={onKeyDown}
      disabled={saving}
      error={!valid}
      helperText={valid ? hint : t('onboarding.common.commissionRange')}
      sx={{ maxWidth: 260 }}
      slotProps={{
        input: { endAdornment: <InputAdornment position="end">%</InputAdornment> },
        htmlInput: { min: 0, max: 100, step: 1, 'aria-label': ariaLabel },
        inputLabel: { shrink: true }
      }} />
  );
}
