import type { ReactNode } from 'react';
import { useQuery } from '@apollo/client/react';
import { Grid, Stack, Typography } from '@mui/material';
import OndemandVideoIcon from '@mui/icons-material/OndemandVideo';
import WarningAmberIcon from '@mui/icons-material/WarningAmber';
import PhoneCallbackIcon from '@mui/icons-material/PhoneCallback';
import ConfirmationNumberIcon from '@mui/icons-material/ConfirmationNumber';
import ForumIcon from '@mui/icons-material/Forum';
import HelpOutlinedIcon from '@mui/icons-material/HelpOutlined';
import { useTranslation } from '@duncit/shell';
import {
  BOUNCER_SOS_ALERTS,
  BOUNCER_CALLBACK_REQUESTS,
  type SosAlertPage,
  type CallbackRequestPage,
} from '../../graphql/bouncer';
import { TICKETS, type TicketPage } from '../../graphql/tickets';
import { SUPPORT_CHAT_SESSIONS, type SupportChatSessionPage } from '../../graphql/supportChat';
import { FAQ_SUBMISSIONS, type FaqSubmissionRow } from '../faqs/faq-submissions';
import { TUTORIAL_STATS, type TutorialStatsData } from '../tutorials/queries';
import { useSupportSocket } from '../../lib/useSupportSocket';
import SupportStatCard from '../../components/SupportStatCard';

interface Queue {
  id: string;
  label: string;
  count: number;
  icon: ReactNode;
  color: string;
  to: string;
}

const live = { fetchPolicy: 'cache-and-network' } as const;

/**
 * What is waiting for the desk right now — the queues a shift lead watches.
 * These are counts of the moment, not of the period the charts below read,
 * so they sit above the grid and refresh the instant the socket says so.
 */
export default function SupportQueueStrip() {
  const { t } = useTranslation();
  const sos = useQuery<{ bouncerSosAlerts: SosAlertPage }>(BOUNCER_SOS_ALERTS, {
    ...live,
    variables: { status: 'ACTIVE', page_size: 1 },
  });
  const callbacks = useQuery<{ bouncerCallbackRequests: CallbackRequestPage }>(BOUNCER_CALLBACK_REQUESTS, {
    ...live,
    variables: { status: 'PENDING', page_size: 1 },
  });
  const tickets = useQuery<{ tickets: TicketPage }>(TICKETS, { ...live, variables: { status: 'OPEN', page_size: 1 } });
  const chats = useQuery<{ supportChatSessions: SupportChatSessionPage }>(SUPPORT_CHAT_SESSIONS, {
    ...live,
    variables: { status: 'OPEN', page_size: 1 },
  });
  // An unanswered question waiting to become an FAQ.
  const submissions = useQuery<{ faqSubmissions: FaqSubmissionRow[] }>(FAQ_SUBMISSIONS, {
    ...live,
    variables: { status: 'NEW' },
  });
  // Unique members per tutorial, summed — how far the how-to videos reach.
  const tutorials = useQuery<TutorialStatsData>(TUTORIAL_STATS, live);

  useSupportSocket({
    onSos: () => sos.refetch(),
    onSosUpdate: () => sos.refetch(),
    onCallback: () => callbacks.refetch(),
    onCallbackUpdate: () => callbacks.refetch(),
    onTicketNew: () => tickets.refetch(),
    onTicketUpdate: () => tickets.refetch(),
    onChatSessionNew: () => chats.refetch(),
    onChatSessionUpdate: () => chats.refetch(),
  });

  const queues: Queue[] = [
    {
      id: 'sos',
      label: t('support.dashboard.activeSos'),
      count: sos.data?.bouncerSosAlerts.total ?? 0,
      icon: <WarningAmberIcon fontSize="large" />,
      color: 'error.main',
      to: '/sos',
    },
    {
      id: 'callbacks',
      label: t('support.dashboard.pendingCallbacks'),
      count: callbacks.data?.bouncerCallbackRequests.total ?? 0,
      icon: <PhoneCallbackIcon fontSize="large" />,
      color: 'warning.main',
      to: '/callbacks',
    },
    {
      id: 'tickets',
      label: t('support.dashboard.openTickets'),
      count: tickets.data?.tickets.total ?? 0,
      icon: <ConfirmationNumberIcon fontSize="large" />,
      color: 'primary.main',
      to: '/tickets',
    },
    {
      id: 'chats',
      label: t('support.dashboard.openChats'),
      count: chats.data?.supportChatSessions.total ?? 0,
      icon: <ForumIcon fontSize="large" />,
      color: 'success.main',
      to: '/live-chat',
    },
    {
      id: 'faq-submissions',
      label: t('support.dashboard.newFaqSubmissions'),
      count: submissions.data?.faqSubmissions.length ?? 0,
      icon: <HelpOutlinedIcon fontSize="large" />,
      color: 'info.main',
      to: '/faqs/submissions',
    },
    {
      id: 'tutorial-views',
      label: t('support.dashboard.tutorialViews'),
      count: tutorials.data?.tutorialStats.total_views ?? 0,
      icon: <OndemandVideoIcon fontSize="large" />,
      color: 'secondary.main',
      to: '/learnings',
    },
  ];

  return (
    <Stack component="section" spacing={1.5} aria-labelledby="support-live-queues" data-testid="support-live-queues">
      <Typography id="support-live-queues" variant="subtitle1" component="h2" sx={{ fontWeight: 600 }}>
        {t('support.dashboard.liveNow')}
      </Typography>
      <Grid container spacing={2}>
        {queues.map(({ id, ...card }) => (
          <Grid key={id} size={{ xs: 12, sm: 6, md: 4, lg: 2 }}>
            <SupportStatCard {...card} />
          </Grid>
        ))}
      </Grid>
    </Stack>
  );
}
