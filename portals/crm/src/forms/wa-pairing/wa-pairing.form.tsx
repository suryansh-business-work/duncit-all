import { WaPairingForm as SharedWaPairingForm } from '@duncit/forms';
import { useTranslation } from '@duncit/shell';
import type { WaPairingFormProps } from './wa-pairing.types';

/** The number of the phone to link, for a code to type on it instead of scanning the QR — the shared form, in the CRM's words. */
export default function WaPairingForm(props: Readonly<WaPairingFormProps>) {
  const { t } = useTranslation();
  return <SharedWaPairingForm t={t} {...props} />;
}
