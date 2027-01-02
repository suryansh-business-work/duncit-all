import type { ReactNode } from 'react';

/** The shell's translator, reduced to "the key is the text" so tests can name the copy they expect. */
const t = (key: string) => key;

export const useTranslation = () => ({ t });

/** A runtime with no chrome of its own: a signed-in page is only the page. */
export const createPortalRuntime = () => ({
  session: { getToken: () => 'token' },
  AppShell: ({ children }: { children: ReactNode }) => <>{children}</>,
  LoginPage: () => <p>login</p>,
});
export const createAuthed =
  ({ wrap }: { wrap: (element: ReactNode) => ReactNode }) =>
  (element: ReactNode) =>
    wrap(element);
export const resolvePortalGraphqlUrl = () => 'https://staging.server.duncit.com/graphql';
export const parseEnvRoles = (_value: unknown, fallback: string[]) => fallback;
export const EmailValidateButton = () => null;
export const ProfilePage = () => <p>profile</p>;
/** The audit form is the page's own content, not chrome: the real one. */
export { DarkPatternAuditForm } from '../../../../packages/shell/src/dark-pattern-audit';
