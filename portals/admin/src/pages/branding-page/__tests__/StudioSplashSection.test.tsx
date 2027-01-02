import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { type MockedResponse } from '@apollo/client/testing';
import { MockedProvider } from '@apollo/client/testing/react';
import StudioSplashSection from '../studio-splash';
import { STUDIO_SPLASH, UPDATE_STUDIO_SPLASH } from '../studio-splash/queries';

vi.setConfig({ testTimeout: 20_000 });

vi.mock('../../../components/MediaPickerField', () => ({
  default: ({ label, value, onChange }: Readonly<{ label: string; value: string; onChange: (url: string) => void }>) => (
    <input aria-label={label} value={value} onChange={(e) => onChange(e.target.value)} />
  ),
}));

const ART = 'https://cdn.duncit.com/splash/venue.jpg';
const VALUES = { splash_url: '', splash_type: 'IMAGE', splash_fold_url: '', splash_fold_type: 'IMAGE' };
const splash = (app: string, splash_url = '') => ({ __typename: 'StudioSplash', app, ...VALUES, splash_url });

const read = (app: string, splash_url = ''): MockedResponse => ({
  request: { query: STUDIO_SPLASH, variables: { app } },
  result: { data: { studioSplash: splash(app, splash_url) } },
});

const renderSection = (mocks: MockedResponse[]) =>
  render(
    <MockedProvider mockLinkDefaultOptions={{ delay: 0 }} mocks={mocks}>
      <StudioSplashSection />
    </MockedProvider>,
  );

describe('Branding > Studio app splash screens', () => {
  it('opens on Venue Studio and loads the app that is picked', async () => {
    renderSection([read('VENUE', ART), read('HOST')]);
    expect(await screen.findByLabelText('Splash image')).toHaveValue(ART);
    fireEvent.click(screen.getByRole('button', { name: /host/i }));
    await waitFor(() => expect(screen.getByLabelText('Splash image')).toHaveValue(''));
    // Clicking the picked app again must not leave nothing picked.
    fireEvent.click(screen.getByRole('button', { name: /host/i }));
    expect(screen.getByRole('button', { name: /host/i })).toHaveAttribute('aria-pressed', 'true');
  });

  it('saves the picked app’s splash and says so', async () => {
    const sent = vi.fn();
    renderSection([
      read('VENUE'),
      {
        request: { query: UPDATE_STUDIO_SPLASH, variables: () => true },
        result: (variables) => {
          sent(variables);
          return { data: { updateStudioSplash: splash('VENUE', ART) } };
        },
      },
      read('VENUE', ART),
    ]);
    fireEvent.change(await screen.findByLabelText('Splash image'), { target: { value: ART } });
    fireEvent.click(screen.getByTestId('save-studio-splash'));
    expect(await screen.findByText('Branding saved')).toBeInTheDocument();
    expect(sent).toHaveBeenCalledWith({ app: 'VENUE', input: { ...VALUES, splash_url: ART } });
  });

  it('shows why a save was refused', async () => {
    renderSection([
      read('VENUE'),
      {
        request: { query: UPDATE_STUDIO_SPLASH, variables: () => true },
        error: new Error('Access Denied'),
      },
    ]);
    fireEvent.change(await screen.findByLabelText('Splash image'), { target: { value: ART } });
    fireEvent.click(screen.getByTestId('save-studio-splash'));
    expect(await screen.findByRole('alert')).toHaveTextContent('Access Denied');
  });

  it('shows why the splash could not be loaded', async () => {
    renderSection([{ request: { query: STUDIO_SPLASH, variables: { app: 'VENUE' } }, error: new Error('Splash is unavailable') }]);
    expect(await screen.findByRole('alert')).toHaveTextContent('Splash is unavailable');
    expect(screen.queryByTestId('studio-splash-form')).toBeNull();
  });

  it('says it could not load when the server answers with nothing', async () => {
    renderSection([{ request: { query: STUDIO_SPLASH, variables: { app: 'VENUE' } }, result: { data: { studioSplash: null } } }]);
    expect(await screen.findByRole('alert')).toHaveTextContent('Could not load this splash screen.');
  });
});
