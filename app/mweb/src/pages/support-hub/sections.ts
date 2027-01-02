import type { SvgIconComponent } from '@mui/icons-material';
import SosRoundedIcon from '@mui/icons-material/SosRounded';
import PhoneCallbackRoundedIcon from '@mui/icons-material/PhoneCallbackRounded';
import HistoryRoundedIcon from '@mui/icons-material/HistoryRounded';
import ConfirmationNumberOutlinedIcon from '@mui/icons-material/ConfirmationNumberOutlined';
import SensorsRoundedIcon from '@mui/icons-material/SensorsRounded';
import FeedbackOutlinedIcon from '@mui/icons-material/FeedbackOutlined';
import GavelRoundedIcon from '@mui/icons-material/GavelRounded';

export interface SupportSection {
  key: string;
  path: string;
  label: string;
  Icon: SvgIconComponent;
  podScoped: boolean;
  /** The line under the title in the list, when it has one. */
  hintKey?: string;
  /** Localization key, preferred over the literal above when present. */
  labelKey?: string;
}

// Navigation configuration for the Support hub landing list. Each entry maps to
// a nested route under /support and renders as a tappable row.
export const SUPPORT_SECTIONS: SupportSection[] = [
  {
    key: 'sos',
    hintKey: 'mweb.supportHub.emergencyHelpAtYourLivePod',
    path: '/support/sos',
    label: 'SOS',
    Icon: SosRoundedIcon,
    podScoped: true,
  },
  {
    key: 'callback',
    hintKey: 'mweb.supportHub.callUsOrGetACallback',
    path: '/support/callback',
    label: 'Callback Request',
    labelKey: 'mweb.common.callbackRequest',
    Icon: PhoneCallbackRoundedIcon,
    podScoped: true,
  },
  {
    key: 'tickets',
    hintKey: 'mweb.supportHub.raiseAnIssueWithOurTeam',
    path: '/support/tickets',
    label: 'Create Support Tickets',
    labelKey: 'mweb.common.createSupportTickets',
    Icon: ConfirmationNumberOutlinedIcon,
    podScoped: false,
  },
  {
    key: 'live',
    path: '/support/live',
    label: 'Chat with Us',
    labelKey: 'mweb.common.chatWithUs',
    Icon: SensorsRoundedIcon,
    podScoped: false,
  },
  {
    key: 'all',
    hintKey: 'mweb.supportHub.everyRequestYouHaveRaisedIn',
    path: '/support/all',
    label: 'All Support Tickets',
    labelKey: 'mweb.common.allSupportTickets',
    Icon: HistoryRoundedIcon,
    podScoped: false,
  },
  {
    key: 'grievance',
    path: '/support/grievance',
    label: 'Raise a Grievance',
    labelKey: 'grievance.title',
    Icon: GavelRoundedIcon,
    podScoped: false,
  },
  {
    key: 'feedback',
    path: '/support/feedback',
    label: 'Report a Problem',
    labelKey: 'mweb.common.reportAProblem',
    Icon: FeedbackOutlinedIcon,
    podScoped: false,
  },
];
