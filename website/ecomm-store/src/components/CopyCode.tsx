import ContentCopyRoundedIcon from '@mui/icons-material/ContentCopyRounded';
import { DuncitButton } from '@duncit/buttons';
import { notify, notifySuccess } from '@duncit/dialogs';

import { useStoreT } from '../i18n';

/** A coupon code that copies itself when pressed. */
export function CopyCode({ code }: Readonly<{ code: string }>) {
  const { t } = useStoreT();
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(code);
      notifySuccess(t('ecommStore.combos.copied'));
    } catch {
      // No clipboard here (an old or locked-down browser): the code stays on screen to type.
      notify(t('ecommStore.combos.copyFailed', { vars: { code } }));
    }
  };
  return (
    <DuncitButton variant="outlined" endIcon={<ContentCopyRoundedIcon />} onClick={copy} aria-label={t('ecommStore.combos.copyNamed', { vars: { code } })} sx={{ fontWeight: 700, letterSpacing: '0.04em' }}>
      {code}
    </DuncitButton>
  );
}
