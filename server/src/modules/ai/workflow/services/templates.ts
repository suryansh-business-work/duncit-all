import type { WorkflowInput } from '../graph/graph.types';
import { defaultConfig, nodeKind } from '../graph/nodeKinds';
import type { Drawing } from './definitions.service';

/**
 * Ready workflows to start from: real Duncit jobs people repeat. A copy is a
 * draft of one's own to change. templates.unit.test proves every one is valid
 * against the real tools.
 */

export interface WorkflowTemplate {
  key: string;
  name: string;
  description: string;
  /** Which area of Duncit it is for. */
  area: string;
  drawing: Required<Drawing>;
}

type Step = [id: string, kind: string, title: string, config?: Record<string, unknown>];
type Arrow = [source: string, target: string, exit?: string];

const COLUMN = 340;
const ROW = 210;

const input = (key: string, label: string, rest: Partial<WorkflowInput> = {}): WorkflowInput => ({ key, label, type: 'TEXT', required: false, default_value: '', help: '', options: [], ...rest });

function drawing(inputs: WorkflowInput[], columns: Step[][], arrows: Arrow[]): Required<Drawing> {
  const placed: Step[][] = [[['start', 'start', 'Start']], ...columns];
  return {
    inputs,
    nodes: placed.flatMap((column, x) =>
      column.map(([id, kind, title, config], y) => ({ id, kind, title, notes: '', config: { ...defaultConfig(nodeKind(kind) as NonNullable<ReturnType<typeof nodeKind>>), ...config }, x: 40 + x * COLUMN, y: 40 + y * ROW }))
    ),
    edges: arrows.map(([source, target, exit = 'next']) => ({ id: `${source}:${exit}:${target}`, source, source_handle: exit, target })),
  };
}

const rule = (left: string, operator: string, right = '') => ({ left, operator, right });

