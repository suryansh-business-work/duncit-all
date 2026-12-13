import type { ComponentProps } from 'react';

import { AppHeader as MemberAppHeader } from '@/components/AppHeader/AppHeader';

/**
 * The member app's top bar, as a studio app shows it. Metro, Jest and the
 * TypeScript paths send `@/components/AppHeader` here, so every member screen
 * a studio app opens gets this one, and the member app itself is untouched.
 *
 * The member bar carries the studio switch chip, the city picker, search and
 * the account avatar. A studio app is one studio: its own tabs already give
 * the app's name, the bell and the account, and a pushed screen has its back
 * bar. So the bar is left out, except in its `minimal` form (the onboarding
 * survey), where its sign-out button is the only way out.
 */
export function AppHeader(props: Readonly<ComponentProps<typeof MemberAppHeader>>) {
  return props.minimal ? <MemberAppHeader {...props} /> : null;
}
