import type { ReactElement, ReactNode } from 'react';
import type { TypePolicies } from '@apollo/client';
import { Navigate, Route, Routes } from 'react-router';
import { createSessionUserLoader } from '@duncit/user-context';
import { createAuthed } from './auth/RequireAuth';
import { ProfilePage } from './chrome/ProfilePage';
import { WelcomeDashboard } from './dashboard/WelcomeDashboard';
import { createPortalRuntime } from './lib/portal-runtime';
import { mountPortal } from './mountPortal';
import type { AppConfig, MountPortalOptions } from './types';

/**
 * The build-time values a console's API address is derived from. A portal
 * passes its own `import.meta.env`: the shell is compiled inside each portal's
 * Vite build, but it is not a Vite project itself, so it cannot name one.
 */
export interface PortalBuildEnv {
  readonly DEV: boolean;
  readonly VITE_GRAPHQL_URL?: unknown;
}

export interface MountWelcomePortalOptions {
  appConfig: AppConfig;
  /** The portal's `import.meta.env`. */
  env: PortalBuildEnv;
  /** This console's logger from `logs.portal.<key>`. */
  logsPortal: MountPortalOptions['logsPortal'];
  /**
   * The console's own screens, beside the three every console has. Handed the
   * `authed` wrapper (login gate + this console's chrome); what it returns sits
   * before the catch-all, so an unknown path still lands on the dashboard.
   */
  routes?: (authed: ReturnType<typeof createAuthed>) => ReactNode;
  /**
   * The console's own page at `/`, in place of the welcome dashboard — behind
   * the same login gate and chrome. The Logs console's dashboard lives here.
   */
  home?: ReactElement;
  /** The copy those screens read, compiled into the build — as on `mountPortal`. */
  i18nFallback?: MountPortalOptions['i18nFallback'];
  /** The Apollo cache's own rules, for a console that needs more than the shell's. They replace it. */
  typePolicies?: TypePolicies;
}

/**
 * Where a console talks to: the URL the build baked in, else the local server
 * under `vite dev`, else production.
 */
export function resolvePortalGraphqlUrl(env: PortalBuildEnv): string {
  if (typeof env.VITE_GRAPHQL_URL === 'string' && env.VITE_GRAPHQL_URL) {
    return env.VITE_GRAPHQL_URL;
  }
  return env.DEV ? 'http://localhost:2001/graphql' : 'https://server.duncit.com/graphql';
}

/**
 * The dashboard a console opens on.
 * Exported for a console that has outgrown `mountWelcomePortal` but keeps this
 * page at `/` in its own route table.
 */
export function WelcomePage({ config }: Readonly<{ config: AppConfig }>) {
  return <WelcomeDashboard dashboardId={`${config.key}.overview`} name={config.name} modules={config.modules} />;
}

/**
 * A console built on the shell: login, the welcome dashboard at `/`, and the
 * profile page — plus whatever screens the console hands in as `routes`.
 *
 * This is what a new subdomain ships before its first screen exists, and what
 * it keeps shipping while its screens are only routes: the portal hands over
 * its config (and those routes), so standing one up adds no copied bootstrap.
 */
export function mountWelcomePortal(options: Readonly<MountWelcomePortalOptions>): void {
  const { appConfig, env, logsPortal, routes, home, i18nFallback, typePolicies } = options;
  const graphqlUrl = resolvePortalGraphqlUrl(env);
  const { AppShell, LoginPage, session, apolloClient } = createPortalRuntime(appConfig, graphqlUrl, typePolicies);
  const authed = createAuthed({
    getToken: session.getToken,
    wrap: (el) => <AppShell>{el}</AppShell>,
  });

  mountPortal({
    config: appConfig,
    apolloClient,
    graphqlUrl,
    logsPortal,
    i18nFallback,
    loadUser: createSessionUserLoader(apolloClient),
    children: (
      <Routes>
        <Route path="/login" element={<LoginPage />} />
        <Route path="/" element={authed(home ?? <WelcomePage config={appConfig} />)} />
        <Route path="/profile" element={authed(<ProfilePage />)} />
        {routes?.(authed)}
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    ),
  });
}
