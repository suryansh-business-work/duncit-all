import { META_CONFIRM, META_REASON } from '../mcp.constants';
import { DATA_RULE, lines, promptValue, type McpPrompt } from './prompt-kit';

/** AI usage limits: who may spend Duncit's AI money, and what runs on people's own subscriptions. */
export const AI_LIMITS_RULE =
  'AI usage and limits (AI portal › Usage & Limits): ai_ai_limits_overview is the whole picture (the budgets of mWeb, native and the portals, who is near or over, what waits). ai_ai_limit_people_table and ai_ai_limit_places say who used what this period; ai_ai_usage_report is the history by person, app, device and feature. Work done in a person’s own Claude or ChatGPT through this server is on their subscription: ai_ai_subscription_report shows it, it has no limit, and its sizes are estimates — never add them to Duncit’s spend. Every change of a limit (ai_set_ai_limit, ai_add_ai_limit_extra, ai_set_ai_limit_blocked, ai_reset_ai_limit, ai_update_ai_limit_settings) and every answer to a request (ai_decide_ai_limit_request) needs the user’s yes with the person, the amount and how long named first. Never raise a limit to get your own call through, and never answer a request the user did not name. A tool refused with AI_LIMIT_REACHED has used up an allowance: say whose and when it starts again, and do not retry it.';

/** A person's own usage, for the connectors members use. */
export const MY_AI_USAGE_RULE =
  'Your own AI usage in Duncit: ai_my_ai_usage says what is used, the limit, when it starts again and what it went on. Asking the admins for more is done by the person in the app.';

export const AI_LIMIT_PROMPTS: readonly McpPrompt[] = [
  {
    name: 'review_ai_usage',
    title: 'Review AI usage and limits',
    description: 'Who is using Duncit’s AI, what it costs, who is near or over a limit, and what to answer.',
    arguments: [{ name: 'days', description: 'Days of history, 1 to 90. Leave empty for 30.' }],
    tools: [
      'ai_ai_limits_overview',
      'ai_ai_limit_people_table',
      'ai_ai_limit_places',
      'ai_ai_usage_report',
      'ai_ai_subscription_report',
      'ai_ai_limit_requests_table',
      'ai_decide_ai_limit_request',
      'ai_set_ai_limit',
    ],
    render: (args) =>
      lines(
        `Review how Duncit's AI is used${promptValue(args.days) ? `, over the last ${promptValue(args.days)} days` : ''}.`,
        '1. Call ai_ai_limits_overview. Show the budget of mWeb, native and the portals with what is used, and say when they start again. If limits are off, say so first.',
        '2. Call ai_ai_limit_people_table sorted by percent, and ai_ai_limit_places. List who is over 80%, who is stopped, and which portals use most.',
        '3. Call ai_ai_usage_report for what the money went on: feature, app and device. If unpriced_models is not empty, say the cost is a floor.',
        '4. Call ai_ai_subscription_report and show it apart: that work ran on people’s own AI subscriptions and costs Duncit nothing except duncit_cost_usd.',
        '5. Call ai_ai_limit_requests_table filtered to PENDING. For each, show who, how much, why and what they used, and recommend an answer with your reason.',
        `6. Change nothing yet. After I say yes to one answer or one limit, run exactly that one (ai_decide_ai_limit_request or ai_set_ai_limit) with ${META_CONFIRM}: true and ${META_REASON}, and show the result.`,
        DATA_RULE
      ),
  },
];
