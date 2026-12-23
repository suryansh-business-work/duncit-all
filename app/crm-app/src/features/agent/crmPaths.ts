import type { NavigationProp } from '@react-navigation/native';

import type { LeadKind } from '@/features/leads/leadKinds';
import type { AppStackParamList } from '@/navigation/types';

type Open = (navigation: NavigationProp<AppStackParamList>) => void;

/** The CRM portal's page for each kind of lead. */
const LEAD_PATHS: Readonly<Record<string, LeadKind>> = {
  '/venue-leads': 'VENUE_LEAD',
  '/host-leads': 'HOST_LEAD',
  '/ecomm-leads': 'ECOMM_LEAD',
  '/creator-leads': 'CREATOR_LEAD',
  '/community-leads': 'COMMUNITY_LEAD',
};

/** Every other CRM portal page (its routes are in portals/crm/src/App.tsx) and the app screen that is its twin. */
const PAGES: Readonly<Record<string, Open>> = {
  '/': (nav) => nav.navigate('Dashboard'),
  '/lead-research': (nav) => nav.navigate('LeadResearch'),
  '/lead-quality/analytics': (nav) => nav.navigate('QualityAnalytics'),
  '/settings/lead-quality': (nav) => nav.navigate('LeadQualitySettings'),
  '/leads-dashboard': (nav) => nav.navigate('LeadsDashboard'),
  '/leads-funnel': (nav) => nav.navigate('LeadsFunnel'),
  '/settings/lead-stages': (nav) => nav.navigate('LeadStages'),
  '/user-leads': (nav) => nav.navigate('UserLeads'),
  '/tools/whatsapp': (nav) => nav.navigate('WhatsAppGenerator'),
  '/tools/whatsapp-groups': (nav) => nav.navigate('WaGroups'),
  '/tools/email-verifier': (nav) => nav.navigate('EmailVerifier'),
  '/tools/move-leads': (nav) => nav.navigate('MoveLeads'),
  '/reminders': (nav) => nav.navigate('Tabs', { screen: 'Reminders' }),
  '/notetaker': (nav) => nav.navigate('Notetaker'),
  '/data/services-offered': (nav) => nav.navigate('ServicesOffered'),
  '/data/venues/amenities': (nav) => nav.navigate('ManagedOptions', { group: 'AMENITY' }),
  '/data/venues/event-suitability': (nav) =>
    nav.navigate('ManagedOptions', { group: 'EVENT_SUITABILITY' }),
  '/email-templates': (nav) => nav.navigate('EmailTemplates'),
  '/email-templates/settings': (nav) => nav.navigate('EmailTemplateSettings'),
  '/call-prompts': (nav) => nav.navigate('CallPrompts'),
  '/call-workflows': (nav) => nav.navigate('CallWorkflows'),
  '/settings/dynamic-fields': (nav) => nav.navigate('DynamicFields'),
  '/profile': (nav) => nav.navigate('Profile'),
  // The download page and its settings: the newest build and the Slack channels are on Settings.
  '/download-app': (nav) => nav.navigate('Settings'),
  '/download-app/settings': (nav) => nav.navigate('Settings'),
};

/** How this app opens a CRM portal page; null when it has no screen for it. */
export function crmScreenFor(path: string): Open | null {
  const page = PAGES[path];
  if (page) return page;
  const kind = LEAD_PATHS[path];
  if (kind) return (nav) => nav.navigate('LeadList', { kind });
  const cut = path.lastIndexOf('/');
  const parent = LEAD_PATHS[path.slice(0, cut)];
  const child = path.slice(cut + 1);
  if (parent && child === 'new') return (nav) => nav.navigate('LeadEditor', { kind: parent });
  // The portal sends the old per-kind services pages here too.
  if (parent && child === 'services') return (nav) => nav.navigate('ServicesOffered');
  // A Dynamic Content workflow's builder: a new one, or one by its id.
  if (path.slice(0, cut) === '/call-workflows' && child) {
    return (nav) => nav.navigate('CallWorkflowEditor', child === 'new' ? {} : { id: child });
  }
  // CRM › Note Taker: one meeting by its id.
  if (path.slice(0, cut) === '/notetaker' && child) {
    return (nav) => nav.navigate('NotetakerMeeting', { id: child });
  }
  return null;
}