export const WORKFLOW_TEMPLATES: readonly WorkflowTemplate[] = [
  {
    key: 'social_plan',
    name: 'Plan social media posts',
    description: 'Writes a post a day for as many days as you ask, shows you the plan, and saves the posts as drafts in the Social Calendar.',
    area: 'Marketing',
    drawing: drawing(
      [
        input('days', 'How many days', { type: 'NUMBER', required: true, default_value: '7' }),
        input('topic', 'About', { type: 'LONG_TEXT', required: true, default_value: 'Duncit: meeting real people through pods' }),
        input('tone', 'Tone', { default_value: 'Warm, simple and friendly' }),
      ],
      [
        [['accounts', 'tool', 'Read the connected accounts', { tool: 'marketing_social_accounts', args: {}, on_empty: 'fail' }]],
        [['account_ids', 'transform', 'Keep their ids', { operation: 'MAP', source: '{{steps.accounts}}', path: 'id' }]],
        [['write', 'ai_compose', 'Write the posts', { format: 'JSON', prompt: 'Write {{input.days}} social media posts, one a day starting tomorrow, about: {{input.topic}}. Tone: {{input.tone}}. Each stands on its own and ends with a question or a call to join a pod.', shape: '{"posts": [{"day": "YYYY-MM-DD", "text": "the post with hashtags"}]}', retries: 1 }]],
        [['check', 'approval', 'Look at the plan', { title: 'Save these {{steps.write.posts | count}} posts as drafts?', message: '{{steps.write.posts | json}}' }]],
        [['each_post', 'loop', 'For each post', { items: '{{steps.write.posts}}', max_items: 31, stop_on_error: false }], ['dropped', 'end', 'Not wanted', { message: 'The plan was rejected.' }]],
        [['save', 'tool', 'Save the draft', { tool: 'marketing_create_scheduled_social_post', args: { input: { text: '{{item.text}}', mode: 'DRAFT', account_ids: '{{steps.account_ids}}' } } }], ['finish', 'end', 'Done', { output: '{{steps.each_post}}', message: '{{steps.each_post.count}} drafts saved.' }]],
      ],
      [['start', 'accounts'], ['accounts', 'account_ids'], ['account_ids', 'write'], ['write', 'check'], ['check', 'each_post', 'approved'], ['check', 'dropped', 'rejected'], ['each_post', 'save', 'each'], ['each_post', 'finish', 'done']]
    ),
  },
  {
    key: 'find_leads',
    name: 'Find new leads',
    description: 'Searches for new leads of one kind in a city, waits for the search, and tells you who was found. Nobody is added to the CRM.',
    area: 'CRM',
    drawing: drawing(
      [
        input('lead_type', 'Lead type', { type: 'SELECT', required: true, default_value: 'VENUE_LEAD', options: ['HOST_LEAD', 'VENUE_LEAD', 'COMMUNITY_LEAD', 'CREATOR_LEAD', 'ECOMM_LEAD'] }),
        input('city', 'City', { required: true, default_value: 'Lucknow' }),
        input('category', 'What kind', { default_value: 'cafes' }),
        input('count', 'How many', { type: 'NUMBER', default_value: '10' }),
      ],
      [
        [['search', 'tool', 'Start the search', { tool: 'discover_external_leads', args: { lead_type: '{{input.lead_type}}', city: '{{input.city}}', category: '{{input.category}}', target_count: '{{input.count}}' } }]],
        [['wait', 'delay', 'Give it time', { mode: 'FOR', amount: 10, unit: 'MINUTES' }]],
        [['found', 'tool', 'Read what it found', { tool: 'get_lead_search_job_status', args: { job_id: '{{steps.search.id}}' } }]],
        [['summary', 'ai_compose', 'Sum up the leads', { prompt: 'List the best leads found, one a line: name, why it fits, contact and score. Search result: {{steps.found | json}}' }]],
        [['tell', 'notify', 'Tell me', { title: 'New leads in {{input.city}}', body: '{{steps.summary}}' }]],
        [['finish', 'end', 'Done', { output: '{{steps.summary}}' }]],
      ],
      [['start', 'search'], ['search', 'wait'], ['wait', 'found'], ['found', 'summary'], ['summary', 'tell'], ['tell', 'finish']]
    ),
  },
  {
    key: 'daily_brief',
    name: 'Daily Duncit brief',
    description: 'Reads marketing, failed payments, open tickets and bugs side by side, and sends one short brief of what needs attention.',
    area: 'Everything',
    drawing: drawing(
      [input('days', 'Marketing figures of the last days', { type: 'NUMBER', default_value: '1' })],
      [
        [
          ['marketing', 'tool', 'Marketing figures', { tool: 'marketing_marketing_dashboard', args: { days: '{{input.days}}' }, on_error: 'continue' }],
          ['payments', 'tool', 'Failed payments', { tool: 'finance_failed_payments_table', args: { query: { page_size: 20 } }, on_error: 'continue' }],
          ['tickets', 'tool', 'Open tickets', { tool: 'support_tickets', args: { status: 'OPEN', page_size: 20 }, on_error: 'continue' }],
          ['bugs', 'tool', 'Newest bugs', { tool: 'logs_bugs_table', args: { query: { page_size: 20 } }, on_error: 'continue' }],
        ],
        [['together', 'merge', 'Together']],
        [['brief', 'ai_compose', 'Write the brief', { prompt: 'Write a brief for the Duncit team: what needs attention today, most important first, then the figures. Short. Marketing: {{steps.marketing | json}} Failed payments: {{steps.payments | json}} Open tickets: {{steps.tickets | json}} Bugs: {{steps.bugs | json}}', retries: 1 }]],
        [['tell', 'notify', 'Send it', { channel: 'BOTH', title: 'Duncit brief, {{today}}', body: '{{steps.brief}}' }]],
        [['finish', 'end', 'Done', { output: '{{steps.brief}}' }]],
      ],
      [['start', 'marketing'], ['start', 'payments'], ['start', 'tickets'], ['start', 'bugs'], ['marketing', 'together'], ['payments', 'together'], ['tickets', 'together'], ['bugs', 'together'], ['together', 'brief'], ['brief', 'tell'], ['tell', 'finish']]
    ),
  },
  {
    key: 'ticket_triage',
    name: 'Support ticket triage',
    description: 'Goes through the open tickets one by one. AI decides how urgent each is and you are told about the urgent ones. Correct a decision and it learns.',
    area: 'Support',
    drawing: drawing(
      [input('count', 'How many tickets', { type: 'NUMBER', default_value: '15' })],
      [
        [['tickets', 'tool', 'Open tickets', { tool: 'support_tickets', args: { status: 'OPEN', page_size: '{{input.count}}' }, on_empty: 'branch' }]],
        [['each_ticket', 'loop', 'For each ticket', { items: '{{steps.tickets}}', max_items: 50, stop_on_error: false, collect: '{{steps.urgency}}' }], ['none', 'end', 'No open tickets', { message: 'There are no open tickets.' }]],
        [['urgency', 'ai_decision', 'How urgent is it?', { question: 'How urgent is this support ticket?', context: '{{item | json}}', options: [{ key: 'urgent', label: 'Needs a person today', when: 'money, safety, a pod within 24 hours, or an angry member' }, { key: 'normal', label: 'Can wait its turn', when: 'a question or a small problem' }, { key: 'spam', label: 'Not a real ticket', when: 'advertising, nonsense or a test' }], min_confidence: 0.5, when_unsure: 'first' }], ['finish', 'end', 'Done', { output: '{{steps.each_ticket}}', message: '{{steps.each_ticket.count}} tickets read.' }]],
        [['tell', 'notify', 'Tell me', { title: 'Urgent ticket: {{item.subject}}', body: '{{steps.urgency.reasoning}}' }]],
      ],
      [['start', 'tickets'], ['tickets', 'each_ticket'], ['tickets', 'none', 'empty'], ['each_ticket', 'urgency', 'each'], ['urgency', 'tell', 'urgent'], ['each_ticket', 'finish', 'done']]
    ),
  },
  {
    key: 'bug_audit',
    name: 'Bug audit',
    description: 'Checks that there are not more open bugs than you allow. When there are, AI says which to fix first and the team is told.',
    area: 'Tech',
    drawing: drawing(
      [input('limit', 'Most open bugs allowed', { type: 'NUMBER', default_value: '10' })],
      [
        [['bugs', 'tool', 'Open bugs', { tool: 'logs_bugs_table', args: { query: { page_size: 50, filters: [{ field: 'status', op: 'eq', value: 'OPEN' }] } } }]],
        [['check', 'assert', 'Within the limit?', { rules: [rule('{{steps.bugs.total}}', 'lte', '{{input.limit}}')], message: '{{steps.bugs.total}} bugs are open.' }]],
        [['fine', 'end', 'Passed', { output: { open_bugs: '{{steps.bugs.total}}', passed: true }, message: 'The audit passed.' }], ['plan', 'ai_compose', 'What to fix first', { prompt: 'These bugs are open. Say which five to fix first and why, one a line: {{steps.bugs | json}}' }]],
        [['tell', 'notify', 'Tell the team', { channel: 'BOTH', title: 'Bug audit failed: {{steps.bugs.total}} open', body: '{{steps.plan}}' }]],
        [['failed', 'end', 'Failed', { status: 'FAILED', output: '{{steps.plan}}', message: '{{steps.bugs.total}} bugs are open, more than {{input.limit}}.' }]],
      ],
      [['start', 'bugs'], ['bugs', 'check'], ['check', 'fine', 'pass'], ['check', 'plan', 'fail'], ['plan', 'tell'], ['tell', 'failed']]
    ),
  },
  {
    key: 'competitor_week',
    name: 'Weekly competitor review',
    description: 'Puts the competitor scores beside what Duncit Intel knows, and an agent writes what changed and what to do about it.',
    area: 'Marketing',
    drawing: drawing(
      [],
      [
        [['scores', 'tool', 'Competitor scores', { tool: 'marketing_competitor_dashboard', args: {}, on_error: 'continue' }], ['known', 'intel_search', 'What Intel knows', { query: 'competitor changes, offers and complaints', sources: ['COMPETITORS'], on_error: 'continue' }]],
        [['together', 'merge', 'Together']],
        [['review', 'ai_agent', 'Write the review', { goal: 'Write a one-page review for the Duncit team: where we lead, where we trail, what changed, and three things to do this week. Read more with tools when you need it.', context: 'Scores: {{steps.scores | json}} Known: {{steps.known | json}}', categories: ['marketing'], max_steps: 8 }]],
        [['tell', 'notify', 'Send it', { channel: 'BOTH', title: 'Competitor review, {{today}}', body: '{{steps.review}}' }]],
        [['finish', 'end', 'Done', { output: '{{steps.review}}' }]],
      ],
      [['start', 'scores'], ['start', 'known'], ['scores', 'together'], ['known', 'together'], ['together', 'review'], ['review', 'tell'], ['tell', 'finish']]
    ),
  },
  {
    key: 'goal',
    name: 'Give an agent a goal',
    description: 'Say what you want done anywhere in Duncit. The agent finds the tools and does it; risky changes wait for your approval.',
    area: 'Everything',
    drawing: drawing(
      [input('goal', 'The goal', { type: 'LONG_TEXT', required: true, help: 'What must be reached, and how to know it is done.' }), input('changes', 'It may change data', { type: 'BOOLEAN', default_value: 'false' })],
      [
        [['may_change', 'condition', 'May it change data?', { rules: [rule('{{input.changes}}', 'is_true')] }]],
        [['act', 'ai_agent', 'Agent with changes', { goal: '{{input.goal}}', allow_changes: true, max_steps: 20 }], ['read', 'ai_agent', 'Agent, reading only', { goal: '{{input.goal}}', max_steps: 15 }]],
        [['finish', 'merge', 'Either way', { wait: 'any' }]],
        [['end', 'end', 'Done']],
      ],
      [['start', 'may_change'], ['may_change', 'act', 'yes'], ['may_change', 'read', 'no'], ['act', 'finish'], ['read', 'finish'], ['finish', 'end']]
    ),
  },
];

export const findTemplate = (key: string): WorkflowTemplate | undefined => WORKFLOW_TEMPLATES.find((template) => template.key === key);
