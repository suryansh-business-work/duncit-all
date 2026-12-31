import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { type MockedResponse } from '@apollo/client/testing';
import { MockedProvider } from '@apollo/client/testing/react';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router';
import LoginPagesPage from '../index';
import { LOGIN_PAGE_APPS, loginPageApp } from '../apps';
import {
  DUNCIT_LOGIN_PAGE,
  MEMBER_INTRO_SLIDES,
  UPDATE_DUNCIT_LOGIN_PAGE,
  UPDATE_MEMBER_INTRO_SLIDES,
} from '../duncit/queries';
import { STUDIO_LOGIN_BACKGROUND, STUDIO_LOGIN_SLIDES, UPDATE_STUDIO_LOGIN_BACKGROUND, UPDATE_STUDIO_LOGIN_SLIDES } from '../studio/queries';

vi.setConfig({ testTimeout: 20_000 });

vi.mock('../../../components/MediaPickerField', () => ({
  default: ({ label, value, onChange }: Readonly<{ label: string; value: string; onChange: (url: string) => void }>) => (
    <input aria-label={label} value={value} onChange={(e) => onChange(e.target.value)} />
  ),
}));

const PIC = 'https://images.pexels.com/venue-1.jpg';
const PIC2 = 'https://images.pexels.com/venue-2.jpg';

const branding = (imageOn: boolean) => ({
  __typename: 'Branding',
  login_background_image_enabled: imageOn,
  login_background_image_url: imageOn ? 'https://cdn.duncit.com/login/bg.jpg' : '',
  login_background_video_enabled: false,
  login_background_video_url: '',
  updated_at: '2026-12-13T00:00:00.000Z',
});

const slidesFor = (app: string, image_urls: string[]) => ({ __typename: 'StudioLoginSlides', app, image_urls });

/** Shows where the page sent us, so a redirect can be asserted. */
function Where() {
  return <span data-testid="where">{useLocation().pathname}</span>;
}

const renderAt = (path: string, mocks: MockedResponse[]) =>
  render(
    <MockedProvider mockLinkDefaultOptions={{ delay: 0 }} mocks={mocks}>
      <MemoryRouter initialEntries={[path]}>
        <Routes>
          <Route path="/login-pages/:app" element={<LoginPagesPage />} />
        </Routes>
        <Where />
      </MemoryRouter>
    </MockedProvider>,
  );

describe('Login Pages apps', () => {
  it('lists the Duncit app first, then every studio app keyed by its server app', () => {
    expect(LOGIN_PAGE_APPS.map((entry) => [entry.id, entry.app])).toEqual([
      ['duncit', null],
      ['venue', 'VENUE'],
      ['host', 'HOST'],
      ['club', 'CLUB'],
      ['brand', 'BRAND'],
      ['gig', 'GIG'],
    ]);
    expect(loginPageApp('club')?.app).toBe('CLUB');
    expect(loginPageApp('crm')).toBeUndefined();
    expect(loginPageApp(undefined)).toBeUndefined();
  });
});

describe('LoginPagesPage', () => {
  it('sends an unknown app to the Duncit app page', async () => {
    renderAt('/login-pages/nope', [{ request: { query: DUNCIT_LOGIN_PAGE }, result: { data: { branding: branding(false) } } }]);
    await waitFor(() => expect(screen.getByTestId('where')).toHaveTextContent('/login-pages/duncit'));
    expect(await screen.findByRole('heading', { level: 1, name: 'Login Pages · Duncit app (mWeb + app)' })).toBeInTheDocument();
  });
});

describe('Duncit app login page', () => {
  it('loads the backdrop, saves only the four login fields and confirms', async () => {
    let sent: Record<string, unknown> | undefined;
    renderAt('/login-pages/duncit', [
      { request: { query: DUNCIT_LOGIN_PAGE }, result: { data: { branding: branding(false) } }, maxUsageCount: 3 },
      {
        request: { query: UPDATE_DUNCIT_LOGIN_PAGE, variables: () => true },
        result: (variables) => {
          sent = variables;
          return { data: { updateBranding: branding(true) } };
        },
      },
    ]);
    expect(screen.getByTestId('duncit-login-page')).toBeInTheDocument();
    fireEvent.click(await screen.findByRole('switch', { name: 'Background image' }));
    fireEvent.change(screen.getByRole('textbox', { name: 'Background image' }), { target: { value: 'https://cdn.duncit.com/login/bg.jpg' } });
    fireEvent.click(screen.getByTestId('save-duncit-login'));
    expect(await screen.findByText('Login page saved')).toBeInTheDocument();
    // Escape dismisses the confirmation.
    fireEvent.keyDown(document, { key: 'Escape' });
    await waitFor(() => expect(screen.queryByText('Login page saved')).toBeNull());
    expect(sent).toEqual({
      input: {
        login_background_image_enabled: true,
        login_background_image_url: 'https://cdn.duncit.com/login/bg.jpg',
        login_background_video_enabled: false,
        login_background_video_url: '',
      },
    });
  });

  it('shows the refusal when the save fails', async () => {
    renderAt('/login-pages/duncit', [
      { request: { query: DUNCIT_LOGIN_PAGE }, result: { data: { branding: branding(false) } } },
      { request: { query: UPDATE_DUNCIT_LOGIN_PAGE, variables: () => true }, error: new Error('Not allowed') },
    ]);
    fireEvent.click(await screen.findByRole('switch', { name: 'Background image' }));
    fireEvent.click(screen.getByTestId('save-duncit-login'));
    expect(await screen.findByText(/Not allowed/)).toBeInTheDocument();
  });

  it('says so when branding cannot be read, or comes back empty', async () => {
    const failed = renderAt('/login-pages/duncit', [{ request: { query: DUNCIT_LOGIN_PAGE }, error: new Error('Branding service down') }]);
    expect(await screen.findByText(/Branding service down/)).toBeInTheDocument();
    failed.unmount();
    renderAt('/login-pages/duncit', [{ request: { query: DUNCIT_LOGIN_PAGE }, result: { data: { branding: null } } }]);
    expect(await screen.findByText('Could not load this login page.')).toBeInTheDocument();
  });
});

