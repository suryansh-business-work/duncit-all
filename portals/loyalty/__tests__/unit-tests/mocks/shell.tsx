import { vi } from 'vitest';

/** Stubs for @duncit/shell chrome + factories used by the finance portal. */

/**
 * Translation is the real thing.
 *
 * The shell hook is built to work with no provider above it — it falls back to
 * every shipped namespace — so a finance page rendered in a test still reads
 * "Invoice Management" rather than `finance.invoice.title`. A stub returning
 * the key would fail every copy assertion, and leaving it out made `t` itself
 * undefined.
 */
export { useTranslation } from '../../../../../packages/shell/src/i18n/useTranslation';
export { fallbackT } from '../../../../../packages/shell/src/i18n/fallback';

/** The API URL config/url-configs.ts reads at import: a local, non-staging server, so links stay on dev. */
export const resolvePortalGraphqlUrl = (): string => 'http://localhost:2001/graphql';

export const AppIcon = ({ name }: any) => <span data-testid="app-icon">{name}</span>;

export const WelcomeDashboard = ({ name, tagline, children }: any) => (
  <div data-testid="welcome-dashboard">
    <span>{name}</span>
    <span>{tagline}</span>
    {children}
  </div>
);

export function AppShell({ children, onLogout, hasAccess, loading, user }: any) {
  return (
    <div data-testid="shell">
      <button type="button" onClick={onLogout}>
        logout
      </button>
      <span data-testid="shell-user">{user?.name ?? 'nouser'}</span>
      <span data-testid="shell-access">{String(hasAccess)}</span>
      <span data-testid="shell-loading">{String(loading)}</span>
      {children}
    </div>
  );
}

export const ProfilePage = () => <div data-testid="profile-page">Profile</div>;

/**
 * The real button renders nothing outside a signed-in console (no
 * EmailValidationProvider above it), which is every loyalty test — so does this.
 */
export const EmailValidateButton = (_props: { email: string | null | undefined }) => null;

export const PortalLoginPage = (_props: any) => <div data-testid="portal-login">Login</div>;

export const createAuthed = (opts: any) => (el: any) => (opts?.wrap ? opts.wrap(el) : el);

export const createSession = (_tokenKey: string, _roles: unknown, _fullName: string) => ({
  getToken: vi.fn(() => 'token'),
  setToken: vi.fn(),
  clearToken: vi.fn(),
  hasAppAccess: vi.fn(() => true),
  accessDeniedMessage: 'access denied',
});

/** Mirrors the shell's runtime Google client-id store (set at boot from the
 *  Tech portal env), so components reading it can be driven from a test. */
let googleClientId = '';
export const getGoogleClientId = () => googleClientId;
export const setGoogleClientId = (next?: string | null) => {
  googleClientId = next?.trim() ?? '';
};

export const createApolloClient = (_opts: any) => ({});
export const parseEnvRoles = (_env: unknown, def: string[]) => def;
/** config/app-config.ts puts it first in the roles that may act here. */
export { SUPER_ROLE } from '../../../../../packages/shell/src/lib/session';
export const mountPortal = vi.fn();
export const ColorModeProvider = ({ children }: any) => children;
