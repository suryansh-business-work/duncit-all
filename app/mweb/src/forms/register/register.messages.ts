import { signupContactLines, type SignupContactStatus, type SignupStepperLabels } from '@duncit/utils';
import type { CardMessage } from '../../components/auth-ui/JoinedCard';
import type { Translate } from '../../i18n/fallback';

interface Input {
  t: Translate;
  labels: SignupStepperLabels;
  /** What the one box holds; both false while it is empty. */
  isPhone: boolean;
  isEmail: boolean;
  status: SignupContactStatus;
  errors: { name?: string; identifier?: string; password?: string };
}

/** The line about the number or address: a refusal, else what the server says. */
function identifierMessage({ t, labels, isPhone, status, errors }: Input): CardMessage {
  const id = 'identifier-message';
  const copy = isPhone ? labels.contactCopy.phone : labels.contactCopy.email;
  const lines = signupContactLines(status, copy);
  const error = errors.identifier ?? lines.error;
  if (error) return { id, text: error, tone: 'error' };
  if (status === 'CHECKING') return { id, text: copy.checking, tone: 'hint' };
  if (status === 'AVAILABLE') {
    const free = isPhone ? t('mweb.quickAuth.numberFree') : t('mweb.quickAuth.emailFree');
    return { id, text: free, tone: 'success' };
  }
  return { id, text: isPhone ? t('mweb.quickAuth.codeOnWhatsapp') : null, tone: 'hint' };
}

/** Everything the signup card has to say, top field first. */
export function signupMessages(input: Input): CardMessage[] {
  const { t, isEmail, errors } = input;
  const password: CardMessage = errors.password
    ? { id: 'password-message', text: errors.password, tone: 'error' }
    : { id: 'password-message', text: isEmail ? t('mweb.quickAuth.passwordRule') : null, tone: 'hint' };
  return [
    { id: 'name-message', text: errors.name, tone: 'error' },
    identifierMessage(input),
    password,
  ];
}