describe('Duncit app intro slides', () => {
  const backdrop = { request: { query: DUNCIT_LOGIN_PAGE }, result: { data: { branding: branding(false) } } };

  it('loads the pictures, saves the new order and confirms', async () => {
    let sent: Record<string, unknown> | undefined;
    renderAt('/login-pages/duncit', [
      backdrop,
      { request: { query: MEMBER_INTRO_SLIDES }, result: { data: { memberIntroSlides: [PIC, PIC2] } }, maxUsageCount: 3 },
      {
        request: { query: UPDATE_MEMBER_INTRO_SLIDES, variables: () => true },
        result: (variables) => {
          sent = variables;
          return { data: { updateMemberIntroSlides: [PIC2, PIC] } };
        },
      },
    ]);
    expect(await screen.findByRole('textbox', { name: 'Picture 1' })).toHaveValue(PIC);
    fireEvent.click(screen.getByRole('button', { name: 'Move picture 2 up' }));
    fireEvent.click(screen.getByTestId('save-member-intro'));
    expect(await screen.findByText('Login page saved')).toBeInTheDocument();
    fireEvent.keyDown(document, { key: 'Escape' });
    await waitFor(() => expect(screen.queryByText('Login page saved')).toBeNull());
    expect(sent).toEqual({ image_urls: [PIC2, PIC] });
  });

  it('shows the refusal when the save fails', async () => {
    renderAt('/login-pages/duncit', [
      backdrop,
      { request: { query: MEMBER_INTRO_SLIDES }, result: { data: { memberIntroSlides: [PIC] } } },
      { request: { query: UPDATE_MEMBER_INTRO_SLIDES, variables: () => true }, error: new Error('Only an admin can') },
    ]);
    fireEvent.click(await screen.findByRole('button', { name: 'Remove picture 1' }));
    fireEvent.click(screen.getByTestId('save-member-intro'));
    expect(await screen.findByText(/Only an admin can/)).toBeInTheDocument();
  });

  it('says so when the pictures cannot be read, or come back empty', async () => {
    const failed = renderAt('/login-pages/duncit', [
      backdrop,
      { request: { query: MEMBER_INTRO_SLIDES }, error: new Error('Settings down') },
    ]);
    expect(await screen.findByText(/Settings down/)).toBeInTheDocument();
    failed.unmount();
    renderAt('/login-pages/duncit', [backdrop, { request: { query: MEMBER_INTRO_SLIDES }, result: { data: { memberIntroSlides: null } } }]);
    expect(await screen.findByText('Could not load this login page.')).toBeInTheDocument();
  });
});

