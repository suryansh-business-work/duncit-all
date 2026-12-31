import { renderHook } from '@testing-library/react-native';

import { useSignupWords } from '@/hooks/useSignupWords';
import { STUDIO_VARIANTS, type StudioVariant } from '@/studio/variant/studioVariants';

let mockStudio: StudioVariant = STUDIO_VARIANTS.venue;
jest.mock('@studio/variant/currentStudio', () => ({ currentStudio: () => mockStudio }));

const NOTE = 'Create your account, then apply. Your studio opens once you are approved.';

it.each([
  ['venue', 'List your venue'],
  ['host', 'Become a host'],
  ['club', 'Become a club admin'],
  ['brand', 'Partner with Duncit'],
] as const)('%s: signing up reads as applying, and says what follows', (id, words) => {
  mockStudio = STUDIO_VARIANTS[id];
  expect(renderHook(() => useSignupWords()).result.current).toEqual({
    link: words,
    title: words,
    note: NOTE,
  });
});

it('keeps the Duncit app’s words in Gig Jobs, which is open to everyone', () => {
  mockStudio = STUDIO_VARIANTS.gig;
  expect(renderHook(() => useSignupWords()).result.current).toEqual({
    link: 'Create account',
    title: 'Join Duncit',
  });
});
