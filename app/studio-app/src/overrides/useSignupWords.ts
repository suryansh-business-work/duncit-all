// The member hook itself, by path: `@/hooks/useSignupWords` is this file in a studio app.
import {
  useSignupWords as useMemberSignupWords,
  type SignupWords,
} from '../../../mobile-app/src/hooks/useSignupWords';
import { useStudioCopy } from '@/studio/i18n/useStudioCopy';
import { currentStudio } from '@studio/variant/currentStudio';

/**
 * What `@/hooks/useSignupWords` means inside the studio apps: an account alone
 * opens no studio, so signing up reads as applying ("Become a host"), with a
 * line saying what follows. Gig Jobs is open to everyone and keeps the Duncit
 * app's words.
 */
export function useSignupWords(): SignupWords {
  const member = useMemberSignupWords();
  const { t } = useStudioCopy();
  const { role, copy } = currentStudio();
  if (!role) return member;
  return { link: t(copy.cta), title: t(copy.cta), note: t('studioApp.gate.signupNote') };
}
