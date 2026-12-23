import type { AppConfig } from '@duncit/shell';
import { STUDIO_OPTIONS } from '@duncit/utils';
import { appConfig } from './app-config';

/**
 * The partner sign-in behind /studio-connect, where the server's /authorize
 * sends a request for a partner studio connector (Venue, Host, Club Admin or
 * Brand Studio). A partner signs in the way the Partners app does (`partners`,
 * no console security step) and may only answer that consent request: the rest
 * of the console stays behind its own MCP roles and token.
 *
 * Its token lives under its own key, so a partner sign-in never opens the
 * console, and a console sign-in is never reused here. The roles are the
 * studios' own (a SUPER_ADMIN always passes); the server decides who may
 * actually approve which studio.
 */
export const studioConnectConfig = {
  ...appConfig,
  key: 'partners',
  tagline: 'Sign in with your partner account to connect an AI app to your studio.',
  taglineKey: 'mcp.consent.studioSignIn',
  requiredRoles: STUDIO_OPTIONS.flatMap((option) => (option.role ? [option.role] : [])),
  tokenKey: 'mcp_studio_token',
  nav: [],
} satisfies AppConfig;

/** Where the partner consent page and its sign-in live. */
export const STUDIO_CONNECT_PATH = '/studio-connect';
export const STUDIO_LOGIN_PATH = `${STUDIO_CONNECT_PATH}/login`;