describe('Studio app login page', () => {
  it('loads the app’s pictures, saves the new order and confirms', async () => {
    let sent: Record<string, unknown> | undefined;
    renderAt('/login-pages/venue', [
      { request: { query: STUDIO_LOGIN_SLIDES, variables: { app: 'VENUE' } }, result: { data: { studioLoginSlides: slidesFor('VENUE', [PIC, PIC2]) } }, maxUsageCount: 3 },
      {
        request: { query: UPDATE_STUDIO_LOGIN_SLIDES, variables: () => true },
        result: (variables) => {
          sent = variables;
          return { data: { updateStudioLoginSlides: slidesFor('VENUE', [PIC2, PIC]) } };
        },
      },
    ]);
    expect(screen.getByRole('heading', { level: 1, name: 'Login Pages · Venue Studio' })).toBeInTheDocument();
    expect(await screen.findByRole('textbox', { name: 'Picture 1' })).toHaveValue(PIC);
    fireEvent.click(screen.getByRole('button', { name: 'Move picture 2 up' }));
    fireEvent.click(screen.getByTestId('save-studio-login'));
    expect(await screen.findByText('Login page saved')).toBeInTheDocument();
    // Escape dismisses the confirmation.
    fireEvent.keyDown(document, { key: 'Escape' });
    await waitFor(() => expect(screen.queryByText('Login page saved')).toBeNull());
    expect(sent).toEqual({ app: 'VENUE', image_urls: [PIC2, PIC] });
  });

  it('shows the refusal when the save fails', async () => {
    renderAt('/login-pages/gig', [
      { request: { query: STUDIO_LOGIN_SLIDES, variables: { app: 'GIG' } }, result: { data: { studioLoginSlides: slidesFor('GIG', [PIC]) } } },
      { request: { query: UPDATE_STUDIO_LOGIN_SLIDES, variables: () => true }, error: new Error('Use an https picture') },
    ]);
    fireEvent.click(await screen.findByRole('button', { name: 'Remove picture 1' }));
    fireEvent.click(screen.getByTestId('save-studio-login'));
    expect(await screen.findByText(/Use an https picture/)).toBeInTheDocument();
  });

  it('shows a placeholder while loading, then the read failure', async () => {
    renderAt('/login-pages/club', [{ request: { query: STUDIO_LOGIN_SLIDES, variables: { app: 'CLUB' } }, error: new Error('Server down') }]);
    expect(screen.getByTestId('studio-login-page').querySelector('.MuiSkeleton-root')).not.toBeNull();
    expect(await screen.findByText(/Server down/)).toBeInTheDocument();
  });

  it('says so when the server answers with no slider at all', async () => {
    renderAt('/login-pages/brand', [{ request: { query: STUDIO_LOGIN_SLIDES, variables: { app: 'BRAND' } }, result: { data: { studioLoginSlides: null } } }]);
    expect(await screen.findByText('Could not load this login page.')).toBeInTheDocument();
  });
});

describe('Studio app login background', () => {
  const backgroundFor = (app: string, imageOn: boolean) => ({
    __typename: 'StudioLoginBackground',
    app,
    login_background_image_enabled: imageOn,
    login_background_image_url: imageOn ? PIC : '',
    login_background_video_enabled: false,
    login_background_video_url: '',
  });
  const slides = (app: string) => ({
    request: { query: STUDIO_LOGIN_SLIDES, variables: { app } },
    result: { data: { studioLoginSlides: slidesFor(app, []) } },
  });
  const read = (app: string, data: object | null) => ({
    request: { query: STUDIO_LOGIN_BACKGROUND, variables: { app } },
    result: { data: { studioLoginBackground: data } },
    maxUsageCount: 3,
  });
  const card = () => within(screen.getByTestId('studio-login-background'));

  it('saves this app’s own image, apart from the Duncit app’s, and confirms', async () => {
    let sent: Record<string, unknown> | undefined;
    renderAt('/login-pages/host', [
      slides('HOST'),
      read('HOST', backgroundFor('HOST', false)),
      {
        request: { query: UPDATE_STUDIO_LOGIN_BACKGROUND, variables: () => true },
        result: (variables) => {
          sent = variables;
          return { data: { updateStudioLoginBackground: backgroundFor('HOST', true) } };
        },
      },
    ]);
    expect(await card().findByText(/behind the Host Studio sign-in/)).toBeInTheDocument();
    fireEvent.click(card().getByRole('switch', { name: 'Background image' }));
    fireEvent.change(card().getByRole('textbox', { name: 'Background image' }), { target: { value: PIC } });
    fireEvent.click(card().getByTestId('save-duncit-login'));
    expect(await screen.findByText('Login page saved')).toBeInTheDocument();
    fireEvent.keyDown(document, { key: 'Escape' });
    await waitFor(() => expect(screen.queryByText('Login page saved')).toBeNull());
    expect(sent).toEqual({
      app: 'HOST',
      input: {
        login_background_image_enabled: true,
        login_background_image_url: PIC,
        login_background_video_enabled: false,
        login_background_video_url: '',
      },
    });
  });

  it('shows the refusal when the save fails', async () => {
    renderAt('/login-pages/gig', [
      slides('GIG'),
      read('GIG', backgroundFor('GIG', false)),
      { request: { query: UPDATE_STUDIO_LOGIN_BACKGROUND, variables: () => true }, error: new Error('Must be https') },
    ]);
    fireEvent.click(await card().findByRole('switch', { name: 'Background image' }));
    fireEvent.click(card().getByTestId('save-duncit-login'));
    expect(await card().findByText(/Must be https/)).toBeInTheDocument();
  });

  it('shows a placeholder while loading, then why it could not be read', async () => {
    const failed = renderAt('/login-pages/club', [
      slides('CLUB'),
      { request: { query: STUDIO_LOGIN_BACKGROUND, variables: { app: 'CLUB' } }, error: new Error('Server down') },
    ]);
    expect(screen.getByTestId('studio-login-background').querySelector('.MuiSkeleton-root')).not.toBeNull();
    expect(await card().findByText(/Server down/)).toBeInTheDocument();
    failed.unmount();
    renderAt('/login-pages/brand', [slides('BRAND'), read('BRAND', null)]);
    expect(await card().findByText('Could not load this login page.')).toBeInTheDocument();
  });
});
