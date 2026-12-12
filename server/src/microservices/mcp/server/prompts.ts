import { GATEWAY_ENDPOINT, META_CONFIRM, META_REASON } from '../mcp.constants';
import { CREATIVE_RUBRIC } from '../tools/marketing/social-media.shared';
import { AI_LIMIT_PROMPTS } from './ai-limits';
import { CAMPAIGN_PROMPTS } from './campaign-prompts';
import { COMPETITOR_PROMPTS } from './competitor-rules';
import { LEAD_FUNNEL_PROMPTS } from './lead-funnel-rules';
import { WEBSITE_EXPERIENCE_PROMPTS } from './website-experience-rules';
import { WORKFLOW_PROMPTS } from './workflow-rules';
import { DATA_RULE, lines, promptValue, type McpPrompt } from './prompt-kit';
import { SIMULATOR_PROMPTS } from './simulator-rules';

/** The mobile applications an `app` argument may name: the member app, Duncit CRM and the five studio apps. */
const APP_CHOICES = 'DUNCIT, CRM, VENUE, HOST, CLUB, BRAND or GIG';

/**
 * Ready-made instructions (MCP prompts) — the "commands" a person picks in
 * Claude, ChatGPT or Gemini instead of typing the steps: audit the tools,
 * audit pod timings, create a pod, join a pod, show my activity, run the
 * self-test. Each names the exact tools to use, so a model does not have to
 * guess, and each says where it must stop and ask the person.
 *
 * `tools` lists every tool a prompt names; a test proves each one exists.
 */

export { promptValue, type McpPrompt, type PromptArgument } from './prompt-kit';

