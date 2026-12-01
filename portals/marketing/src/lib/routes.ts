import type { SocialPlatform } from '../pages/social-accounts-page/queries';

/**
 * The console's own addresses that more than one page links to. Written once
 * here so a page that sends someone to Settings cannot drift from the route
 * table in App.tsx.
 */
export const INTEGRATIONS_PATH = '/settings/integrations';
export const SOCIAL_ACCOUNTS_PATH = '/settings/social-accounts';
/** Videos rendered on the marketer's own graphics card. */
export const VIDEO_GENERATION_PATH = '/create/video-generation';
/** The posts and runs waiting for a manager's yes. */
export const APPROVALS_PATH = '/approvals';
/** Every network's direct messages; one network's chat and the comments live under it. */
export const DM_PATH = '/dms';
export const COMMENTS_PATH = `${DM_PATH}/comments`;
/** Who follows each account, and the messages to them. */
export const FOLLOWERS_PATH = `${DM_PATH}/followers`;
/** How the AI answers chats by itself, and what is kept tidy. */
export const DM_AUTOMATION_PATH = `${DM_PATH}/automation`;

/** A network's chat page, opened on one chat when it names one. */
export function dmPath(platform: SocialPlatform, chatId?: string): string {
  const path = `${DM_PATH}/${platform.toLowerCase()}`;
  return chatId ? `${path}?chat=${encodeURIComponent(chatId)}` : path;
}

/** The Integrations page, opened on one provider's tab (an environment category such as SOCIAL_INSTAGRAM). */
export function integrationsPath(category?: string | null): string {
  return category ? `${INTEGRATIONS_PATH}?selectedtab=${encodeURIComponent(category)}` : INTEGRATIONS_PATH;
}
