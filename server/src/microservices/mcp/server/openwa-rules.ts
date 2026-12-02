import { GATEWAY_ENDPOINT } from '../mcp.constants';

/** Where the OpenWA tools are listed (tools/openwa/openwa.shared.ts). */
export const OPENWA_ENDPOINTS: readonly string[] = [GATEWAY_ENDPOINT, 'openwa', 'tech'];

/**
 * How an agent uses the WhatsApp gateway: find the capability, read with evidence, never mistake an
 * unreadable answer for an empty one, and change nothing on WhatsApp without the user's yes.
 */
export const OPENWA_RULE =
  'OpenWA (the WhatsApp gateway): openwa_capabilities lists every gateway operation and the tool that runs it; openwa_unsupported says what cannot be done here and why (say that to the user, never work around it), openwa_coverage and openwa_gaps report coverage, and openwa_diagnostics says whether the gateway, its version, engine, accounts and webhooks are healthy. Name the WhatsApp account by its id from openwa_accounts. For a chat\'s messages use openwa_chat_history (a person, privacy id, group or channel) or openwa_group_chat_history (a group, with its name and community): mode LIVE reads WhatsApp now, CACHED the stored copy, AUTO both. Every answer carries evidence: report its verification as given; UNVERIFIED means the history could not be read, never that there are no messages, and PARTIALLY_VERIFIED means more may exist (page.has_more). openwa_events lists the events the gateway delivered (messages, acks, reactions, group changes, calls). Every openwa_* tool that changes WhatsApp (send, react, edit, delete, group and contact changes) reaches real people: show the user what goes out and to whom, and call it with mcp_confirm only after they say yes. Never write to someone who opted out or is flagged do_not_campaign, never raise the limits in openwa_update_settings to get a send through, and report a refusal (RATE_LIMITED, CONSENT_REQUIRED, CHAT_NOT_ALLOWED, ENGINE_UNSUPPORTED) instead of retrying. Templates, campaigns and bulk sends belong to the Communications Portal and the CRM broadcasts; linking and logging out an account to CRM › WhatsApp.';
