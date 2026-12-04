import { useState } from 'react';
import { useEnvTestMutation } from './useEnvTestMutation';
import { Stack, TextField, Typography } from '@mui/material';
import CallIcon from '@mui/icons-material/Call';
import { DuncitButton } from '@duncit/buttons';
import { TEST_ENV_TWILIO, TEST_ENV_VOBIZ, type EnvEntry, type RichTestResult } from '../queries';
import { PHONE_RE } from '../env-entry/env-entry.types';
import ResultAlert from './ResultAlert';
import { useConfirm } from '@duncit/dialogs';
import { parseApiError } from '@duncit/utils';
import { useTranslation } from '@duncit/app-settings';

/** The answer of either call test, keyed by the mutation that ran. */
type CallTestData = Partial<Record<'testEnvTwilioCall' | 'testEnvVobizCall', RichTestResult | null>>;

/** Digits-only extension dialed after the call connects (optional). */
const EXT_RE = /^\d{1,6}$/;

/** Call tester for a Twilio or Vobiz entry — places a REAL call after confirm. */
export default function CallTestPanel({ entry }: Readonly<{ entry: EnvEntry }>) {
  const { t } = useTranslation();
  const confirm = useConfirm();
  const [to, setTo] = useState('');
  const [ext, setExt] = useState('');
  const [result, setResult] = useState<RichTestResult | null>(null);
  const vobiz = entry.category === 'VOBIZ';
  const [run, { loading }] = useEnvTestMutation<CallTestData>(vobiz ? TEST_ENV_VOBIZ : TEST_ENV_TWILIO);
  const resultKey: keyof CallTestData = vobiz ? 'testEnvVobizCall' : 'testEnvTwilioCall';

  const trimmedTo = to.trim();
  const phoneValid = PHONE_RE.test(trimmedTo);
  const phoneError = trimmedTo.length > 0 && !phoneValid;
  const trimmedExt = ext.trim();
  const extValid = trimmedExt === '' || EXT_RE.test(trimmedExt);
  const target = trimmedExt ? `${trimmedTo},${trimmedExt}` : trimmedTo;

  const call = async () => {
    const ok = await confirm({
      title: t('tech.environment.placeARealCall'),
      message: `This will place an actual billable phone call to ${target} via ${entry.name}.`,
      confirmLabel: t('tech.environment.callNow'),
      destructive: true,
    });
    if (!ok) return;
    setResult(null);
    try {
      const res = await run({ variables: { id: entry.id, to: target } });
      setResult(res.data?.[resultKey] ?? null);
    } catch (err) {
      setResult({ ok: false, message: parseApiError(err) });
    }
  };

  return (
    <Stack spacing={1.5}>
      <Typography variant="body2" sx={{
        color: "text.secondary"
      }}>
        {t('tech.environment.callTestHint', { vars: { name: entry.name } })}
      </Typography>
      <TextField
        label={t('tech.environment.numberToCall')}
        value={to}
        onChange={(e) => setTo(e.target.value)}
        placeholder="+14155552671"
        error={phoneError}
        helperText={phoneError ? 'Enter a valid E.164 number with country code, e.g. +14155552671' : 'Include the country code (e.g. +91, +1)'}
        fullWidth
        autoComplete="off"
        slotProps={{
          htmlInput: { autoComplete: 'off', inputMode: 'tel', 'data-1p-ignore': true, 'data-lpignore': true }
        }}
      />
      <TextField
        label={t('tech.environment.extensionOptional')}
        value={ext}
        onChange={(e) => setExt(e.target.value)}
        placeholder={t('tech.environment.eG101')}
        error={!extValid}
        helperText={extValid ? 'Digits dialed after the call connects' : 'Extension must be 1–6 digits'}
        fullWidth
        autoComplete="off"
        slotProps={{
          htmlInput: { autoComplete: 'off', inputMode: 'numeric', 'data-1p-ignore': true, 'data-lpignore': true }
        }}
      />
      <DuncitButton
        startIcon={<CallIcon />}
        variant="contained"
        color="warning"
        onClick={call}
        disabled={loading || !phoneValid || !extValid}
      >
        {loading ? 'Calling…' : 'Place test call'}
      </DuncitButton>
      <ResultAlert result={result} />
    </Stack>
  );
}
