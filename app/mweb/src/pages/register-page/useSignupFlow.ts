import { useState } from 'react';
import { useMutation } from '@apollo/client/react';
import { useNavigate } from 'react-router';
import { logs } from '@duncit/logs';
import {
  truecallerTokenFor,
  type SocialCredential,
  type TruecallerSignupProof,
} from '@duncit/utils';
import { splitName } from '@duncit/forms/schemas';
import { contactFromIdentifier } from '../../components/auth-ui/contact';
import { ACCEPTANCE_SURFACE } from '../../components/policy-acceptance';
import { welcomeState } from '../../components/signup-welcome/welcome';
import type { QuickSignupValues } from '../../forms/register';
import type { SocialSignupValues } from '../../forms/social-signup';
import { parseApiError } from '../../utils/parseApiError';
import { useWithRedirect } from '../../utils/redirect';
import { useStartSession } from '../../user-info/useStartSession';
import { MY_COIN_BALANCE } from '../duncit-coin-page/queries';
import { APPLY_REFERRAL } from '../signup-referral-page/queries';
import { REGISTER, SIGNUP_APPLE, SIGNUP_GOOGLE } from './queries';

export type SignupScreen =
  | { step: 'FORM' }
  | { step: 'CODE'; extension: string; number: string; answers: Answers }
  | { step: 'SOCIAL'; credential: SocialCredential; email: string };

/** What the form was answered with, held while the code is proved. */
export interface Answers {
  values: QuickSignupValues;
  policyIds: string[];
}

/** What every signup mutation answers with, as far as this flow reads it. */
interface NewSession {
  token?: string;
}

/** What landing in a new account still has to do or say. */
interface After {
  /** A referral the signup could not carry with it. */
  referralCode?: string;
  /** The address the account was made with, still to be verified. */
  verifyEmail?: string;
}

/** What every door sends about consent. */
const consent = (policyIds: string[]) => ({
  // The one tick on every door is "18 or older, and every policy".
  age_confirmed: true,
  accepted_policy_ids: policyIds,
  accepted_policy_surface: ACCEPTANCE_SURFACE,
});

const code = (referralCode: string) => referralCode.trim().toUpperCase();

/**
 * Joining Duncit, every door — the side effects.
 *
 * NOTHING is created for a number until its WhatsApp code answers: the account
 * is made with the proof beside the answers, so leaving early leaves nothing
 * behind. An address is verified afterwards, and Google or Apple already proved
 * one. RN twin: app/mobile-app/src/screens/SignupScreen.
 */
