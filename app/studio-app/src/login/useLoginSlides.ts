import { useEffect, useMemo } from 'react';
import type { ImageSourcePropType } from 'react-native';
import { logs } from '@duncit/logs';

import { graphqlRequest } from '@/services/graphql.client';
import { createQueryStore } from '@/stores/create-query-store';
import { currentStudio } from '@studio/variant/currentStudio';

import { BUNDLED_SLIDES, STUDIO_BUILD_APP, StudioLoginSlidesDocument } from './loginSlides';

/** One request per app launch: the sign-in screens all share it. */
export const useLoginSlidesStore = createQueryStore(() =>
  graphqlRequest(StudioLoginSlidesDocument, { app: STUDIO_BUILD_APP[currentStudio().id] }),
);

/**
 * The login slider's pictures: Admin's (Login Pages) when it has set some,
 * otherwise the ones this app ships with — also while they load and when the
 * server cannot answer, so the sign-in screen never waits on the network.
 */
export function useLoginSlides(): readonly ImageSourcePropType[] {
  const data = useLoginSlidesStore((s) => s.data);
  const error = useLoginSlidesStore((s) => s.error);
  const fetch = useLoginSlidesStore((s) => s.fetch);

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
