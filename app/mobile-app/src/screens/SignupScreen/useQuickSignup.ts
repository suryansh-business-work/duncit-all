import { useState } from 'react';
import { logs } from '@duncit/logs';
import {
  truecallerSignupPrefill,
  truecallerTokenFor,
  type SocialCredential,
  type TruecallerSignupProof,
} from '@duncit/utils';

import type { QuickSignupValues, SocialSignupValues } from '@/forms/signup';
import { ApplyReferralCodeDocument } from '@/graphql/referral';
import { useSignupPolicies } from '@/hooks/usePolicies';
import { useTranslation } from '@/hooks/useTranslation';
import {
  register,
  signupWithApple,
  signupWithGoogle,
  type ContactLookup,
} from '@/services/auth.service';
import { graphqlRequest } from '@/services/graphql.client';
import { useAuthStore } from '@/stores/auth.store';
import { useLoginDraftStore } from '@/stores/login-draft.store';
import { useSignupWelcomeStore } from '@/stores/signup-welcome.store';
import { contactLookupFrom } from '@/utils/contact-lookup';
import { toErrorMessage } from '@/utils/errors';

/** Which part of joining is on screen. */
export type SignupView =
  | { kind: 'FORM'; typed?: QuickSignupValues }
  | { kind: 'CODE'; values: QuickSignupValues; contact: ContactLookup }
  | { kind: 'SOCIAL'; credential: SocialCredential; email: string };

/** The one tick: old enough, with no birthday asked. */
const AGE = { dob: '', ageConfirmed: true };

/** What the form opens with: what login was given, then what Truecaller proved. */
function prefillFrom(contact: ContactLookup | null, proof: TruecallerSignupProof | null) {
  if (proof) {
    const proven = truecallerSignupPrefill(proof);
    return {
      name: proven.name,
      identifier: proven.phoneNumber,
      phoneExtension: proven.phoneExtension,
    };
  }
  if (!contact) return undefined;
  return contact.channel === 'EMAIL'
    ? { identifier: contact.email }
    : { identifier: contact.phoneNumber, phoneExtension: contact.phoneExtension };
}

/**
 * Joining Duncit — the side effects. An address joins straight away with its
 * password; a number proves itself with a WhatsApp code first, and nothing is
 * created until it has; Google and Apple need only the tick. mWeb twin:
 * pages/register-page.
 */
export function useQuickSignup() {
  const { t } = useTranslation();
  const authenticate = useAuthStore((s) => s.authenticate);
  const joined = useSignupWelcomeStore((s) => s.joined);
  const { policies, loaded } = useSignupPolicies();
  const [view, setView] = useState<SignupView>({ kind: 'FORM' });
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [proof, setProof] = useState<TruecallerSignupProof | null>(null);
  // What the sign-in box was given, read once as this screen opens.
  const [carried] = useState(() => useLoginDraftStore.getState().contact);
  const policyIds = () => policies.map((policy) => policy.id);

  /** Make the account; a refusal lands on whichever step is showing. */
  const attempt = async (make: () => Promise<void>) => {
    setError(null);
    setBusy(true);
    try {
      await make();
    } catch (e) {
      setError(toErrorMessage(e, t('mweb.auth.somethingWentWrong')));
    } finally {
      setBusy(false);
    }
  };

  const createFromForm = (
    values: QuickSignupValues,
    contact: ContactLookup,
    token: string | null,
  ) =>
    attempt(async () => {
      const byEmail = contact.channel === 'EMAIL';
      const result = await register(
        {
          ...AGE,
          name: values.name,
          email: contact.email,
          phoneNumber: contact.phoneNumber,
          phoneExtension: contact.phoneExtension,
          whatsappIsMobile: true,
          // A number joins by its code; a password typed before switching is not sent.
          password: byEmail ? values.password : '',
          referralCode: values.referralCode,
          acceptedPolicyIds: policyIds(),
          marketingOptIn: false,
        },
        token,
      );
      joined(byEmail ? contact.email : null);
      authenticate(result.token, result.surveyCompleted, false);
    });

  const submitForm = async (values: QuickSignupValues) => {
    const contact = contactLookupFrom(values.identifier, values.phoneExtension);
    if (contact.channel === 'EMAIL') {
      await createFromForm(values, contact, null);
      return;
    }
    // Truecaller already proved this very number: its proof stands for the code.
    // Only the number is compared; the flag says nothing here.
    const proven = truecallerTokenFor(proof, { ...contact, whatsappIsMobile: true });
    if (proven) {
      await createFromForm(values, contact, proven);
      return;
    }
    setError(null);
    setView({ kind: 'CODE', values, contact });
  };

  /** The referral code goes on after the account exists; false asks again later. */
  const applyReferral = async (code: string): Promise<boolean> => {
    try {
      await graphqlRequest(ApplyReferralCodeDocument, { code }, { auth: true });
      return true;
    } catch (e) {
      logs.mobileApp.warn('useQuickSignup', 'applyReferral', { error: e });
      return false;
    }
  };

  const submitSocial = (credential: SocialCredential, values: SocialSignupValues) =>
    attempt(async () => {
      const result =
        credential.provider === 'APPLE'
          ? await signupWithApple(credential.idToken, values.name, policyIds(), null, AGE)
          : await signupWithGoogle(credential.idToken, policyIds(), null, AGE);
      const code = values.referralCode.trim().toUpperCase();
      // A code that did not apply gets the referral step, where it can be retried.
      const askAgain = code ? !(await applyReferral(code)) : false;
      joined(null);
      authenticate(result.token, result.surveyCompleted, askAgain);
    });

  return {
    view,
    error,
    setError,
    busy,
    ready: loaded,
    truecallerProof: proof,
    setTruecallerProof: setProof,
    // Back from the code step, the form opens as it was left.
    initialValues: (view.kind === 'FORM' && view.typed) || prefillFrom(carried, proof),
    submitForm,
    createFromForm,
    submitSocial,
    openSocial: (credential: SocialCredential, email: string) => {
      setError(null);
      setView({ kind: 'SOCIAL', credential, email });
    },
    backToForm: () => {
      setError(null);
      setView((from) => ({ kind: 'FORM', typed: from.kind === 'CODE' ? from.values : undefined }));
    },
  };
}
