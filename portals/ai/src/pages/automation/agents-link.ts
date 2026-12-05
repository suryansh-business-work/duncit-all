/**
 * Where WhatsApp bots live now: the Agents portal. Its address is this
 * portal's own with the `ai` host label swapped for `agents` — ai.duncit.com
 * becomes agents.duncit.com and staging.ai.duncit.com becomes
 * staging.agents.duncit.com — so every environment points at its own twin.
 *
 * A local build (localhost, an IP, any host without an `ai` label) has no twin
 * to point at, so it gets no address and the page says where to go instead.
 */

type HostLocation = Pick<Location, 'protocol' | 'hostname' | 'port'>;

/** The bots page of the Agents portal (AiSensy, the provider every bot built here used). */
export const AGENTS_WHATSAPP_PATH = '/whatsapp/aisensy';

const LOCAL_HOSTS = new Set(['localhost', '127.0.0.1', '[::1]']);

/** The Agents portal's origin for this host, or null when there is none to point at. */
export function agentsOrigin({ protocol, hostname, port }: HostLocation): string | null {
  if (LOCAL_HOSTS.has(hostname) || hostname.endsWith('.localhost')) return null;
  const labels = hostname.split('.');
  const at = labels.indexOf('ai');
  if (at < 0) return null;
  labels[at] = 'agents';
  const portPart = port ? `:${port}` : '';
  return `${protocol}//${labels.join('.')}${portPart}`;
}

/** The Agents portal path for the bot list, or for one bot. */
export const agentsWhatsappPath = (flowId?: string): string =>
  flowId ? `${AGENTS_WHATSAPP_PATH}/bots/${encodeURIComponent(flowId)}` : AGENTS_WHATSAPP_PATH;

/** The full address to send this person to, or null on a local build. */
export function agentsWhatsappUrl(location: HostLocation, flowId?: string): string | null {
  const origin = agentsOrigin(location);
  return origin ? `${origin}${agentsWhatsappPath(flowId)}` : null;
}
