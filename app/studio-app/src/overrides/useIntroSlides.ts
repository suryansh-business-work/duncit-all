import { useEffect, useMemo } from 'react';
import { logs } from '@duncit/logs';

import type { AuthPicture } from '@/components/AuthBackground/types';
import { graphqlRequest } from '@/services/graphql.client';
import { createQueryStore } from '@/stores/create-query-store';
import {
  BUNDLED_SLIDES,
  STUDIO_BUILD_APP,
  StudioLoginSlidesDocument,
} from '@studio/login/loginSlides';
import { currentStudio } from '@studio/variant/currentStudio';

/** One request per app launch: Getting started and the sign-in screens share it. */
export const useIntroSlidesStore = createQueryStore(() =>
  graphqlRequest(StudioLoginSlidesDocument, { app: STUDIO_BUILD_APP[currentStudio().id] }),
);

/**
 * What `@/screens/IntroScreen/useIntroSlides` means inside the studio apps: the
 * Getting started pictures, Admin's (Login Pages) when it has set some,
 * otherwise the ones this app ships with — also while they load and when the
 * server cannot answer, so neither screen waits on the network.
 */
export function useIntroSlides(): readonly AuthPicture[] {
  const data = useIntroSlidesStore((s) => s.data);
  const error = useIntroSlidesStore((s) => s.error);
  const fetch = useIntroSlidesStore((s) => s.fetch);

  useEffect(() => {
    fetch();
  }, [fetch]);

  useEffect(() => {
    if (error) logs.mobileApp.warn('studio-login', 'studioLoginSlides', { error });
  }, [error]);

  const urls = data?.studioLoginSlides.image_urls;
  return useMemo(
    () => (urls?.length ? urls.map((uri) => ({ uri })) : BUNDLED_SLIDES[currentStudio().id]),
    [urls],
  );
}
