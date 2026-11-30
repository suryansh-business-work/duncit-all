import { META_CONFIRM, META_REASON } from '../mcp.constants';
import { DATA_RULE, lines, promptValue, type McpPrompt } from './prompt-kit';

/** Ready-made prompts for campaigns: run one, report on one, and find out what somebody was sent. */
export const CAMPAIGN_PROMPTS: readonly McpPrompt[] = [
  {
    name: 'run_campaign',
    title: 'Run a campaign',
    description: 'From the audience to the launch, stopping where you decide: email, WhatsApp, app or social.',
    arguments: [
      { name: 'channel', description: 'EMAIL, WHATSAPP, NOTIFICATION, POPUP, STATUS, or a network (INSTAGRAM, FACEBOOK, THREADS, YOUTUBE, LINKEDIN, X).' },
      { name: 'about', description: 'What it is for.' },
    ],
    tools: [
      'marketing_audience_lists_table',
      'marketing_campaign_audience_check',
      'marketing_preview_email_campaign',
      'marketing_save_email_campaign',
      'communications_aisensy_campaigns',
      'communications_aisensy_templates',
      'marketing_save_whatsapp_campaign',
      'marketing_whatsapp_estimate',
      'marketing_whatsapp_wallet',
      'marketing_save_app_campaign',
      'marketing_social_campaign_networks',
      'marketing_save_social_campaign',
      'marketing_launch_campaign',
      'marketing_campaign_detail',
    ],
    render: (args) => {
      const channel = promptValue(args.channel);
      const about = promptValue(args.about);
      const subject = about ? ` about: "${about}"` : '';
      return lines(
        `Help me run a ${channel ?? ''} campaign${subject}.`,
        channel ? false : '0. Ask me which channel first.',
        '1. For email, WhatsApp and app: list my saved audiences with marketing_audience_lists_table and ask me which one. Never choose for me.',
        '2. Call marketing_campaign_audience_check for that channel. Tell me how many it reaches, how many it leaves out and every reason with its count. Ask whether to go on with those it reaches.',
        '3. For a social network: read marketing_social_campaign_networks and tell me what to put right before anything else.',
        '4. Ask me for the name and what it should say. For email show me the result of marketing_preview_email_campaign. For WhatsApp pick the template with me from communications_aisensy_campaigns and communications_aisensy_templates, and show me the message with its variables filled.',
        `5. Save it as a draft (schedule DRAFT) with the tool of that channel, ${META_REASON} and ${META_CONFIRM}: true after I agree to the words.`,
        '6. For WhatsApp show marketing_whatsapp_estimate and marketing_whatsapp_wallet: what it costs, what is left after it, and whether it is over the daily limit.',
        `7. Show me the whole campaign once more: audience, people reached, words, links, time, cost. Only after I say yes call marketing_launch_campaign with ${META_CONFIRM}: true.`,
        '8. Read it back with marketing_campaign_detail and tell me its state.',
        'If a tool refuses, show me its message as it is and stop.',
        DATA_RULE
      );
    },
  },
  {
    name: 'campaign_report',
    title: 'Campaign report',
    description: 'How one campaign, or all of them over some days, did: reached, left out, opened, clicked, booked.',
    arguments: [
      { name: 'campaign', description: 'The campaign’s name. Leave empty for all of them.' },
      { name: 'days', description: 'How many days back. Default 30.' },
    ],
    tools: ['marketing_campaigns_table', 'marketing_campaign_detail', 'marketing_campaign_recipients_table', 'marketing_social_campaign_insights', 'marketing_campaign_dashboard'],
    render: (args) => {
      const campaign = promptValue(args.campaign);
      return lines(
        campaign ? `Report on the campaign "${campaign}".` : `Report on the campaigns of the last ${promptValue(args.days) ?? '30'} days.`,
        campaign
          ? '1. Find it with marketing_campaigns_table (search by name). If nothing or more than one matches, ask me which.'
          : '1. Call marketing_campaign_dashboard for those days: totals against the time before, by channel, the best ones, and what needs somebody.',
        campaign
          ? '2. Read marketing_campaign_detail: the audience as it was, who was left out and why, every link with its clicks, when and on what it was opened. For a social network read marketing_social_campaign_insights too.'
          : '2. Read marketing_campaign_detail of the three best and of every one that failed or is paused.',
        '3. Show the figures as given, in a table. Never count machine_opens as people. A missing social figure is missing for the reason the tool gives, never zero.',
        '4. With marketing_campaign_recipients_table say who is worth writing to again (clicked but did not book, did not open) by count only. Do not list names or addresses unless I ask.',
        '5. Suggest what to do next. Change nothing and send nothing.',
        DATA_RULE
      );
    },
  },
  {
    name: 'what_somebody_was_sent',
    title: 'What somebody was sent',
    description: 'Every campaign one Duncit account or CRM lead was part of, and what they did with each.',
    arguments: [{ name: 'person', description: 'Their name, email or phone.', required: true }],
    tools: ['users_users_table', 'search_crm_leads', 'marketing_user_campaigns', 'marketing_user_campaign_summary', 'marketing_lead_campaigns', 'marketing_lead_campaign_summary'],
    render: (args) =>
      lines(
        `Find every campaign "${promptValue(args.person) ?? ''}" was part of.`,
        '1. Find the person: a Duncit account with users_users_table, or a lead with search_crm_leads. If more than one matches, ask me which.',
        '2. Call marketing_user_campaign_summary (or marketing_lead_campaign_summary) and then marketing_user_campaigns (or marketing_lead_campaigns).',
        '3. Show them newest first: the campaign, the channel, when it reached them, whether they opened it, which links they followed and when, and for one that did not reach them the reason.',
        '4. Say whether they have asked not to be written to. Change nothing.',
        DATA_RULE
      ),
  },
];
