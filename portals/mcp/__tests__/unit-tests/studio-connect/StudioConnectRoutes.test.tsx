import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router';

const m = vi.hoisted(() => ({ token: null as string | null }));

/** The partner sign-in, showing where it would send the partner back to. */
function LoginProbe() {
  const location = useLocation();
  return <div data-testid="studio-login">{new URLSearchParams(location.search).get('redirect')}</div>;
}

vi.mock('../../../src/studio-runtime', async () => {
  const { ApolloClient, ApolloLink, InMemoryCache } = await import('@apollo/client');
  return {
    studioRuntime: {
      apolloClient: new ApolloClient({ cache: new InMemoryCache(), link: ApolloLink.empty() }),
      session: { getToken: () => m.token },
      LoginPage: LoginProbe,
    },
  };
});
vi.mock('../../../src/pages/connect/ConsentPanel', () => ({
  default: ({ requestId, studio }: { requestId: string; studio?: boolean }) => (
    <div data-testid="consent">{`consent:${requestId}:${studio ? 'studio' : 'console'}`}</div>
  ),
}));

import StudioConnectRoutes from '../../../src/pages/studio-connect/StudioConnectRoutes';

const renderAt = (path: string) =>
  render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path="/studio-connect/*" element={<StudioConnectRoutes />} />
      </Routes>
    </MemoryRouter>,
  );

beforeEach(() => {
  m.token = 'partner-tok';
});

describe('StudioConnectRoutes — the partner consent page', () => {
  it('shows a signed-in partner the consent panel for their request, in its studio wording', () => {
    renderAt('/studio-connect?request=req-1');
    expect(screen.getByTestId('consent')).toHaveTextContent('consent:req-1:studio');
    expect(screen.getByRole('main')).toBeInTheDocument();
  });

  it('sends a signed-out partner to the partner sign-in, keeping the request to come back to', () => {
    m.token = null;
    renderAt('/studio-connect?request=req-1');
    expect(screen.getByTestId('studio-login')).toHaveTextContent('/studio-connect?request=req-1');
    expect(screen.queryByTestId('consent')).not.toBeInTheDocument();
  });

  it('serves the partner sign-in at /studio-connect/login', () => {
    renderAt('/studio-connect/login?redirect=%2Fstudio-connect%3Frequest%3Dreq-2');
    expect(screen.getByTestId('studio-login')).toHaveTextContent('/studio-connect?request=req-2');
  });

  it('says there is no request to answer, without asking anyone to sign in', () => {
    m.token = null;
    renderAt('/studio-connect');
    expect(screen.getByTestId('mcp-studio-no-request')).toHaveTextContent(
      'We could not load this connection request. Please start again from your AI app.',
    );
    expect(screen.queryByTestId('studio-login')).not.toBeInTheDocument();
  });

  it('treats an empty request as no request', () => {
    renderAt('/studio-connect?request=');
    expect(screen.getByTestId('mcp-studio-no-request')).toBeInTheDocument();
    expect(screen.queryByTestId('consent')).not.toBeInTheDocument();
  });

  it('brings any other path under it back to the consent page', () => {
    renderAt('/studio-connect/anything');
    expect(screen.getByTestId('mcp-studio-no-request')).toBeInTheDocument();
  });
});
