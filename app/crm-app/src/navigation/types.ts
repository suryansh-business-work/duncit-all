import type { NavigatorScreenParams } from '@react-navigation/native';
import type { CrmCallProvider } from '@duncit/utils';

import type { ManagedOptionGroup } from '@/features/data/useManagedOptions';
import type { EmailSettingsTab } from '@/screens/email-templates/routes';
import type { ProfileTab } from '@/features/profile/profile.types';
import type { EditableService } from '@/features/services-offered/serviceOffered';
import type { LeadKind } from '@/features/leads/leadKinds';
import type { UserLeadsTab } from '@/features/wa-leads/tabs';
import type { WaAdminGroup } from '@/features/wa-groups/types';
import type { NotetakerBucket, WaSelectionInput } from '@/generated/graphql/graphql';
import type { MeetingLead } from '@/features/notetaker/leadLink';

export type TabParamList = {
  Home: undefined;
  /** The portal's per-kind lead pages open the list on one kind. */
  Leads: { kind?: LeadKind } | undefined;
  Dialer: { number?: string } | undefined;
  Reminders: undefined;
  /** Every other CRM page, the app's settings and sign-out (replaces the old side menu). */
  More: undefined;
};

export type AppStackParamList = {
  Tabs: NavigatorScreenParams<TabParamList> | undefined;
  /** A lead, on one of its tabs when the link names one (its key in leadTabs). */
  LeadDetail: { kind: LeadKind; id: string; tab?: string };
  /** One kind's full listing (the portal's Venue / Host / … Leads page). */
  LeadList: { kind: LeadKind };
  /** No id = a new lead of this kind. */
  LeadEditor: { kind: LeadKind; id?: string };
  AddNote: { kind: LeadKind; id: string; name: string };
  AddReminder: { kind?: LeadKind; id?: string; name?: string; title?: string };
  PostCall: undefined;
  /**
   * A call on the CRM call line, as the portal's call window runs it: Twilio
   * rings this phone, joins the contact in, records and transcribes.
   */
  Call: { kind: LeadKind; id: string; to: string; leadName: string; contactName?: string };
  /** The app's own settings (calls, caller ID, permissions, sync), opened from More. */
  Settings: undefined;
  /** The signed-in person's account, opened from More's card: the portal's Profile page, on one of its tabs. */
  Profile: { tab?: ProfileTab } | undefined;
  /** The portal's Agent, and its Ask Bot: the bots, and a chat with one. */
  Agent: undefined;
  AskBots: undefined;
  AskBot: { bot: string };
  /**
   * The CRM call line's carrier settings (SUPER_ADMIN / TECH_MANAGER, after the
   * emailed-code unlock): Twilio without a provider (older links), else the one named.
   */
  TwilioSetup: { provider?: CrmCallProvider } | undefined;
  /** The portal's Dashboard: KPIs and charts for venue and host leads. */
  Dashboard: undefined;
  /** CRM › User Leads › WhatsApp Leads (leads, lists, bulk sends), one lead, and adding one or changing its number. */
  UserLeads: { tab?: UserLeadsTab } | undefined;
  UserLeadDetail: { id: string };
  UserLeadEditor: { id?: string };
  /** A bulk send being written to the picked leads, and one bulk send. */
  WaBulkSend: { selection: WaSelectionInput; count: number };
  /** `created` says how it was just made, for the screen to confirm. */
  WaBroadcast: { id: string; created?: 'started' | 'drafted' };
  /** WhatsApp: sending limits and the gateway log. */
  WaSafety: undefined;
  WaLogs: undefined;
  /** CRM › Tools › WhatsApp Groups, one group of a linked number, and a new group from it. */
  WaGroups: undefined;
  WaGroup: { accountKey: string; group: WaAdminGroup };
  WaGroupCreate: { accountKey: string; accountLabel: string };
  /** CRM › Tools › Email Verifier. */
  EmailVerifier: undefined;
  /** The header's search: the CRM menu's pages and records from every console the person may open. */
  GlobalSearch: undefined;
  /** More › AI usage: the person's own AI limit and what they used. */
  AiUsage: undefined;
  /** The portal header's background tasks: bulk deletes, re-scores, bulk checks. */
  BackgroundJobs: undefined;
  /** CRM › Tools › Move leads. */
  MoveLeads: undefined;
  /** CRM › Leads › Quality Analytics. */
  QualityAnalytics: undefined;
  /** CRM › Leads › Lead Research, one candidate, and Discover leads. */
  LeadResearch: { startedLabel?: string } | undefined;
  Candidate: { id: string };
  LeadDiscovery: undefined;
  /** CRM › AI Call Prompts › Static Content, and adding or editing one prompt. */
  CallPrompts: undefined;
  CallPromptEditor: { id?: string };
  /** CRM › AI Call Prompts › Dynamic Content, and adding (no id) or editing one workflow. */
  CallWorkflows: undefined;
  CallWorkflowEditor: { id?: string };
  /** CRM › Data › Services Offered, and adding (no service) or editing one. */
  ServicesOffered: undefined;
  ServiceOfferedEditor: { service?: EditableService };
  /** CRM › Data › Venues › Amenities or Event Suitability. */
  ManagedOptions: { group: ManagedOptionGroup };
  /** CRM › Email Templates: the list, a new template, one template's editor, and Settings. */
  EmailTemplates: undefined;
  EmailTemplateCreate: undefined;
  EmailTemplateEditor: { id: string };
  EmailTemplateSettings: { tab?: EmailSettingsTab } | undefined;
  /** CRM › Tools › WhatsApp Lead Generator, and one extracted person. */
  WhatsAppGenerator: undefined;
  WaContact: { id: string };
  /** CRM › Leads › Leads Dashboard. */
  LeadsDashboard: undefined;
  /** CRM › Leads › CRM Leads Funnel. */
  LeadsFunnel: undefined;
  /** CRM › Leads › Settings › Lead Stages, opened on one lead type or the first. */
  LeadStages: { leadType?: LeadKind } | undefined;
  /** CRM › Settings › Lead Quality Score, opened on one lead type or the first. */
  LeadQualitySettings: { leadType?: LeadKind } | undefined;
  /** CRM › Settings › Dynamic Fields, and adding (no id) or editing one field. */
  DynamicFields: undefined;
  DynamicFieldEditor: { id?: string };
  /** CRM › Note Taker: the meetings, on one tab (Upcoming by default). */
  Notetaker: { tab?: NotetakerBucket } | undefined;
  /** Send the note taker: join now when asked, about a lead when sent from one. */
  NotetakerSchedule: { joinNow?: boolean; lead?: MeetingLead } | undefined;
  /** One meeting: its notes, action items, transcript and activity. */
  NotetakerMeeting: { id: string };
};
