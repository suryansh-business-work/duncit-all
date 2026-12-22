import type { LeadKind } from '@/features/leads/leadKinds';

/** Where a found record opens on the phone: a screen of the app, or its console's own page in the browser. */
export type RecordTarget =
  | { type: 'lead'; kind: LeadKind; id: string }
  | { type: 'screen'; screen: 'LeadResearch' | 'CallPrompts' }
  | { type: 'emailTemplate'; id: string }
  | { type: 'web'; url: string };

/** The portal's per-kind lead pages: `/venue-leads/<id>/view`. */
const LEAD_SECTIONS = new Map<string, LeadKind>([
  ['venue-leads', 'VENUE_LEAD'],
  ['host-leads', 'HOST_LEAD'],
  ['ecomm-leads', 'ECOMM_LEAD'],
  ['creator-leads', 'CREATOR_LEAD'],
  ['community-leads', 'COMMUNITY_LEAD'],
]);

/** A CRM portal path in the app: a lead, an email template, or a list page. */
function crmTarget(path: string): RecordTarget | null {
  const [, section = '', id = '', tail = '', ...more] = path.split('/');
  const kind = LEAD_SECTIONS.get(section);
  if (kind && id && tail === 'view' && more.length === 0)
    return { type: 'lead', kind, id: decodeURIComponent(id) };
  if (section === 'email-templates' && id && !tail)
    return { type: 'emailTemplate', id: decodeURIComponent(id) };
  if (path === '/lead-research') return { type: 'screen', screen: 'LeadResearch' };
  if (path === '/call-prompts') return { type: 'screen', screen: 'CallPrompts' };
  return null;
}

/**
 * What the CRM app opens for a hit of the server's search. The CRM portal's own
 * pages (a lead, the candidates list, the call prompts, an email template) open
 * in the app, the same pages the portal opens; a record of another console has
 * no screen on this phone, so it opens at that console's address.
 */
export function recordTarget(hit: { portal: string; path: string; url: string }): RecordTarget {
  const own = hit.portal === 'crm' ? crmTarget(hit.path) : null;
  return own ?? { type: 'web', url: hit.url };
}