export function useSignupFlow() {
  const navigate = useNavigate();
  const authLink = useWithRedirect();
  const [registerMutation, { loading: registering }] = useMutation<{ register?: NewSession }>(REGISTER);
  const [signupGoogle, { loading: creatingGoogle }] = useMutation<{ signupWithGoogle?: NewSession }>(SIGNUP_GOOGLE);
  const [signupApple, { loading: creatingApple }] = useMutation<{ signupWithApple?: NewSession }>(SIGNUP_APPLE);
  const [applyReferral] = useMutation(APPLY_REFERRAL, {
    refetchQueries: [{ query: MY_COIN_BALANCE }],
  });
  const { start: startSession } = useStartSession();
  const [screen, setScreen] = useState<SignupScreen>({ step: 'FORM' });
  const [typed, setTyped] = useState<QuickSignupValues | null>(null);
  const [error, setError] = useState<string | null>(null);
  /** The account exists and the session is opening. */
  const [settingUp, setSettingUp] = useState(false);
  /** A number Truecaller proved for this signup — its token stands in for the code. */
  const [truecallerProof, setTruecallerProof] = useState<TruecallerSignupProof | null>(null);

  /** Land in the new account. A referral a social door could not carry is
   * applied now; one that is refused gets its own step, to be corrected. */
  const finish = async (token: string, { referralCode, verifyEmail }: After) => {
    setSettingUp(true);
    await startSession(token);
    if (referralCode) {
      try {
        await applyReferral({ variables: { code: referralCode } });
      } catch (e) {
        logs.mWeb.warn('useSignupFlow', 'applyReferral', { error: e, msg: 'Referral not applied' });
        navigate(authLink('/signup-referral'), { state: { code: referralCode } });
        return;
      }
    }
    navigate(authLink('/signup-survey'), { state: welcomeState(verifyEmail ?? null) });
  };

  /** Make the account one way or the other, and land in it. */
  const createWith = async (make: () => Promise<string | undefined>, after: After = {}) => {
    setError(null);
    try {
      const token = await make();
      if (token) await finish(token, after);
    } catch (e) {
      setSettingUp(false);
      setError(parseApiError(e));
    }
  };

  const register = async (values: QuickSignupValues, policyIds: string[], whatsappToken?: string) => {
    const who = contactFromIdentifier(values.identifier, values.phoneExtension);
    const { first, last } = splitName(values.name);
    const contact =
      who.channel === 'PHONE'
        ? {
            phone_number: who.draft.number,
            phone_extension: who.draft.extension,
            whatsapp_is_mobile: true,
            whatsapp_token: whatsappToken,
          }
        : { email: who.draft.email, password: values.password };
    const res = await registerMutation({
      variables: {
        input: {
          first_name: first,
          last_name: last || undefined,
          ...contact,
          ...consent(policyIds),
          ...(code(values.referralCode) ? { referral_code: code(values.referralCode) } : {}),
          marketing_opt_in: false,
        },
      },
    });
    return res.data?.register?.token;
  };

  const submitForm = async (values: QuickSignupValues, policyIds: string[]) => {
    setError(null);
    setTyped(values);
    const who = contactFromIdentifier(values.identifier, values.phoneExtension);
    if (who.channel === 'EMAIL') {
      await createWith(() => register(values, policyIds), { verifyEmail: who.draft.email });
      return;
    }
    // Truecaller already proved this very number, which IS the code's proof.
    const proven = truecallerTokenFor(truecallerProof, {
      phoneExtension: who.draft.extension,
      phoneNumber: who.draft.number,
      whatsappIsMobile: true,
    });
    if (proven) {
      await createWith(() => register(values, policyIds, proven));
      return;
    }
    setScreen({
      step: 'CODE',
      extension: who.draft.extension,
      number: who.draft.number,
      answers: { values, policyIds },
    });
  };

  /** The code answered: spend its proof on the account it was asked for. */
  const createFromCode = async ({ values, policyIds }: Answers, whatsappToken: string) => {
    await createWith(() => register(values, policyIds, whatsappToken));
  };

  const submitSocial = async (
    { provider, idToken }: SocialCredential,
    values: SocialSignupValues,
    policyIds: string[],
  ) => {
    await createWith(async () => {
      const input = { id_token: idToken, ...consent(policyIds), marketing_opt_in: false };
      if (provider === 'APPLE') {
        // Apple's token names nobody: the name is the one Apple shared, or the
        // one this step asked.
        const { first, last } = splitName(values.name);
        const res = await signupApple({
          variables: { input: { ...input, first_name: first, last_name: last || undefined } },
        });
        return res.data?.signupWithApple?.token;
      }
      const res = await signupGoogle({ variables: { input } });
      return res.data?.signupWithGoogle?.token;
    }, { referralCode: code(values.referralCode) });
  };

  return {
    screen,
    /** What the form held last, so coming back to it does not blank it. */
    typed,
    error,
    settingUp,
    creating: registering || creatingGoogle || creatingApple || settingUp,
    truecallerProof,
    setTruecallerProof,
    socialFound: (credential: SocialCredential, email: string) => {
      setError(null);
      setScreen({ step: 'SOCIAL', credential, email });
    },
    backToForm: () => {
      setError(null);
      setScreen({ step: 'FORM' });
    },
    submitForm,
    createFromCode,
    submitSocial,
  };
}
