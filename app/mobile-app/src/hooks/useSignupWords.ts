import { useTranslation } from '@/hooks/useTranslation';

export interface SignupWords {
  /** The login screen's way in for somebody new. */
  link: string;
  /** The sign-up screen's heading, and the line under it when it needs one. */
  title: string;
  note?: string;
}

/**
 * What joining is called. A studio app answers this module with its own words,
 * since joining it is applying to it (its metro.config.js OVERRIDES).
 */
export function useSignupWords(): SignupWords {
  const { t } = useTranslation();
  return { link: t('mweb.quickAuth.createAccount'), title: t('mweb.quickAuth.signupTitle') };
}
