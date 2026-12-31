import { useEffect, useMemo } from 'react';
import { logs } from '@duncit/logs';

import { authHeroMediaOf, type AuthHeroMedia } from '@/components/AuthBackground/types';
import { useIntroSlides } from '@/screens/IntroScreen/useIntroSlides';
import { graphqlRequest } from '@/services/graphql.client';
import { createQueryStore } from '@/stores/create-query-store';
import { STUDIO_BUILD_APP, StudioLoginBackgroundDocument } from '@studio/login/loginSlides';
import { currentStudio } from '@studio/variant/currentStudio';

/** One request per app launch: the boot and sign-in screens all share it. */
export const useLoginBackgroundStore = createQueryStore(() =>
  graphqlRequest(StudioLoginBackgroundDocument, { app: STUDIO_BUILD_APP[currentStudio().id] }),
);

/**
 * What `@/components/AuthBackground/useAuthHeroMedia` means inside the studio
 * apps: this app's own login image and video (Admin > Login Pages), not the
 * Duncit app's. With neither switched on, or while the server is not answering,
 * the first Getting started picture, so the sign-in screen always has one.
 */
export function useAuthHeroMedia(): AuthHeroMedia {
  const background = useLoginBackgroundStore((s) => s.data?.studioLoginBackground);
  const error = useLoginBackgroundStore((s) => s.error);
  const fetch = useLoginBackgroundStore((s) => s.fetch);
  const first = useIntroSlides()[0];

  useEffect(() => {
    fetch();
  }, [fetch]);

  useEffect(() => {
    if (error) logs.mobileApp.warn('studio-login', 'studioLoginBackground', { error });
  }, [error]);

  return useMemo(() => authHeroMediaOf(background, first), [background, first]);
}