export const MCP_PROMPTS: readonly McpPrompt[] = [
  {
    name: 'audit_tools',
    title: 'Audit the MCP tools',
    description: 'Which Duncit MCP tools exist, which I can use, and why the rest are hidden.',
    arguments: [],
    tools: ['mcp_audit_tools', 'mcp_list_tools'],
    render: () =>
      lines(
        'Audit the Duncit MCP tools for me.',
        '1. Call mcp_audit_tools with scope "mine".',
        '2. Show a table of categories with total tools and how many are read-only, write and destructive.',
        '3. Tell me how many tools I can use, how many are hidden and why (switched off, read-only connection, writes disabled, no console access).',
        '4. List the API operations deliberately not exposed, grouped by reason.',
        '5. Offer to list any category in full with mcp_list_tools.',
        DATA_RULE
      ),
  },
  {
    name: 'list_all_tools',
    title: 'List all tools',
    description: 'Every tool I can use, grouped by category.',
    arguments: [{ name: 'category', description: 'Only this category (e.g. pods, finance).' }],
    tools: ['mcp_list_tools'],
    render: (args) =>
      lines(
        `List every MCP tool I can use${promptValue(args.category) ? ` in the "${promptValue(args.category)}" category` : ''}.`,
        `Call mcp_list_tools with endpoint "${GATEWAY_ENDPOINT}"${promptValue(args.category) ? ` and category "${promptValue(args.category)}"` : ''}, page_size 200, and keep calling with the next page until you have every page.`,
        'Group the tools by category; for each show its name, risk and one-line summary.'
      ),
  },
  {
    name: 'audit_pod_timings',
    title: 'Audit pod timings',
    description: 'Check every pod in a window has a correct schedule, and explain each problem.',
    arguments: [
      { name: 'from', description: 'Start of the window (ISO date). Default: 30 days ago.' },
      { name: 'to', description: 'End of the window (ISO date). Default: 60 days ahead.' },
      { name: 'venue_id', description: 'Only one venue.' },
      { name: 'min_duration_minutes', description: 'Flag pods shorter than this.' },
      { name: 'max_duration_minutes', description: 'Flag pods longer than this.' },
    ],
    tools: ['pods_audit_timings', 'pods_pod'],
    render: (args) => {
      const options = ['from', 'to', 'venue_id', 'min_duration_minutes', 'max_duration_minutes']
        .filter((key) => promptValue(args[key]))
        .map((key) => `${key} = ${promptValue(args[key])}`);
      return lines(
        'Audit the timing of every pod and tell me which are wrong.',
        `1. Call pods_audit_timings${options.length ? ` with ${options.join(', ')}` : ''} (numbers as numbers).`,
        '2. Start with the summary: pods checked, errors, warnings, and the count per check. Say if the window was not fully read.',
        '3. List every error with the pod title, its start and end, and what is wrong in plain words.',
        '4. Summarise warnings by check; list overlaps as pairs of pods.',
        '5. For anything unclear, read the pod with pods_pod.',
        '6. Suggest how to fix each problem, but do NOT change any pod unless I explicitly ask.',
        DATA_RULE
      );
    },
  },
  {
    name: 'explain_pod_money',
    title: 'Explain a pod’s money',
    description: 'Where one pod’s money goes: host, venue, club admin, Duncit and the GST, each on its own.',
    arguments: [{ name: 'pod', description: 'The pod’s title or id.' }],
    tools: ['pods_pods_table', 'pods_money_split'],
    render: (args) =>
      lines(
        `Explain where the money of ${promptValue(args.pod) ? `the pod "${promptValue(args.pod)}"` : 'a pod I name'} goes.`,
        '1. Find the pod: use its id, or search its title with pods_pods_table. If nothing or more than one matches, ask me which.',
        '2. Call pods_money_split with its pod_id.',
        '3. Say what was collected and whether the figures are live or frozen at settlement.',
        '4. Show the five rows in order as a table: title, amount, share of the collection. Under each, its lines with their formulas.',
        '5. Keep Duncit Commission & Fees and Govt Charges (GST) apart, with their notes. GST goes to the government: never add it to Duncit’s row.',
        '6. Show every amount as given. If reconciled is false, say the rows do not add back to the collection and stop there. If there is no split, give the reason.',
        DATA_RULE
      ),
  },
  {
    name: 'create_pod',
    title: 'Create a pod',
    description: 'Create a pod step by step, exactly as the console would (with its history and notifications).',
    arguments: [
      { name: 'title', description: 'What the pod is called.' },
      { name: 'club', description: 'Which club it belongs to (name).' },
      { name: 'when', description: 'When it starts and ends.' },
    ],
    tools: ['clubs_clubs_table', 'venues_venues_table', 'venues_venue_slots', 'mcp_describe_tool', 'pods_create_pod', 'pods_pod', 'pods_pod_audit_logs'],
    render: (args) =>
      lines(
        `Help me create a pod${promptValue(args.title) ? ` called "${promptValue(args.title)}"` : ''}${promptValue(args.club) ? ` in the club "${promptValue(args.club)}"` : ''}${promptValue(args.when) ? `, ${promptValue(args.when)}` : ''}.`,
        '1. Find the club with clubs_clubs_table (search by name) and confirm it with me.',
        '2. For an in-person pod, find the venue with venues_venues_table and a free slot with venues_venue_slots.',
        '3. Read the exact parameters with mcp_describe_tool name "pods_create_pod" and ask me for anything required that is still missing (description, spots, price, start and end).',
        '   A venue may be asked for free (offer model FREE) only when it is open to free bookings for initiatives (offer_free_booking is true on the venue), and a free venue makes the pod free too (pod_type FREE, no ticket price): never offer FREE to any other venue, or for a paid pod.',
        '   For a paid pod booked by an offer to another partner\'s venue, ask me for min_paid_guests (the fewest paid guests the pod goes ahead with, 1 to the spots less my own seat; if I name none, the server uses the venue\'s own minimum less my seat, which the offer quote\'s payout.min.paid_guests shows, so tell me that number before you create the pod). If fewer have paid by the booking cutoff, the pod is cancelled with a 100% refund to every guest; the server refuses a minimum at which I would take home ₹0 or less (HOST_PAYOUT_NOT_POSITIVE).',
        '   If the venue accepts offers by itself (offer_auto_accept is true on the venue) and my offer meets its minimums, the pod goes live at once and both sides get the contract: tell me that before I say yes.',
        '   If the pod is free, or its venue is asked for free (offer model FREE), first tell me Duncit allows free only for special initiatives, promotional offers or approved campaigns, that the venue must still accept a free venue and nobody can counter it, that Duncit audits every free arrangement, and that misuse can reduce account health or hold payments. Ask me why it is free (INITIATIVE, PROMOTIONAL, CAMPAIGN, or OTHER with details) and pass free_justification with accepted: true only after I accept.',
        `4. Show me the complete pod you are about to create and wait for my yes. Then call pods_create_pod with ${META_REASON} saying why.`,
        '5. Read it back with pods_pod and confirm its history row exists with pods_pod_audit_logs.',
        'If a tool answers with an error, show me the error message as it is and stop.'
      ),
  },
  {
    name: 'review_free_arrangements',
    title: 'Review free arrangements',
    description: 'Audit free pods and free venue bookings with the reason each host gave (Pods console > Free Arrangements).',
    arguments: [{ name: 'reason', description: 'Only one reason: INITIATIVE, PROMOTIONAL, CAMPAIGN or OTHER.' }],
    tools: ['pods_admin_free_arrangements_table', 'pods_pod', 'pods_pod_audit_logs'],
    render: (args) =>
      lines(
        `Review the free pods and free venue bookings${promptValue(args.reason) ? ` given the reason "${promptValue(args.reason)}"` : ''}.`,
        `1. Call pods_admin_free_arrangements_table, newest first, page_size 100${promptValue(args.reason) ? ' with a filter on reason' : ''}.`,
        '2. Group them by host and by reason; flag hosts with many free arrangements, OTHER reasons with thin details, and free venues the venue declined.',
        '3. For anything that looks like misuse, read the pod with pods_pod and its history with pods_pod_audit_logs.',
        '4. Report what you found and what you would review further, but do NOT change any pod, account or payment unless I explicitly ask.',
        DATA_RULE
      ),
  },
  {
    name: 'join_free_pod',
    title: 'Join a free pod',
    description: 'Join a free pod as yourself (paid pods are booked through checkout in the app).',
    arguments: [{ name: 'pod', description: 'The pod title or id.' }],
    tools: ['pods_pods_table', 'pods_page_state', 'pods_join_free_pod'],
    render: (args) =>
      lines(
        `Join a free pod for me${promptValue(args.pod) ? `: "${promptValue(args.pod)}"` : ''}.`,
        '1. Find it with pods_pods_table (search) and read it with pods_page_state. Check it is free (type FREE), still open (booking_open) and has seats (spots_left is not 0). If it is over (is_expired), tell me how many joined and stop. If it has already started (phase ONGOING), tell me so before asking for my yes.',
        '2. If it is paid, stop and tell me to book it through checkout in the Duncit app.',
        `3. Tell me what will happen and wait for my yes, then call pods_join_free_pod with ${META_REASON}.`,
        DATA_RULE
      ),
  },
  {
    name: 'check_pod',
    title: 'Check a pod',
    description: 'What a pod’s page shows now and what can still be done on it, or, once it is over, how many joined and what was on offer.',
    arguments: [{ name: 'pod', description: 'The pod title, id or page link.' }],
    tools: ['pods_pods_table', 'pods_page_state'],
    render: (args) =>
      lines(
        `Check a pod for me${promptValue(args.pod) ? `: "${promptValue(args.pod)}"` : ''}.`,
        '1. A page link carries both slugs (/club/<club_slug>/pod/<pod_slug>): pass them to pods_page_state. Otherwise find the pod with pods_pods_table (search), confirm which one I mean, and pass its id.',
        '2. Not over: tell me its phase, how many people are in, the spots left (spots_left null means no limit), what its shop sells and rents with prices and what is left, any note, and its chat. A pod that has started can still be booked while booking_open is true.',
        '3. Over (is_expired): give the stats text as it is ("Joined — 1 of 15") and never call it attendance, list what was on offer with prices only, and give the notes. Offer no booking, purchase or rental.',
        '4. Name every part in unavailable with its reason; a part that was not read is not an empty one.',
        DATA_RULE
      ),
  },
  {
    name: 'find_crm_leads',
    title: 'Find new CRM leads',
    description: 'Discover, verify and score new Host, Venue, Community, Creator or E-commerce leads, then add the qualified ones after you approve.',
    arguments: [
      { name: 'lead_type', description: 'HOST_LEAD, VENUE_LEAD, COMMUNITY_LEAD, CREATOR_LEAD or ECOMM_LEAD.', required: true },
      { name: 'city', description: 'City to search, e.g. Lucknow.', required: true },
      { name: 'locality', description: 'Area within the city, e.g. Gomti Nagar.' },
      { name: 'category', description: 'What kind of lead, e.g. pottery workshops, cafes, running clubs.' },
      { name: 'count', description: 'How many new leads (1-100). Default 20.' },
      { name: 'min_score', description: 'Only leads scoring at least this (0-100).' },
    ],
    tools: [
      'get_lead_quality_settings',
      'search_crm_leads',
      'discover_external_leads',
      'get_lead_search_job_status',
      'get_lead_quality_details',
      'verify_lead_evidence',
      'check_lead_duplicates',
      'save_lead_candidates',
      'add_qualified_leads',
    ],
    render: (args) => {
      const type = promptValue(args.lead_type) ?? 'VENUE_LEAD';
      const where = [promptValue(args.locality), promptValue(args.city)].filter(Boolean).join(', ');
      const count = promptValue(args.count) ?? '20';
      const min = promptValue(args.min_score);
      return lines(
        `Find ${count} new ${type} leads in ${where || 'the city I name'}${promptValue(args.category) ? ` (${promptValue(args.category)})` : ''}${min ? ` scoring at least ${min}/100` : ''}, verified and scored for the Duncit CRM.`,
        `1. Call get_lead_quality_settings for ${type}: learn every criterion, its sub-criteria keys, the mandatory gates and the minimum qualifying score.`,
        `2. Call discover_external_leads with lead_type ${type}, the city${promptValue(args.locality) ? ', locality' : ''}${promptValue(args.category) ? ', category' : ''}, target_count ${count}${min ? ` and min_score ${min}` : ''}. Tell me the searches it planned.`,
        '3. Poll get_lead_search_job_status every 20-30 seconds until it is no longer RUNNING. Report blocked or failed searches exactly as the job states them.',
        '4. For the best candidates, read get_lead_quality_details (candidate_id) and research their PENDING items on public pages you can open (official site, Instagram profile, Google Maps listing, event listings). Record each fact with verify_lead_evidence: VERIFIED only with the evidence and the source_url you opened; FAILED with the reason. Never mark anything you did not see.',
        '5. If you find more leads yourself, run check_lead_duplicates first, then queue them with save_lead_candidates including every source link. Skip anything that is a duplicate.',
        '6. Show me one table: name, type, phone/email, locality, Instagram link, score/100, classification, qualification, failed or pending gates, missing evidence and source links. Separate QUALIFIED, pending and not qualified.',
        `7. Ask me which to add. Only after I say yes, call add_qualified_leads with those candidate ids, ${META_REASON} and ${META_CONFIRM}: true; then report each outcome.`,
        'Never invent a lead, handle, phone number, email, score or evidence.',
        DATA_RULE
      );
    },
  },
  {
    name: 'review_lead_quality',
    title: 'Review CRM lead quality',
    description: 'Find CRM leads below a score or still pending verification, explain what evidence is missing, and verify what you can.',
    arguments: [
      { name: 'lead_type', description: 'One lead type, or leave empty for all five.' },
      { name: 'max_score', description: 'Leads scoring at most this. Default 59.99.' },
      { name: 'city', description: 'Only one city.' },
    ],
    tools: [
      'search_crm_leads',
      'get_lead_quality_details',
      'get_lead_verification_diagnostics',
      'get_social_profile_intelligence',
      'preview_lead_quality_recalculation',
      'verify_lead_evidence',
      'calculate_lead_quality_score',
    ],
    render: (args) =>
      lines(
        `Review the quality of my CRM leads${promptValue(args.lead_type) ? ` of type ${promptValue(args.lead_type)}` : ''}${promptValue(args.city) ? ` in ${promptValue(args.city)}` : ''} scoring at most ${promptValue(args.max_score) ?? '59.99'}.`,
        `1. Call search_crm_leads with max_score ${promptValue(args.max_score) ?? '59.99'}${promptValue(args.lead_type) ? `, lead_types [${promptValue(args.lead_type)}]` : ''}${promptValue(args.city) ? `, city ${promptValue(args.city)}` : ''}, sort SCORE_ASC, page_size 50.`,
        '2. Summarise how many leads, by type and qualification, and which gates fail most often.',
        '3. For the leads I pick, read get_lead_quality_details and get_lead_verification_diagnostics: list each criterion with maximum, earned and status, what is still missing, and any diagnostics. An API diagnostic (rate limit, expired token, missing permission) is not a quality problem — say so plainly.',
        '4. Research missing items on public pages you can open — get_social_profile_intelligence reads the lead\'s Instagram posts with their permalinks — and record what you confirm with verify_lead_evidence (source_url required for VERIFIED). Use calculate_lead_quality_score with run_external_checks true (or deep true) only when I ask to reverify, and show me preview_lead_quality_recalculation first.',
        '5. Never change a lead\'s own details here and never invent evidence.',
        DATA_RULE
      ),
  },
  {
    name: 'recalculate_lead_scores',
    title: 'Recalculate lead scores',
    description: 'Rescore every lead of one type with the published Lead Quality Score model.',
    arguments: [{ name: 'lead_type', description: 'HOST_LEAD, VENUE_LEAD, COMMUNITY_LEAD, CREATOR_LEAD or ECOMM_LEAD.', required: true }],
    tools: ['get_lead_quality_settings', 'recalculate_lead_scores', 'search_crm_leads'],
    render: (args) =>
      lines(
        `Recalculate the quality scores of every ${promptValue(args.lead_type) ?? 'VENUE_LEAD'} lead.`,
        `1. Call get_lead_quality_settings for ${promptValue(args.lead_type) ?? 'VENUE_LEAD'} and tell me which published version will be used.`,
        `2. Call recalculate_lead_scores with entity_type ${promptValue(args.lead_type) ?? 'VENUE_LEAD'} and ${META_REASON}. Report the job id and how many leads it covers; it shows in my CRM jobs drawer.`,
        '3. Afterwards, offer to show the lowest-scoring leads with search_crm_leads (sort SCORE_ASC).'
      ),
  },
  {
    name: 'move_crm_leads',
    title: 'Move CRM leads to another lead type',
    description: 'Move leads filed under the wrong lead type (e.g. hosts listed as venue leads) to the right one, after I confirm.',
    arguments: [
      { name: 'from', description: 'The lead type they are now: HOST_LEAD, VENUE_LEAD, COMMUNITY_LEAD, CREATOR_LEAD or ECOMM_LEAD.', required: true },
      { name: 'to', description: 'The lead type they should be.', required: true },
      { name: 'leads', description: 'Which leads: names, a search, or ids.' },
      { name: 'reason', description: 'Why they are moving (saved in each lead’s notes).' },
    ],
    tools: ['list_crm_leads_to_move', 'search_crm_leads', 'move_crm_leads'],
    render: (args) => {
      const from = promptValue(args.from) ?? 'VENUE_LEAD';
      const reason = promptValue(args.reason);
      const withReason = reason ? ` and reason "${reason}"` : '';
      return lines(
        `Move ${promptValue(args.leads) ?? 'the leads I pick'} from ${from} to ${promptValue(args.to) ?? 'HOST_LEAD'}.`,
        `1. Find them with list_crm_leads_to_move (from ${from}, search) and list each one: name, city, status, owner, quality score.`,
        '2. Ask me which of them to move. Never add a lead I did not pick.',
        `3. Call move_crm_leads with from, to, the picked lead_ids${withReason}, ${META_REASON}, and ${META_CONFIRM}: true only after I say yes.`,
        '4. Report per lead whether it MOVED, was SKIPPED or FAILED and why, which fields were kept in its notes (carried_fields), and its open_url.',
        DATA_RULE
      );
    },
  },
  {
    name: 'give_commission_offer',
    title: 'Give hosts or venues a commission offer',
    description: 'Draft a Loyalty commission offer, pick who gets it, and publish it only after I say yes.',
    arguments: [
      { name: 'offer', description: 'What the offer is: name, discount, which charges, pods per member, dates.' },
      { name: 'people', description: 'Who gets it: names, a group (all, new or existing hosts, all venues) or a saved audience list.' },
    ],
    tools: [
      'loyalty_create_commission_offer',
      'loyalty_commission_offer_candidates',
      'loyalty_commission_offer_groups',
      'loyalty_commission_offer_add_preview',
      'loyalty_add_commission_offer_members',
      'loyalty_set_commission_offer_status',
      'loyalty_commission_offer_members_table',
    ],
    render: (args) => {
      const offer = promptValue(args.offer);
      const people = promptValue(args.people);
      const about = offer ? `: ${offer}` : '';
      const recipients = people ? ` for ${people}` : '';
      return lines(
        `Set up a Duncit commission offer${recipients}${about}.`,
        '1. Ask me for whatever is missing: name, description, discount (1 to 100 percent), charges (PLATFORM_FEE, HOST_COMMISSION, VENUE_COMMISSION, CLUB_ADMIN), pods per member, start and end, and whether to email and WhatsApp them.',
        `2. Save it as a draft with loyalty_create_commission_offer (${META_REASON}). Nobody is told yet.`,
        '3. Find who gets it with loyalty_commission_offer_candidates or loyalty_commission_offer_groups, show me each name or group with its count, and let me choose.',
        `4. Show me loyalty_commission_offer_add_preview for exactly those, then add them with loyalty_add_commission_offer_members (${META_CONFIRM}: true after I say yes) and tell me how many matched and how many were added.`,
        `5. Show me the whole offer and how many people will be emailed and messaged. Publish it with loyalty_set_commission_offer_status, status ACTIVE and ${META_CONFIRM}: true, only after I say yes.`,
        '6. Report who was told and any message that failed, from loyalty_commission_offer_members_table.',
        DATA_RULE
      );
    },
  },
  {
    name: 'commission_offer_report',
    title: 'Commission offer report',
    description: 'What a Loyalty commission offer (or all of them) has done: who used it, what Duncit did not earn and which messages failed.',
    arguments: [{ name: 'offer', description: 'The campaign’s name or id. Leave it out for every campaign.' }],
    tools: [
      'loyalty_commission_offers_table',
      'loyalty_commission_offer_stats',
      'loyalty_commission_offer_members_table',
      'loyalty_commission_offer_usages_table',
    ],
    render: (args) => {
      const offer = promptValue(args.offer);
      return lines(
        `Report on ${offer ? `the commission offer "${offer}"` : 'Duncit’s commission offers'}.`,
        offer && '1. Find it with loyalty_commission_offers_table (query.search) and use its id as offer_id below. Ask me when more than one matches.',
        '2. Read loyalty_commission_offer_stats: who was given it, who used it, who hosted free, and what Duncit did not earn (settled pods only; pods in progress have no money yet).',
        '3. Read loyalty_commission_offer_usages_table for the pods, and say which still have to settle.',
        offer && '4. Read loyalty_commission_offer_members_table filtered by email_state FAILED, then by whatsapp_state FAILED, and list who was not reached and why.',
        'Use only figures the tools returned. Change nothing and send nothing.',
        DATA_RULE
      );
    },
  },
  {
    name: 'my_activity',
    title: 'My MCP activity',
    description: 'What I have done through MCP lately: calls, tools, errors, tokens and cost.',
    arguments: [{ name: 'days', description: 'How many days back (1–90). Default 7.' }],
    tools: ['mcp_my_usage'],
    render: (args) =>
      lines(
        `Show my MCP activity for the last ${promptValue(args.days) ?? '7'} days.`,
        'Call mcp_my_usage, then summarise: total calls, errors and blocked calls, estimated tokens and cost, my top tools, which AI apps I used, and calls per day.'
      ),
  },
  {
    name: 'run_self_test',
    title: 'Run the MCP self-test',
    description: 'Prove every tool is well-formed and every API operation is valid on the live server.',
    arguments: [{ name: 'category', description: 'Only this category.' }],
    tools: ['mcp_self_test'],
    render: (args) =>
      lines(
        `Run the MCP self-test${promptValue(args.category) ? ` for the "${promptValue(args.category)}" category` : ''} with mcp_self_test.`,
        'Report passed and failed checks; for each failure list what failed. Do not try to fix anything.'
      ),
  },
  {
    name: 'make_reel',
    title: 'Make a reel in Reel Studio',
    description: "Make or edit a reel — first choosing whether Reel Studio's AI (Duncit's API key) or this chat's own subscription does the creative work.",
    arguments: [
      { name: 'reel', description: 'Which reel (its name), or empty for a new one.' },
      { name: 'brief', description: 'What the reel should be about.' },
    ],
    tools: [
      'marketing_reel_projects',
      'marketing_create_reel_project',
      'marketing_reel_project',
      'marketing_reel_media_search',
      'marketing_add_reel_stock_assets',
      'marketing_google_drive_search',
      'marketing_google_drive_folder_tree',
      'marketing_reel_drive_folder',
      'marketing_add_reel_drive_assets',
      'marketing_media_library_browse',
      'marketing_media_assets_table',
      'marketing_media_library_drive_folder',
      'marketing_add_reel_upload_assets',
      'marketing_save_reel_spec',
      'marketing_send_reel_message',
      'marketing_generate_reel_ideas',
      'marketing_generate_reel_script',
      'marketing_apply_reel_storyboard',
      'marketing_request_reel_export',
      'marketing_reel_export',
    ],
    render: (args) => {
      const reel = promptValue(args.reel);
      const brief = promptValue(args.brief);
      const which = reel ? ` from "${reel}"` : '';
      const about = brief ? ` about: ${brief}` : '';
      return lines(
        `Help me make a reel${which}${about}.`,
        "1. Before anything else, ask me which to use: (a) Reel Studio — its AI runs on Duncit's own API key; or (b) this chat's own subscription — you do the creative work yourself and Reel Studio only stores the result. Wait for my answer.",
        '2. Find the reel with marketing_reel_projects, or create it with marketing_create_reel_project after confirming the name with me. Read it with marketing_reel_project.',
        '2b. Footage from my Google Drive: find the folder I name with marketing_google_drive_search (kind FOLDER, following next_page_token), give its id as drive_url when you create the reel, list it with marketing_reel_drive_folder (or every clip in its sub-folders with marketing_google_drive_folder_tree, kind VIDEO, following next_cursor) and add the clips I pick with marketing_add_reel_drive_assets.',
        '2c. Files from the Marketing Media Library: walk its folders with marketing_media_library_browse and list a folder with marketing_media_assets_table (same folder_id); add the library files I pick with marketing_add_reel_upload_assets (url, name, width, height, size_bytes). A Drive folder in the library is listed with marketing_media_library_drive_folder; add its clips with marketing_add_reel_drive_assets.',
        `3a. Reel Studio: use marketing_generate_reel_ideas, marketing_generate_reel_script and marketing_apply_reel_storyboard, or marketing_send_reel_message for edits. Each needs ${META_CONFIRM}: true — pass it only after I said yes to (a).`,
        '3b. This chat: plan the scenes yourself, find footage with marketing_reel_media_search (provider PEXELS or PIXABAY; provider JAMENDO with kind AUDIO for music), add what I approve with marketing_add_reel_stock_assets, then write the whole spec and save it with marketing_save_reel_spec. Do not call any Reel Studio AI tool on this path.',
        '4. Tell me what changed and that I can watch and export it in Marketing → Reel Studio, or that you can export it for me as an MP4 (the export_reel steps).',
        DATA_RULE
      );
    },
  },
  {
    name: 'export_reel',
    title: 'Export a reel as an MP4',
    description: 'Render a Reel Studio reel to an MP4 in the cloud, keep it on the server and get its download link.',
    arguments: [{ name: 'reel', description: 'Which reel (its name).', required: true }],
    tools: ['marketing_reel_projects', 'marketing_request_reel_export', 'marketing_reel_export', 'marketing_reel_exports'],
    render: (args) =>
      lines(
        `Export the reel "${promptValue(args.reel) ?? ''}" as an MP4.`,
        '1. Find it with marketing_reel_projects. If more than one reel matches, ask me which.',
        '2. Start a cloud render with marketing_request_reel_export. Ask me first whether it should be muted or at another size; the default is the reel as it is, with sound.',
        '3. Check it with marketing_reel_export every minute or so until its status is READY, FAILED or CANCELLED.',
        '4. READY: give me the download_url, the size and the length. FAILED: tell me its error and the run_url. Never make up a link.',
        DATA_RULE
      ),
  },
  {
    name: 'make_video',
    title: 'Make a marketing video on my own GPU',
    description: 'Plan a marketing video with Deep Think, render its clips on the paired computer with ComfyUI, and lay them on a Reel Studio timeline.',
    arguments: [{ name: 'idea', description: 'What the video is about.', required: true }],
    tools: [
      'marketing_video_gen_setup',
      'marketing_create_video_gen_project',
      'marketing_plan_video_gen',
      'marketing_video_gen_project',
      'marketing_video_gen_estimate',
      'marketing_generate_video_gen_clips',
      'marketing_video_gen_jobs',
      'marketing_build_video_gen_reel',
      'marketing_request_reel_export',
    ],
    render: (args) =>
      lines(
        `Help me make a marketing video about: ${promptValue(args.idea) ?? ''}`,
        '1. Read marketing_video_gen_setup. If ready is false, tell me the reason and what to start on my computer, and stop.',
        '2. Ask me for the audience, platform, shape, length and call to action you do not have yet, then make it with marketing_create_video_gen_project.',
        `3. With my yes, run marketing_plan_video_gen (${META_CONFIRM}: true) and read marketing_video_gen_project until plan_status is READY or FAILED. Show me the hook, the scenes and the score with its reasons.`,
        `4. Give me marketing_video_gen_estimate for DRAFT with the recommended installed model. With my yes, run marketing_generate_video_gen_clips (${META_CONFIRM}: true) and follow marketing_video_gen_jobs.`,
        '5. Render FINAL only for the scenes I like. Report a failed clip with its error; do not retry without asking.',
        '6. With my yes, run marketing_build_video_gen_reel, then offer to export it with marketing_request_reel_export.',
        DATA_RULE
      ),
  },
  {
    name: 'make_banner',
    title: 'Make a pod banner',
    description: 'Make a banner for a pod from its link or a search, with your own logos and photos — a Duncit banner style, or a layout this chat designs.',
    arguments: [
      { name: 'pod', description: 'A link to the pod (its page or short link), its id, or its title to search.' },
      { name: 'resources', description: 'The logos, photos or background to use: Media Library names or public image links.' },
      { name: 'size', description: 'PORTRAIT, SQUARE, STORY or LANDSCAPE.' },
    ],
    tools: [
      'marketing_pod_banner_target',
      'marketing_pod_promo_candidates',
      'marketing_media_assets_table',
      'marketing_add_media_asset',
      'marketing_create_pod_banner',
      'marketing_pod_banner_canvas',
      'marketing_design_pod_banner',
      'marketing_update_pod_banner',
      'marketing_update_pod_banner_design',
    ],
    render: (args) => {
      const pod = promptValue(args.pod);
      const resources = promptValue(args.resources);
      const size = promptValue(args.size);
      const which = pod ? `"${pod}"` : 'I name';
      const shape = size ? `, size ${size}` : '';
      return lines(
        `Help me make a banner for the pod ${which}${shape}.`,
        resources && `Resources to use: ${resources}.`,
        '1. Find the pod: a link or id goes to marketing_pod_banner_target; a title goes to marketing_pod_promo_candidates, then marketing_pod_banner_target with the id. If more than one pod matches, ask me which.',
        `2. Find the resources in the Media Library with marketing_media_assets_table. Add an image I gave as a public link with marketing_add_media_asset (a name and its kind: LOGO, BACKGROUND, PHOTO or STICKER), ${META_REASON} included. Ask me about anything you cannot find; never use an image I did not name.`,
        '3. Ask me which to use and wait for my answer: (a) a Duncit banner style — marketing_create_pod_banner with the size, style and image ids; or (b) your own layout — read marketing_pod_banner_canvas, write design_json with only the words marketing_pod_banner_target gave and what I wrote, and save it with marketing_design_pod_banner.',
        '4. Show me the image_url and the tracking_url for the caption. For changes, use marketing_update_pod_banner (a) or marketing_update_pod_banner_design (b) on the same banner.',
        DATA_RULE
      );
    },
  },
  {
    name: 'review_social_creatives',
    title: 'Review social post creatives',
    description: "Look at the actual pictures and reels of Duncit's Facebook or Instagram posts and score each creative on a weighted visual rubric.",
    arguments: [
      { name: 'posts', description: 'Which posts: post ids, or how to find them (e.g. Facebook posts from September 2026). Leave empty to be asked.' },
      { name: 'platform', description: 'FACEBOOK or INSTAGRAM.' },
    ],
    tools: ['marketing_social_posts_table', 'marketing_get_social_post_media', 'marketing_get_social_posts_media_batch', 'marketing_get_social_video_frames'],
    render: (args) => {
      const platform = promptValue(args.platform);
      const rubric = CREATIVE_RUBRIC.map((criterion) => `${criterion.label} (${criterion.weight}%)`).join(', ');
      return lines(
        `Review the creatives of these Duncit social posts: ${promptValue(args.posts) ?? 'the ones I name'}${platform ? ` on ${platform}` : ''}.`,
        '1. Find the posts with marketing_social_posts_table (filter by platform and published_at, search by words of the caption). If more than one post could be meant, ask me which.',
        '2. Look at the pictures: marketing_get_social_posts_media_batch for several posts, marketing_get_social_post_media for every slide of a carousel, and marketing_get_social_video_frames for a reel or video (its cover and 5 stills).',
        `3. Score each creative 0 to 10 on every criterion, from what you see in the pictures only, with one sentence of evidence each: ${rubric}.`,
        '4. Give each post a weighted total out of 100 (the sum of score ÷ 10 × weight), its strongest and weakest criterion and one concrete fix, then rank the posts.',
        '5. If a tool returned no picture for a post, say so and score nothing for it — never describe or score a picture you did not receive.',
        DATA_RULE
      );
    },
  },
  {
    name: 'mobile_apps_status',
    title: 'Where the mobile apps stand',
    description: 'Duncit, Duncit CRM and the five studio apps on Android and iOS: latest builds and releases, what can go out, open rejections and unfinished setup.',
    arguments: [{ name: 'app', description: `${APP_CHOICES}. Leave empty for all seven.` }],
    tools: ['tech_mobile_apps', 'tech_mobile_release_readiness', 'tech_store_releases', 'tech_mobile_app_config'],
    render: (args) =>
      lines(
        `Tell me where ${promptValue(args.app) ?? 'all seven mobile applications'} stand today. Keep Duncit (DUNCIT), Duncit CRM (CRM), Venue Studio (VENUE), Host Studio (HOST), Club Admin Studio (CLUB), Brand Studio (BRAND) and Gig Jobs (GIG) apart throughout.`,
        '1. Call tech_mobile_apps: for each platform give the latest build and its status, the latest release, whether the store is connected, and open issues.',
        '2. Call tech_mobile_release_readiness: say what can go out now, and for the rest every blocker in plain words.',
        '3. Call tech_store_releases for each store that is configured: give each version and its release_state exactly as the store reports it. A submission is not a release.',
        '4. Call tech_mobile_app_config for anything not set up, and name the missing settings. Never ask me for a value.',
        '5. Change nothing. End with what needs a person, most urgent first.',
        DATA_RULE
      ),
  },
  {
    name: 'release_mobile_app',
    title: 'Release a mobile app',
    description: 'Send a build of Duncit, Duncit CRM or a studio app to testing or production, with the release check read and agreed first.',
    arguments: [
      { name: 'app', description: `${APP_CHOICES}.` },
      { name: 'target', description: 'PLAY_INTERNAL, PLAY_CLOSED, PLAY_PRODUCTION, TESTFLIGHT or APP_REVIEW.' },
      { name: 'build', description: 'Which build (DUN-BLD number or version). Leave empty for the newest.' },
    ],
    tools: [
      'tech_app_builds_table',
      'tech_release_preflight',
      'tech_push_app_build_to_play_store',
      'tech_push_app_build_to_app_store',
      'tech_mobile_release_history',
    ],
    render: (args) =>
      lines(
        `Help me release ${promptValue(args.build) ?? 'the newest build'} of ${promptValue(args.app) ?? `an application I name (${APP_CHOICES})`} to ${promptValue(args.target) ?? 'a target I name'}.`,
        '1. If the application or the target is missing, ask me. Never guess which application.',
        '2. Find the build with tech_app_builds_table (app, platform, app_env PRODUCTION) and confirm it with me.',
        '3. Call tech_release_preflight. Show me the application, identifier, version, build number, organizations, release notes and every check that is not PASS. If anything is BLOCK, stop and tell me how to fix it.',
        `4. Ask me to say yes. Only then push: tech_push_app_build_to_play_store (INTERNAL, CLOSED or PRODUCTION) for Android, tech_push_app_build_to_app_store (TESTFLIGHT or APP_STORE) for iOS, with ${META_REASON} and ${META_CONFIRM}: true. A production release also needs confirm with the app, identifier and version exactly as the preflight gave them and a new idempotency_key.`,
        '5. For Duncit or a studio app on Google Play production, ask me whether to start a staged rollout and at what percentage. Duncit CRM has none.',
        '6. Read tech_mobile_release_history until it is no longer uploading or processing, and report the state it gives, never a better one. If it failed, give me its error and do not push again without my yes.',
        DATA_RULE
      ),
  },
  {
    name: 'handle_store_rejection',
    title: 'Handle a store rejection',
    description: 'Read the open App Store and Google Play rejections, what the advice says, and prepare the next submission.',
    arguments: [
      { name: 'app', description: `${APP_CHOICES}. Leave empty for all seven.` },
      { name: 'store', description: 'APP_STORE or GOOGLE_PLAY. Leave empty for both.' },
    ],
    tools: [
      'tech_store_releases',
      'tech_log_store_rejection',
      'tech_set_store_issue_reviewer_message',
      'tech_store_listing',
      'tech_update_store_listing',
      'tech_latest_release_preflight',
      'tech_submit_latest_build_to_store',
    ],
    render: (args) =>
      lines(
        `Help me with the rejections of ${promptValue(args.app) ?? 'all seven mobile applications'} on ${promptValue(args.store) ?? 'both stores'}.`,
        '1. Call tech_store_releases for each application and store. List every open issue: version, state, the reviewer’s message and the advice.',
        '2. Google Play never reports a rejection, and Apple never sends the reviewer’s message. If I have one, ask me to paste it, and keep it word for word with tech_log_store_rejection (a new issue) or tech_set_store_issue_reviewer_message (an open one).',
        '3. Compare the advice with tech_store_listing of that application and platform. Suggest changes; save them with tech_update_store_listing only after I say yes, never with the other application’s text or images.',
        `4. When I say it is ready, call tech_latest_release_preflight, show me what would be sent and every check, and submit with tech_submit_latest_build_to_store only after my yes (${META_REASON}, ${META_CONFIRM}: true and confirm from the preflight).`,
        '5. A submission is not an approval: report the state the store gives.',
        DATA_RULE
      ),
  },
  {
    name: 'set_up_crm_distribution',
    title: 'Set up Duncit CRM’s private distribution',
    description: 'Go through what Google Play and Apple need before Duncit CRM can reach its organizations, without ever making it public.',
    arguments: [{ name: 'platform', description: 'ANDROID or IOS. Leave empty for both.' }],
    tools: ['tech_mobile_distribution', 'tech_mobile_app_config', 'tech_test_mobile_connection', 'tech_update_mobile_distribution', 'tech_check_mobile_visibility'],
    render: (args) =>
      lines(
        `Help me set up Duncit CRM’s private distribution on ${promptValue(args.platform) ?? 'Android and iOS'}. Duncit CRM must never be public.`,
        '1. Call tech_mobile_distribution (app CRM) and tech_mobile_app_config (app CRM): say what is done and what is missing.',
        '2. If the store is not connected, tell me which setting to add in Tech, Environment Variables. Never ask me for its value. Then check it with tech_test_mobile_connection.',
        '3. Walk me through the console. Android: create the app under its own package name in Google Play Console, and restrict it to the organizations (Managed Google Play) before its first release. iOS: create it in App Store Connect, and choose Private distribution with the Apple Business Organization IDs before its first approval; Apple does not let that change afterwards.',
        `4. Ask me for each Organization ID and its name, show me the list, and save it with tech_update_mobile_distribution after I say yes (${META_REASON}, ${META_CONFIRM}: true). Mark a step CONFIRMED only if I say I checked it myself.`,
        '5. Call tech_check_mobile_visibility. If it says YES, stop: the app is public, and that must be fixed in the store first. NO is not proof that it is private.',
        '6. I confirm the distribution myself in Tech, Mobile Applications, Duncit CRM, Settings, Distribution. Send me there; there is no tool for it, and never say it is done until tech_mobile_distribution shows CONFIRMED.',
        DATA_RULE
      ),
  },
  {
    name: 'review_openai_models',
    title: 'Review the OpenAI models',
    description: 'Which models the product runs on, what they cost and what is closing, with a recommendation per kind.',
    arguments: [{ name: 'kind', description: 'CHAT, VISION, REASONING, EMBEDDING, TRANSCRIPTION or SPEECH. Leave empty for every kind.' }],
    tools: [
      'ai_open_ai_model_catalog',
      'ai_open_ai_models_table',
      'ai_open_ai_usage_dashboard',
      'ai_sync_open_ai_models',
      'ai_set_open_ai_default_model',
      'ai_set_open_ai_model_enabled',
      'ai_set_open_ai_model_effort',
    ],
    render: (args) =>
      lines(
        `Review the OpenAI models Duncit runs on${promptValue(args.kind) ? `, only for ${promptValue(args.kind)}` : ''}.`,
        '1. Call ai_open_ai_model_catalog. If configured is false, say that Tech has no OpenAI key and stop. If sync_error or source_errors is not empty, say which numbers may be old.',
        '2. For each kind show the default, the model it runs on right now (they differ once OpenAI closes the default), its effort, its price and its warnings.',
        '3. Call ai_open_ai_models_table with a filter on enabled and list every switched-on model with a warning: high cost, high effort, closing (with the date and the replacement), closed, unpriced or preview.',
        '4. If you can read ai_open_ai_usage_dashboard, say which models the money really went to.',
        '5. Recommend per kind: keep it, or change to which model and why, with both prices. Use only prices the tools returned, and say so when a price is missing. An embedding model must not be changed without rebuilding the search index.',
        `6. Change nothing yet. After I say yes to one change, run exactly that one (ai_set_open_ai_default_model, ai_set_open_ai_model_enabled or ai_set_open_ai_model_effort) with ${META_CONFIRM}: true and ${META_REASON}, then read the catalog again and show the result.`,
        'Run ai_sync_open_ai_models only if I ask for fresh prices.',
        DATA_RULE
      ),
  },
  {
    name: 'review_social_chats',
    title: 'Review the social chats',
    description: 'Review the direct messages of a day or any dates: what people asked, the chats worth acting on and what to do tomorrow.',
    arguments: [
      { name: 'period', description: 'TODAY, YESTERDAY, LAST_7_DAYS, LAST_30_DAYS, or two dates. Leave empty for today.' },
      { name: 'platform', description: 'INSTAGRAM, FACEBOOK or X. Leave empty for every network.' },
    ],
    tools: ['marketing_social_chat_channels', 'marketing_social_chat_summaries', 'marketing_create_social_chat_summary', 'marketing_social_conversation', 'marketing_suggest_social_message'],
    render: (args) =>
      lines(
        `Review Duncit's direct messages for ${promptValue(args.period) ?? 'TODAY'} on ${promptValue(args.platform) ?? 'every connected network'}.`,
        '1. Read marketing_social_chat_channels and use only networks whose enabled is true.',
        `2. Look in marketing_social_chat_summaries for a review of these dates; when there is none, make one with marketing_create_social_chat_summary (two dates are period CUSTOM with from and to as yyyy-MM-dd), ${META_REASON} included.`,
        '3. Open each hot chat with marketing_social_conversation and check it says what the review says.',
        '4. Report the overview, the questions, the complaints, the hot chats with why, what is owed and the plan for tomorrow. Do not repeat phone numbers or email addresses.',
        '5. Offer a draft (marketing_suggest_social_message) for each hot chat, and list what it left blank (placeholders) for me to fill in. Send nothing.',
        DATA_RULE
      ),
  },
  ...CAMPAIGN_PROMPTS,
  ...COMPETITOR_PROMPTS,
  ...LEAD_FUNNEL_PROMPTS,
  ...WEBSITE_EXPERIENCE_PROMPTS,
  ...WORKFLOW_PROMPTS,
  ...AI_LIMIT_PROMPTS,
  ...SIMULATOR_PROMPTS,
  {
    name: 'find_tool',
    title: 'Find the right tool',
    description: 'Find the tool for a task and explain how to call it.',
    arguments: [{ name: 'task', description: 'What you want to do.', required: true }],
    tools: ['mcp_search_tools', 'mcp_describe_tool'],
    render: (args) =>
      lines(
        `Find the Duncit MCP tool for this task: "${promptValue(args.task) ?? ''}".`,
        '1. Call mcp_search_tools with the task in a few words.',
        '2. Call mcp_describe_tool on the best match and explain its parameters, whether it changes data, and whether it needs my confirmation.',
        `3. Do not run it yet. Tools that need my OK take ${META_CONFIRM}: true only after I say yes.`
      ),
  },
];

export const findPrompt = (name: string): McpPrompt | undefined => MCP_PROMPTS.find((prompt) => prompt.name === name);
