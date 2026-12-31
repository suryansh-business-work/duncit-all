import { useMemo } from 'react';

// The member hook itself, by path: `@/hooks/useTranslation` is this file in a studio app.
import { useTranslation as useMemberTranslation } from '../../../mobile-app/src/hooks/useTranslation';
import { studioFallback } from '@/studio/i18n/studioFallback';
import { currentStudio } from '@studio/variant/currentStudio';

type MemberTranslation = ReturnType<typeof useMemberTranslation>;

/**
 * Member sign-in words a studio app says its own way (member key → this app's
 * key): the line under "Welcome back" and the three Getting started slides.
 */
function ownWords(): Readonly<Record<string, string>> {
  const { copy } = currentStudio();
  return {
    'mweb.quickAuth.welcomeSubtitle': copy.loginSubtitle,
    'mweb.intro.findTitle': copy.introFindTitle,
    'mweb.intro.findBody': copy.introFindBody,
    'mweb.intro.meetTitle': copy.introMeetTitle,
    'mweb.intro.meetBody': copy.introMeetBody,
    'mweb.intro.ticketTitle': copy.introTicketTitle,
    'mweb.intro.ticketBody': copy.introTicketBody,
  };
}

/**
 * The member app's translator, with the sign-in screen's member words swapped
 * for this studio app's. Server-first still holds: the swapped key is asked of
 * the server catalogue first, then this app's bundle. Every other key is the
 * member translator's answer, unchanged.
 */
export function useTranslation(): MemberTranslation {
  const member = useMemberTranslation();
  return useMemo(() => {
    const swaps = ownWords();
    const t: MemberTranslation['t'] = (key, options) => {
      const own = swaps[key];
      if (!own) return member.t(key, options);
      const text = member.t(own, options);
      return text === own ? studioFallback.t(own, options) : text;
    };
    return { ...member, t };
  }, [member]);
}
