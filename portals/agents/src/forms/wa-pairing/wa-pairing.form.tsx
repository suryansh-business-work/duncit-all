import { WaPairingForm as SharedWaPairingForm } from '@duncit/forms';
import { useTranslation } from '@duncit/app-settings';
import type { WaPairingFormProps } from './wa-pairing.types';

/** Linking an OpenWA bot number with a code instead of the QR — the CRM's shared form, in the Agents portal's words. */
export default function WaPairingForm(props: Readonly<WaPairingFormProps>) {
  const { t } = useTranslation();
  return <SharedWaPairingForm t={t} {...props} />;
}
