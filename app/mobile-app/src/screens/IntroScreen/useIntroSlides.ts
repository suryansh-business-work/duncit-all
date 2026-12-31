import { useEffect, useMemo } from 'react';
import { logs } from '@duncit/logs';

import type { AuthPicture } from '@/components/AuthBackground/types';
import { useAuthHeroMedia } from '@/components/AuthBackground/useAuthHeroMedia';
import { MemberIntroSlidesDocument } from '@/graphql/intro';
import { graphqlRequest } from '@/services/graphql.client';
import { createQueryStore } from '@/stores/create-query-store';

export const useIntroSlidesStore = createQueryStore(() =>
  graphqlRequest(MemberIntroSlidesDocument),
);

const NO_PICTURES: readonly AuthPicture[] = [];

/**
 * Admin's intro pictures. With none (still loading, none set, the server cannot
 * answer) the login picture from Branding stands in; with that off too the list
 * is empty, the slider draws icons and never waits. A studio app answers this
 * module with its own pictures (its metro.config.js OVERRIDES).
 */
export function useIntroSlides(): readonly AuthPicture[] {
  const data = useIntroSlidesStore((s) => s.data);
  const error = useIntroSlidesStore((s) => s.error);
  const fetch = useIntroSlidesStore((s) => s.fetch);

  useEffect(() => {
    fetch();
  }, [fetch]);

  const { picture: login } = useAuthHeroMedia();
  const slides = data?.memberIntroSlides;

  useEffect(() => {
    if (error) logs.mobileApp.warn('IntroScreen', 'memberIntroSlides', { error });
  }, [error]);

  return useMemo(() => {
    if (slides?.length) return slides.map((uri) => ({ uri }));
    return login ? [login] : NO_PICTURES;
  }, [slides, login]);
}
