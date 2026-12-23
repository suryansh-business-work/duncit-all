import {
  actions,
  buildSlackMessageInput,
  button,
  context,
  divider,
  fields,
  header,
  section,
  slackAlertChanges,
  slackAlertChannelOptions,
  slackAlertDraft,
  slackAlertEventsOf,
} from '@duncit/slack';
import { defineDemo, defineDemos } from '../types';

interface AlertMock {
  channel: string;
  pod_id: string;
  venue: string;
  host: string;
  seats: string;
  collected: string;
  pod_url: string;
}

interface AlertRoutesMock {
  saved_sos: string;
  picked_sos: string;
  picked_ticket: string;
  lost_channel: string;
}

export default defineDemos('slack', [
  defineDemo<AlertMock>({
    id: 'blocks',
    title: 'A Block Kit message, built rather than typed',
    note:
      'The builders are the whole package: nothing in the repo hand-writes a Slack JSON payload, so a block that Slack rejects cannot be written in one place and copied to four.',
    mock: {
      channel: '#ops-pods',
      pod_id: 'DUN-POD-4821',
      venue: 'Play Arena, HSR Layout',
      host: 'Meera N',
      seats: '7 of 8',
      collected: '₹3,150',
      pod_url: 'https://duncit.com/pod/DUN-POD-4821',
    },
    compute: (mock) => ({
      'The payload sent to Slack': buildSlackMessageInput({
        channel: mock.channel,
        text: `Pod ${mock.pod_id} is nearly full`,
        blocks: [
          header('Pod nearly full'),
          section(`*${mock.pod_id}* at ${mock.venue}`),
          fields([`*Host*\n${mock.host}`, `*Seats*\n${mock.seats}`, `*Collected*\n${mock.collected}`]),
          divider(),
          context([`Hosted by ${mock.host}`]),
          actions([button('Open pod', { url: mock.pod_url })]),
        ],
      }),
    }),
  }),
  defineDemo<AlertRoutesMock>({
    id: 'alert-routes',
    title: 'Slack alerts: one channel per event, and only the changes saved',
    note:
      'What the Support, Finance, Onboarding and Venues settings card does under the hood. A saved channel the bot can no longer see stays in the picker instead of silently reading Off, and Save sends only the events whose channel changed, so two managers editing different events never overwrite each other.',
    mock: {
      saved_sos: 'C0SOSDESK1',
      picked_sos: 'C0SOSDESK1',
      picked_ticket: 'C0TICKETS1',
      lost_channel: 'C0OLDDESK1',
    },
    compute: (mock) => {
      const events = slackAlertEventsOf('SUPPORT');
      const routes = [
        { event: 'SUPPORT_SOS' as const, channel_id: mock.saved_sos, channel_name: 'sos-desk' },
        { event: 'SUPPORT_CHAT' as const, channel_id: mock.lost_channel, channel_name: 'old-desk' },
      ];
      const saved = slackAlertDraft(events, routes);
      const draft = { ...saved, SUPPORT_SOS: mock.picked_sos, SUPPORT_TICKET: mock.picked_ticket };
      const visible = [{ id: mock.picked_ticket, name: 'tickets', is_private: false, is_member: true }];
      return {
        'Support events, in sidebar order': events,
        'Chat with Us picker (its channel is gone)': slackAlertChannelOptions(visible, routes[1]),
        'What Save sends': slackAlertChanges(events, draft, saved),
        'Venues events (Plan requests › Slack alerts)': slackAlertEventsOf('VENUES'),
      };
    },
  }),
]);
