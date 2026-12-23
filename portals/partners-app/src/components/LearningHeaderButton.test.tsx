import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, fireEvent, screen, waitFor } from '@testing-library/react';
import LearningHeaderButton, { LEARNING_PATH } from './LearningHeaderButton';
import { partnerUser, renderWithProviders } from '../__tests__/render';
import { scriptedLink } from '../__tests__/groupC-link';

afterEach(cleanup);

const flags = (enabled: boolean) => ({
  PublicFeatureFlags: { publicFeatureFlags: [{ __typename: 'FeatureFlag', key: 'support_tutorials', enabled }] },
});

describe('LearningHeaderButton', () => {
  it('opens the Learning page, named for screen readers', async () => {
    renderWithProviders(<LearningHeaderButton />, { user: partnerUser(), route: '/host/options', link: scriptedLink(flags(true)) });

    fireEvent.click(await screen.findByRole('button', { name: 'Learning videos' }));

    expect(LEARNING_PATH).toBe('/learning');
    await waitFor(() => expect(screen.getByTestId('location').textContent).toBe('/learning'));
  });

  it('is there before the flags arrive, since Learnings are on unless Support turns them off', () => {
    renderWithProviders(<LearningHeaderButton />, { user: partnerUser(), link: scriptedLink({}) });

    expect(screen.getByTestId('learning-header-button')).toBeTruthy();
  });

  it('leaves the header while Support has switched Learnings off', async () => {
    renderWithProviders(<LearningHeaderButton />, { user: partnerUser(), link: scriptedLink(flags(false)) });

    await waitFor(() => expect(screen.queryByTestId('learning-header-button')).toBeNull());
  });
});
