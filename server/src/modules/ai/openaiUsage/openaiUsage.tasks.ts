import type { OpenAiModelKind } from '@modules/ai/openaiModels/openaiModels.types';

/**
 * The catalogue of every OpenAI task the product runs.
 *
 * A task key is what the AI portal groups spend by, so it names the FEATURE
 * ("screen a pod for policy violations"), not the code path. Adding a new
 * OpenAI call means adding its key here first — `openaiChat` refuses an unknown
 * key, which is what stops a new feature from spending money under a blank
 * label nobody can attribute.
 *
 * It is also the AI Features registry: every key here gets an On/Off switch in
 * the AI portal (`aiFeature` module), checked by `openaiChat` before it calls.
 *
 * `module` is the owning area, and is the only grouping the dashboard offers
 * above task level; keep the set small enough to read in one glance.
 */

export interface OpenAiTaskMeta {
  /**
   * The kind of model it needs, which decides the Tech portal default it runs
   * on when it names no model of its own. Omitted means CHAT.
   */
  kind?: OpenAiModelKind;
  /** What this call does, in the words someone reading a bill would use. */
  label: string;
  /** Owning area — the dashboard's second grouping. */
  module: string;
  /** Where the feature lives and what it does, for the AI Features console. */
  description: string;
  /**
   * What the product does instead while the feature is switched off in the AI
   * portal. Every call site already handles a refused call (a missing key, an
   * outage); switching a feature off takes that same path, so this sentence
   * describes the fallback that exists, not a new one.
   */
  when_off: string;
}

const ADMIN_ERROR =
  'The action shows an error saying the AI feature is switched off; nothing is generated.';
const MARKETING_ERROR = 'The Marketing portal shows an error saying AI is unavailable.';
const TECH_ERROR = 'The Tech portal shows an error saying the AI feature is switched off.';
const TESTS_ERROR = 'The Tests console shows an error saying the AI feature is switched off.';
const WORKFLOW_FAILS = 'The step fails and follows its own error setting: stop, carry on, or its error exit.';
const REASON_ACCEPTED = 'Every reason is accepted, exactly as during an AI outage.';

