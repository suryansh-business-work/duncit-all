import type { ComponentProps } from 'react';
import type { MaterialIcons } from '@expo/vector-icons';

type IconName = ComponentProps<typeof MaterialIcons>['name'];

/** Param-less support destinations reachable from the "More ways" list. */
export type SupportRoute =
  'Sos' | 'Callback' | 'SupportTickets' | 'AllSupportTickets' | 'Feedback' | 'Grievance';

export interface SupportSection {
  key: string;
  title: string;
  icon: IconName;
  route: SupportRoute;
  /** The line under the title in the list, when it has one. */
  hintKey?: string;
  /** Localization key, preferred over the literal above when present. */
  titleKey?: string;
}

/**
 * "More ways to reach us" — the non-chat support tools. Chat is promoted to the
 * primary Start-a-conversation CTA, so it is excluded here. Order and copy
 * mirror mWeb's SUPPORT_SECTIONS (minus the `live` chat entry).
 */
export const SUPPORT_MORE_WAYS: SupportSection[] = [
  {
    key: 'sos',
    hintKey: 'mweb.supportHub.emergencyHelpAtYourLivePod',
    title: 'SOS',
    icon: 'sos',
    route: 'Sos',
  },
  {
    key: 'callback',
    hintKey: 'mweb.supportHub.callUsOrGetACallback',
    title: 'Callback Request',
    titleKey: 'mweb.common.callbackRequest',
    icon: 'phone-callback',
    route: 'Callback',
  },
  {
    key: 'tickets',
    hintKey: 'mweb.supportHub.raiseAnIssueWithOurTeam',
    title: 'Create Support Tickets',
    titleKey: 'mweb.common.createSupportTickets',
    icon: 'confirmation-number',
    route: 'SupportTickets',
  },
  {
    key: 'all',
    hintKey: 'mweb.supportHub.everyRequestYouHaveRaisedIn',
    title: 'All Support Tickets',
    titleKey: 'mweb.common.allSupportTickets',
    icon: 'history',
    route: 'AllSupportTickets',
  },
  {
    key: 'grievance',
    title: 'Raise a Grievance',
    titleKey: 'grievance.title',
    icon: 'gavel',
    route: 'Grievance',
  },
  {
    key: 'feedback',
    title: 'Report a Problem',
    titleKey: 'mweb.common.reportAProblem',
    icon: 'feedback',
    route: 'Feedback',
  },
];
