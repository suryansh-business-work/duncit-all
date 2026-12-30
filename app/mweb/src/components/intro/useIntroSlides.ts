import { useEffect, useMemo } from 'react';
import { gql } from '@apollo/client';
import { useQuery } from '@apollo/client/react';
import { logs } from '@duncit/logs';
import { useBrandingAssets } from '../../hooks/useBrandingAssets';

export const MEMBER_INTRO_SLIDES = gql`
  query MemberIntroSlides {
    memberIntroSlides
  }
`;

const NO_PICTURES: readonly string[] = [];

/**
 * Admin's intro pictures. With none (still loading, none set, the server cannot
 * answer) the login picture from Branding stands in; with that off too the list
 * is empty, the slider draws icons and never waits.
 */
export function useIntroSlides(): readonly string[] {
  const { data, error } = useQuery<{ memberIntroSlides: string[] }>(MEMBER_INTRO_SLIDES);

  const { loginBackgroundImageUrl: login } = useBrandingAssets();
  const slides = data?.memberIntroSlides;

  useEffect(() => {
    if (error) logs.mWeb.warn('IntroSlider', 'memberIntroSlides', { error });
  }, [error]);

  return useMemo(() => {
    if (slides?.length) return slides;
    return login ? [login] : NO_PICTURES;
  }, [slides, login]);
}