export const OPENAI_TASKS = {
  'ai.dummy_data': {
    label: 'Dummy data fill',
    module: 'Admin Tools',
    description: 'Fills admin forms with realistic sample values ("Fill with AI").',
    when_off: ADMIN_ERROR,
  },
  'ai.product_copy': {
    label: 'Product description',
    module: 'Admin Tools',
    description: 'Writes product descriptions from the product name and details.',
    when_off: ADMIN_ERROR,
  },
  'ai.location_areas': {
    label: 'City zones fill',
    module: 'Admin Tools',
    description: 'Suggests the areas and zones of a city when one is set up.',
    when_off: ADMIN_ERROR,
  },
  'ai.admin_chat': {
    label: 'Admin assistant chat',
    module: 'Admin Tools',
    description: 'The free-form assistant chat inside the admin tools.',
    when_off: ADMIN_ERROR,
  },
  'ai.email_mjml': {
    label: 'Email template MJML',
    module: 'Admin Tools',
    description: 'Drafts email template markup for the Communications portal.',
    when_off: ADMIN_ERROR,
  },
  'communications.warmup_compose': {
    label: 'Email warm-up mail',
    module: 'Communications',
    description: 'Writes each new warm-up email (subject and body) a pool mailbox sends, in Communications › Email › Warm-up.',
    when_off: 'No new warm-up mail is sent; each skipped send is logged with the reason in the warm-up logs.',
  },
  'communications.warmup_reply': {
    label: 'Email warm-up reply',
    module: 'Communications',
    description: 'Writes the reply a pool mailbox sends back in the same thread, in Communications › Email › Warm-up.',
    when_off: 'Warm-up mail is still opened and rescued from Spam, but no reply is sent; each skipped reply is logged.',
  },
  'ai.rich_text': {
    label: 'Rich text improvement',
    module: 'Portal Tools',
    description: '"Improve with AI" on rich-text editors across the portals.',
    when_off: ADMIN_ERROR,
  },
  'ai.prompt_quality': {
    label: 'Prompt quality score',
    module: 'Portal Tools',
    description: 'Scores an AI Library prompt out of 100 and lists what to improve, on its detail view in the AI portal.',
    when_off: 'The prompt detail view says the quality score is switched off; the prompt itself is unaffected.',
  },
  'moderation.pod': {
    kind: 'VISION',
    label: 'Pod moderation scan',
    module: 'Moderation',
    description: "Screens a pod's text and images for policy violations when it is created or edited.",
    when_off:
      'Pods are screened by the rule-based checks only; the AI review is skipped and never blocks the pod.',
  },
  'moderation.product': {
    kind: 'VISION',
    label: 'Product moderation scan',
    module: 'Moderation',
    description: "Screens a product's name, variants and images for policy violations.",
    when_off:
      'Products are screened by the rule-based checks only; the AI review is skipped and never blocks the product.',
  },
  'moderation.meeting_reason': {
    label: 'Meeting reason check',
    module: 'Moderation',
    description: 'Checks that a meeting cancel/reschedule reason is genuine text.',
    when_off: REASON_ACCEPTED,
  },
  'moderation.callback_reason': {
    label: 'Callback reason check',
    module: 'Moderation',
    description: 'Checks that a support callback request reason is genuine text.',
    when_off: REASON_ACCEPTED,
  },
  'moderation.image_scan': {
    kind: 'VISION',
    label: 'Uploaded image scan',
    module: 'Moderation',
    description: 'Vision review of uploaded images, listed in AI Monitoring > Logs.',
    when_off: 'Uploads still succeed; each AI Monitoring row is recorded as Skipped with no risk verdict.',
  },
  'moderation.pod_audit': {
    label: 'Pod audit review',
    module: 'Moderation',
    description: 'Summarises and risk-rates each pod change in the pod audit log.',
    when_off: 'Audit rows keep the rule-based risk and summary; no AI summary is added.',
  },
  'moderation.social_comment': {
    label: 'Social comment review',
    module: 'Moderation',
    description: 'Reviews comments on Duncit social accounts in the Marketing portal.',
    when_off: 'Comments are listed without an AI verdict and the review reports why.',
  },
  'support.assistant': {
    label: 'Support chat reply',
    module: 'Support',
    description: 'First reply to members in the in-app support chat.',
    when_off: 'Every support chat is handed straight to a human agent.',
  },
  'support.mail_reply': {
    label: 'Mail auto-reply',
    module: 'Support',
    description: 'Writes the automatic reply to inbound support mail.',
    when_off: 'The rendered email template is sent instead of an AI-written reply.',
  },
  'finance.payment_evidence': {
    kind: 'VISION',
    label: 'Payment evidence check',
    module: 'Finance',
    description: 'Reads the payment id, bank reference and amount off a buyer’s payment screenshot so Finance › Failed Payments can match it to Razorpay.',
    when_off: 'Screenshot claims are left unmatched (yellow) for a person to review; transaction-id claims are still checked against Razorpay.',
  },
  'finance.failed_payment_summary': {
    label: 'Failed payment refund note',
    module: 'Finance',
    description: 'Writes a short refund / do-not-refund / needs-review note on a case in Finance › Failed Payments from its recorded facts and Razorpay’s live refund check.',
    when_off: 'The case page says the AI note is switched off; Finance decides from the case details and the Refund dialog’s live Razorpay check as before.',
  },
  'crm.lead_parse': {
    label: 'Lead text parsing',
    module: 'CRM',
    description: 'Turns pasted lead text into structured CRM lead fields.',
    when_off: 'The CRM shows an error saying the AI feature is switched off; leads are entered by hand.',
  },
  'crm.lead_chat': {
    label: 'Lead assistant chat',
    module: 'CRM',
    description: 'The assistant chat on a CRM lead.',
    when_off: 'The CRM shows an error saying the AI feature is switched off.',
  },
  'crm.call_summary': {
    label: 'Call summary',
    module: 'CRM',
    description: 'Summarises a finished CRM call from its transcript: key points, sentiment, outcome and follow-ups.',
    when_off: 'The call log shows that the summary could not be generated; the transcript and recording are still saved.',
  },
  'crm.call_assistant': {
    label: 'Call assistant turn',
    module: 'CRM',
    description: 'The AI voice agent that talks to a lead on an outbound CRM call.',
    when_off:
      'The call ends politely: the person is told the assistant is unavailable and will be called back.',
  },
  'crm.wa_tagging': {
    label: 'WhatsApp lead tagging',
    module: 'CRM',
    description: 'Tags WhatsApp groups and leads by place, kind of person and interests, in the background, when an agent starts it.',
    when_off: 'The tagging run stops with a message saying the AI feature is switched off; tags, places and lists are set by hand.',
  },
  'crm.wa_assistant': {
    label: 'WhatsApp lead assistant',
    module: 'CRM',
    description: 'Turns words into lead filters, suggests lists, drafts messages, reads a lead’s chat and explains gateway logs in CRM › WhatsApp.',
    when_off: 'These buttons say the AI feature is switched off; filters, messages and logs work by hand as before.',
  },
  'crm.lead_funnel_insights': {
    label: 'Lead funnel insights',
    module: 'CRM',
    description: 'Reads the CRM Leads Funnel’s numbers (stage counts, conversions, time in stage, stale and lost leads) and names the bottleneck and the next actions, in CRM › Leads › CRM Leads Funnel and the CRM app.',
    when_off: 'The funnel shows its numbers and the bottleneck it computes itself; the AI insights card says the feature is switched off.',
  },
  'crm.lead_stages_suggest': {
    label: 'Lead stage suggestions',
    module: 'CRM',
    description: 'Proposes a pipeline of lead stages (names, exit criteria, win chance, days in stage) for a lead type in CRM › Leads › Settings › Lead Stages; nothing is saved until a person saves it.',
    when_off: 'The Suggest with AI button says the feature is switched off; stages are edited by hand.',
  },
  'crm.lead_research_plan': {
    label: 'Lead research search plan',
    module: 'CRM',
    description: 'Turns a lead-discovery request (lead type, city, locality, category) into Google and Google Maps searches for CRM › Lead Research and MCP discovery.',
    when_off: 'Discovery still runs, with searches built from the category, keywords, locality and city as typed.',
  },
  'crm.lead_research_verify': {
    label: 'Lead research evidence reader',
    module: 'CRM',
    description: 'Reads the public text of leads a discovery job found and marks the Lead Quality Score items it proves, quoting the source.',
    when_off: 'Candidates are still saved and scored from the automatic checks; their other items stay pending for a person or MCP to verify.',
  },
  'crm.strategic_facts': {
    label: 'Strategic Onboarding fact reader',
    module: 'CRM',
    description: 'Reads public pages about a host, venue or community for Onboarding › Strategic Onboarding and copies out the events, prices, capacity, booking page and address they state, each with the exact words.',
    when_off: 'Research still finds, maps and scores partners nearby; their events, prices and capacity are shown as missing evidence.',
  },
  'crm.email_mjml': {
    label: 'CRM email template MJML',
    module: 'CRM',
    description: 'Seeds and reworks CRM outreach email templates with the CRM email theme and brand images.',
    when_off: 'The CRM shows an error saying the AI feature is switched off; templates are edited by hand.',
  },
  'marketing.social_post_analysis': {
    label: 'Social post analysis',
    module: 'Marketing',
    description: "Analyses one social post's performance in the Marketing portal.",
    when_off: MARKETING_ERROR,
  },
  'marketing.social_insights': {
    label: 'Social performance insights',
    module: 'Marketing',
    description: 'Summarises performance across the social accounts.',
    when_off: MARKETING_ERROR,
  },
  'marketing.social_ideas': {
    label: 'Social post ideas',
    module: 'Marketing',
    description: 'Generates post ideas from a brief and the best recent posts.',
    when_off: MARKETING_ERROR,
  },
  'marketing.social_post_quality': {
    label: 'Social post quality',
    kind: 'VISION',
    module: 'Marketing',
    description: 'Scores a planned or published post on the quality parameters kept in Social Calendar settings, and rewrites its text.',
    when_off: 'Posts are still written, scheduled and sent; checking one says AI is unavailable and the last score stays.',
  },
  'marketing.ig_lead_plan': {
    label: 'Instagram lead search plan',
    module: 'Marketing',
    description: 'Turns a marketer’s description of the leads they want into Google searches for Instagram profiles.',
    when_off: 'Finding Instagram leads fails with an error saying AI is unavailable; nothing is searched.',
  },
  'marketing.ig_lead_score': {
    label: 'Instagram lead scoring',
    module: 'Marketing',
    description: 'Scores each Instagram profile a search found against the brief, with the reason.',
    when_off: 'Leads are still added, unscored, with no fit reason.',
  },
  'marketing.ig_lead_message': {
    label: 'Instagram lead DM draft',
    module: 'Marketing',
    description: 'Drafts the opening DM or the next follow-up for one Instagram lead.',
    when_off: MARKETING_ERROR,
  },
  'marketing.competitor_discover': {
    label: 'Competitor discovery',
    module: 'Marketing',
    description: 'Plans the internet searches for competitors of a business, and picks the real ones from what the searches returned (Marketing › Competitors).',
    when_off: 'Finding competitors on the internet says AI is unavailable; competitors can still be added by hand.',
  },
  'marketing.competitor_context': {
    label: 'Competitor context',
    module: 'Marketing',
    description: 'Reads what one competitor published and writes what it does, for whom, at what price, and what it did lately (Marketing › Competitors).',
    when_off: 'Accounts are still read and scored; each competitor keeps its last written context.',
  },
  'marketing.competitor_compare': {
    label: 'Competitors vs Duncit',
    module: 'Marketing',
    description: 'Compares one Duncit business with its competitors from what was read: what they do, what we do, the gap and what to do about it.',
    when_off: 'Scores and charts are still worked out; running a comparison says AI is unavailable and the last one stays.',
  },
  'marketing.competitor_suggest': {
    label: 'Competitor suggestions',
    module: 'Marketing',
    description: 'Turns a comparison into action items a marketer can plan, do or dismiss (Marketing › Competitors › Suggestions).',
    when_off: 'A comparison is kept without new suggestions; suggestions can still be written by hand.',
  },
  'marketing.agent_plan': {
    label: 'Marketing agent plan',
    module: 'Marketing',
    description:
      'The plan a marketing agent (Automation › Agents) asks Claude for on each run: which tools to call, with what, and why.',
    when_off: 'Every agent run fails at its first step, recorded on Activity as "switched off"; nothing is planned or posted.',
  },
  'marketing.inbox_reply': {
    label: 'Inbox reply draft',
    module: 'Marketing',
    description: 'Drafts an answer to one comment in Social › Inbox, or a direct message from the chat or a marketer’s prompt, with Claude; a person edits it and presses Send — nothing is sent on its own.',
    when_off: 'Suggest reply shows an error saying AI is unavailable; replies can still be written and sent by hand.',
  },
  'marketing.chat_score': {
    label: 'Social chat score',
    module: 'Marketing',
    description: 'Scores each direct-message chat from 0 to 100 and says what it is (a hot lead, interest, support, a complaint, general talk or spam).',
    when_off: 'Chats are listed without a score; Score again says AI is unavailable.',
  },
  'marketing.chat_summary': {
    label: 'Social chat review',
    module: 'Marketing',
    description: 'Reviews the direct messages of a day or any dates in Marketing › Direct Messages: what was talked about, what is owed and what to do tomorrow.',
    when_off: MARKETING_ERROR,
  },
  'marketing.chat_auto_reply': {
    label: 'Social chat auto-reply',
    module: 'Marketing',
    description: 'Answers a direct-message chat by itself where a marketer turned auto-reply on, from public facts only; a draft that breaks a rule is never sent and the chat goes to a person.',
    when_off: 'No chat is answered by the AI: each one with auto-reply on is paused for a person.',
  },
  'marketing.chat_sentiment': {
    label: 'Social chat sentiment',
    module: 'Marketing',
    description: 'Reads how the person in a direct-message chat feels: a 0-100 score, the mood, its trend, how urgent it is and what to do.',
    when_off: 'Chats keep their last sentiment; Analyse again says AI is unavailable.',
  },
  'marketing.outreach_draft': {
    label: 'Outreach step draft',
    module: 'Marketing',
    description: 'Drafts the words of one step of an outreach sequence (email, WhatsApp or DM) on Claude.',
    when_off: MARKETING_ERROR,
  },
  'marketing.pod_promo': {
    label: 'Pod promotion caption',
    module: 'Marketing',
    description: 'Writes the Instagram caption and hashtags of a pod promotion post on Claude (Publishing › Pod promotions).',
    when_off: 'The built-in caption template is used: the pod title, day, time, place, price, description and the booking link.',
  },
  'marketing.pod_promo_banner': {
    label: 'Pod promotion banner words',
    module: 'Marketing',
    description: 'Writes the words on a pod promotion carousel and picks its look on Claude (Publishing › Pod promotions).',
    when_off: 'The banners use the built-in wording and the look picked from the pod category.',
  },
  'platform.release_notes': {
    label: 'Release changelog',
    module: 'Platform',
    description: 'Writes the user-facing changelog for an app release.',
    when_off: 'The mechanical changelog built from the commit list is used instead.',
  },
  'platform.stress_verdict': {
    label: 'Stress test verdict',
    module: 'Platform',
    description: 'Explains a stress-test run in the Tests console.',
    when_off: TESTS_ERROR,
  },
  'platform.server_advice': {
    label: 'Server recommendations',
    module: 'Platform',
    description: 'Recommendations from the server info history in the Tech portal.',
    when_off: TECH_ERROR,
  },
  'platform.store_release_advice': {
    label: 'Store rejection advice',
    module: 'Platform',
    description: 'Explains an App Store / Play Store rejection and how to fix it.',
    when_off: 'The release page shows empty advice with the reason it did not run.',
  },
  'platform.analytics_summary': {
    label: 'Analytics report summary',
    module: 'Platform',
    description: 'The written summary at the top of scheduled analytics report mails.',
    when_off: 'Report mails are still sent, without the AI summary.',
  },
  'platform.clickstream_root_cause': {
    label: 'Clickstream root cause reading',
    module: 'Platform',
    description: 'Writes likely explanations and next checks for a failure from its clickstream statistics (Analytics › Clickstream & Behaviour).',
    when_off: 'The root cause analysis still shows its statistics, without the AI reading.',
  },
  'localization.auto_translate': {
    label: 'Locale auto-translation',
    module: 'Platform',
    description: 'Machine-translates missing localization keys into each language.',
    when_off: 'An auto-translate run stops at its first batch and reports why; nothing is translated.',
  },
  'askbot.navigation': {
    label: 'Navigation bot answer',
    module: 'Ask Bot',
    description: 'The Ask Bot in the portal header that answers "where do I find…".',
    when_off: 'The bot is listed as unavailable and a question returns an error.',
  },
  'askbot.onboarding': {
    label: 'Onboarding AI answer',
    module: 'Ask Bot',
    description:
      'The Onboarding AI on Onboarding › Onboarding Questions (and in the Ask Bot list for the onboarding team): answers from the questions and answers the team has written.',
    when_off: 'The Onboarding AI is listed as unavailable and a question returns an error; the questions and answers stay searchable.',
  },
  'ask_duncit.chat': {
    kind: 'VISION',
    label: 'Ask Duncit answer',
    module: 'Ask Duncit',
    description: 'The Ask Duncit assistant in the member app: streamed answers and the tool calls it makes for the person.',
    when_off: 'Ask Duncit is shown as unavailable in the app and a question returns an error.',
  },
  'ask_duncit.evaluate': {
    label: 'Ask Duncit answer check',
    module: 'Ask Duncit',
    description: 'Scores each Ask Duncit answer for confidence and spots questions that are not about Duncit.',
    when_off: 'Answers are saved without a confidence score or an out-of-context flag.',
  },
  'ask_duncit.summarize': {
    label: 'Ask Duncit memory',
    module: 'Ask Duncit',
    description: 'Titles a new Ask Duncit conversation and condenses long ones into a short memory.',
    when_off: 'Conversations are titled from the first question and long ones replay only their latest turns.',
  },
  'ask_duncit.transcribe': {
    kind: 'TRANSCRIPTION',
    label: 'Ask Duncit voice input',
    module: 'Ask Duncit',
    description: 'Turns a voice message recorded in Ask Duncit into text.',
    when_off: 'The microphone button reports that voice input is unavailable.',
  },
  'ask_duncit.speak': {
    kind: 'SPEECH',
    label: 'Ask Duncit read-aloud',
    module: 'Ask Duncit',
    description: 'Reads an Ask Duncit answer aloud.',
    when_off: 'The read-aloud button reports that voice output is unavailable.',
  },
  'intel.chat': {
    kind: 'VISION',
    label: 'Duncit Intel answer',
    module: 'Duncit Intel',
    description: 'The Duncit Intel console (intel.duncit.com): streamed answers to staff questions and the searches, database reads and MCP calls they make.',
    when_off: 'The Intel chat shows an error saying the AI feature is switched off; nothing is answered.',
  },
  'intel.title': {
    label: 'Duncit Intel chat title',
    module: 'Duncit Intel',
    description: 'Names a new Duncit Intel conversation from its first question.',
    when_off: 'New conversations are titled from the first words of the question.',
  },
  'intel.embed': {
    kind: 'EMBEDDING',
    label: 'Duncit Intel indexing',
    module: 'Duncit Intel',
    description: 'Embeds files, code, Slack, Gmail and database schemas for Duncit Intel search, and each search query.',
    when_off: 'Syncs and uploads fail to index and searches return an error; nothing new is searchable.',
  },
  'intel.ocr': {
    kind: 'VISION',
    label: 'Duncit Intel image text',
    module: 'Duncit Intel',
    description: 'Reads the text in images uploaded to the Duncit Intel Media Manager so they can be searched.',
    when_off: 'Images are stored but marked as not indexed.',
  },
  'workflow.compose': {
    label: 'Workflow: AI writes',
    module: 'Workflows',
    description: 'A workflow step that writes a text or data (Workflows console).',
    when_off: WORKFLOW_FAILS,
  },
  'workflow.decide': {
    label: 'Workflow: AI decides',
    module: 'Workflows',
    description: 'A workflow step that picks one of its options and says why.',
    when_off: WORKFLOW_FAILS,
  },
  'workflow.agent': {
    label: 'Workflow: AI agent',
    module: 'Workflows',
    description: 'A workflow step that reaches a goal by itself with Duncit tools.',
    when_off: WORKFLOW_FAILS,
  },
  'workflow.build': {
    label: 'Workflow builder',
    module: 'Workflows',
    description: 'Draws or changes a workflow from a description in words.',
    when_off: 'Build with AI shows an error saying the AI feature is switched off; workflows can still be drawn by hand.',
  },
  'workflow.improve': {
    label: 'Workflow improvements',
    module: 'Workflows',
    description: 'Suggests how to make a workflow better from how it ran.',
    when_off: 'The suggestions button shows an error saying the AI feature is switched off.',
  },
  'speech.transcribe': {
    kind: 'TRANSCRIPTION',
    label: 'Paid transcription',
    module: 'Speech Intelligence',
    description: 'Recordings an administrator chose, or allowed as a fallback, to send to OpenAI instead of the self-hosted engine.',
    when_off: 'OpenAI is not offered as a transcription provider; the self-hosted engine is unaffected.',
  },
  'notetaker.notes': {
    label: 'Meeting notes',
    module: 'Meeting Notetaker',
    description: 'Turns a recorded meeting transcript into a summary, decisions, action items, blockers and follow-ups for the AI, CRM, Onboarding and Employee consoles.',
    when_off: 'Meetings are still recorded and transcribed; the notes say they are switched off and can be made later.',
  },
  'speech.analyze': {
    label: 'Conversation analysis',
    module: 'Speech Intelligence',
    description: 'Reads a finished transcript: summary, action items, coaching notes and the communication quality score.',
    when_off: 'The transcript is still made and kept; the analysis says it is switched off.',
  },
  'chat.transcribe': {
    kind: 'TRANSCRIPTION',
    label: 'Portal chat voice input',
    module: 'Portal chats',
    description: 'Turns words spoken into a staff portal chat microphone (Reel Studio, Direct Messages, CRM Ask AI, Support live chat, Slack, staff chat) into text, in the Live + accuracy check mode.',
    when_off: 'The microphone still writes live words where the browser can; the accuracy check reports that voice input is unavailable.',
  },
  'intel.transcribe': {
    kind: 'TRANSCRIPTION',
    label: 'Duncit Intel voice input',
    module: 'Duncit Intel',
    description: 'Turns a question spoken into the Duncit Intel microphone into text.',
    when_off: 'The microphone reports that voice input is unavailable.',
  },
  'agent.console': {
    label: 'Agent console turn',
    module: 'Agent',
    description: 'Plans the action for a staff request typed into the Agent console.',
    when_off: 'The Agent console shows an error saying the AI feature is switched off.',
  },
  'automation.compose': {
    label: 'Automation AI reply',
    module: 'Automation',
    description: 'The "AI reply" step in WhatsApp/Email automation flows.',
    when_off: 'The step is recorded as failed with an empty reply and the flow carries on.',
  },
  'automation.classify': {
    label: 'Automation AI sorting',
    module: 'Automation',
    description: 'The "AI sort" step that routes an inbound message to a flow branch.',
    when_off: 'The step is recorded as failed and the message takes the "Anything else" exit.',
  },
  'reels.director': {
    label: 'Reel Studio edit',
    module: 'Reel Studio',
    description: 'Turns a chat instruction into an edit of a Reel Studio project.',
    when_off: 'The studio chat replies that the AI feature is switched off; the project is not changed.',
  },
  'reels.ideas': {
    label: 'Reel ideas',
    module: 'Marketing',
    description: 'Suggests reel concepts — title, hook and angle — from a brief in Reel Studio.',
    when_off: 'Create with AI fails at its first step with an error saying AI is unavailable; the run records it.',
  },
  'reels.script': {
    label: 'Reel script',
    module: 'Marketing',
    description: 'Writes a reel script — hooks, scenes with shot notes and a closing line — from a chosen concept.',
    when_off: 'Create with AI fails at its first step with an error saying AI is unavailable; the run records it.',
  },
  'reels.variants': {
    label: 'Reel captions per network',
    module: 'Marketing',
    description: 'Writes the caption, hashtags and title for a reel on each network it is going to, within that network’s limits.',
    when_off: MARKETING_ERROR,
  },
  'video.plan': {
    kind: 'REASONING',
    label: 'Deep Think video plan',
    module: 'Marketing',
    description: 'Plans a marketing video from an idea — strategy, hook, scene prompts, captions and call to action — in Video Generation.',
    when_off: 'Deep Think fails with an error saying AI is unavailable; the video keeps its earlier plan.',
  },
  'video.review': {
    kind: 'REASONING',
    label: 'Deep Think video review',
    module: 'Marketing',
    description: 'Marks a planned video on hook, clarity, visuals, call to action and platform fit.',
    when_off: 'The plan is kept without a prompt score.',
  },
  'reels.recommend': {
    label: 'Next reel recommendation',
    module: 'Marketing',
    description: 'Reads a posted reel’s numbers against the account’s recent posts and recommends what to make next.',
    when_off: MARKETING_ERROR,
  },
  'simulator.script': {
    label: 'App tutorial script',
    module: 'App Web Simulator',
    description: 'Writes the narration of a simulator recording from its chapters and presses.',
    when_off: TECH_ERROR,
  },
  'simulator.translate': {
    label: 'App tutorial captions',
    module: 'App Web Simulator',
    description: 'Translates the captions of a simulator video.',
    when_off: TECH_ERROR,
  },
  'video_captions.translate': {
    label: 'Video captions translation',
    module: 'Website',
    description:
      'Translates the auto-made subtitles of a Learning or an app promo video into the other language (English ↔ Hindi) for duncit.com/apps and the apps’ Learnings players.',
    when_off: 'Only the spoken language gets subtitles; the other language’s track is marked failed and can be written by hand in the Website portal.',
  },
  'search.global_plan': {
    label: 'Header search: understand the question',
    module: 'Platform',
    description: 'The AI mode of the header search turns a question in plain words (Hindi, Hinglish or English) into the searches to run across the consoles.',
    when_off: 'The AI mode of the header search shows that AI is switched off; the normal search keeps working.',
  },
  'search.global_summary': {
    label: 'Header search: short answer',
    module: 'Platform',
    description: 'Writes the one-paragraph answer above the results of an AI header search.',
    when_off: 'The AI search shows its results without the written answer.',
  },
  'venue_reputation.reply': {
    label: 'Venue review reply draft',
    module: 'Venue Studio',
    description: 'Drafts an owner reply to one Google review, when the venue asks, in the review\'s language. A person approves it before anything is posted.',
    when_off: 'Venues write their review replies by hand; the rest of Reputation keeps working.',
  },
  'venue_reputation.resolution': {
    label: 'Venue complaint next steps',
    module: 'Venue Studio',
    description: 'Suggests next steps for one low-rated Duncit feedback, for the venue\'s staff only.',
    when_off: 'Complaints are handled without the suggestion.',
  },
  'venue_reputation.improvements': {
    label: 'Venue improvement ideas',
    module: 'Venue Studio',
    description: 'Lists improvement ideas from a venue\'s last 90 days of Duncit feedback, when the venue asks. The same feedback answers from the saved result.',
    when_off: 'The dashboard shows the categories to improve, worked out without AI.',
  },
  'host_venue.existence_check': {
    label: 'External venue existence check',
    module: 'Pods',
    description: "Scores how likely it is that an external venue exists, from what the host typed and web search results. A person still decides.",
    when_off: 'External venue reviews show no AI confidence; the Google check and the manual review keep working.',
  },
  'table.ai_search': {
    label: 'Table search: understand the words',
    module: 'Platform',
    description: "The AI option of a table's search box turns what a person types (Hindi, Hinglish or English) into the table's own column filters and a keyword.",
    when_off: "The table's AI search says AI is switched off and searches the typed words as an ordinary keyword search.",
  },
  'learning.ask': {
    label: 'Learning: ask AI about the videos',
    module: 'Learning',
    description:
      "Answers a staff member's question in the Learning portal's Ask AI chat from the saved subtitles of the Learning videos they may watch, the ones they watched first, in the language of the question.",
    when_off: 'The Ask AI chat says AI is switched off; the videos, the transcript search and everything else in the Learning portal keep working.',
  },
} as const satisfies Record<string, OpenAiTaskMeta>;

export type OpenAiTaskKey = keyof typeof OPENAI_TASKS;

export const OPENAI_TASK_KEYS = Object.keys(OPENAI_TASKS) as OpenAiTaskKey[];

/** The kind of model a task runs on. */
export function openAiTaskKind(key: OpenAiTaskKey): OpenAiModelKind {
  const meta: OpenAiTaskMeta = OPENAI_TASKS[key];
  return meta.kind ?? 'CHAT';
}

/** Narrow a client-supplied key to the catalogue — an unknown key is not a feature. */
export const isOpenAiTaskKey = (key: string): key is OpenAiTaskKey =>
  Object.hasOwn(OPENAI_TASKS, key);

/** The catalogue as the filter options the Logs page renders. */
export const openAiTaskOptions = () =>
  OPENAI_TASK_KEYS.map((key) => ({
    key,
    label: OPENAI_TASKS[key].label,
    module: OPENAI_TASKS[key].module,
  }));

export const openAiModules = () =>
  Array.from(new Set(OPENAI_TASK_KEYS.map((key) => OPENAI_TASKS[key].module))).sort((a, b) =>
    a.localeCompare(b),
  );
