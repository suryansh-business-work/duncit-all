/**
 * Every tool a connector's instructions or a ready-made prompt names is a real
 * tool of the REAL catalog, and a connector only names tools it lists — so a
 * renamed field, or a rule given to a connector that cannot run it, fails here
 * by name instead of sending an agent after a tool that does not exist.
 */
import { resolvers, typeDefsByModule } from '@modules/index';
import { MCP_CATEGORIES } from '../../catalog/categories';
import { getCatalog, registerCatalogSource } from '../../catalog/catalog';
import { MCP_ENDPOINTS } from '../../catalog/endpoints';
import { categoryPrefix } from '../../catalog/naming';
import { isListedOn } from '../../catalog/visibility';
import { GATEWAY_ENDPOINT, META_PARAMS } from '../../mcp.constants';
import { instructionsFor, SOCIAL_CHATS_RULE, SOCIAL_COMMENTS_RULE, SOCIAL_FOLLOWERS_RULE } from '../../server/mcp.server';
import { MCP_PROMPTS } from '../../server/prompts';

registerCatalogSource({ typeDefsByModule, resolvers });
const tools = new Map(getCatalog().tools.map((tool) => [tool.name, tool]));

/** Every tool-shaped word in a text: a category prefix followed by snake words. */
const TOOL_WORD = new RegExp(`\\b(?:${MCP_CATEGORIES.map((category) => categoryPrefix(category.key)).join('|')})_[a-z0-9_]+\\b`, 'g');
const NOT_TOOLS = new Set<string>([...META_PARAMS, 'social_media_ready', 'chat_label', 'chat_score', 'ai_reply_all_chats', 'account_email']);
const toolsNamedIn = (text: string) => [...new Set(text.match(TOOL_WORD) ?? [])].filter((word) => !NOT_TOOLS.has(word));

describe('the instructions each connector gives', () => {
  it('name only real tools on the gateway', () => {
    const named = toolsNamedIn(instructionsFor(GATEWAY_ENDPOINT));
    expect(named).toEqual(expect.arrayContaining(['loyalty_create_commission_offer', 'ai_set_open_ai_default_model', 'crm_wa_contacts', 'uploads_upload_file']));
    expect(named.filter((name) => !tools.has(name))).toEqual([]);
  });

  it.each(MCP_ENDPOINTS.map((endpoint) => endpoint.key))('name only tools the %s connector lists', (endpoint) => {
    const unlisted = toolsNamedIn(instructionsFor(endpoint)).filter((name) => {
      const tool = tools.get(name);
      return !tool || !isListedOn(tool, endpoint);
    });
    expect(unlisted).toEqual([]);
  });
});

describe('direct messages', () => {
  const of = (name: string) => tools.get(name);

  it('are tools of the marketing connector, every operation of the console’s chats', () => {
    const named = [
      'marketing_social_chat_channels',
      'marketing_social_chat_link_insights',
      'marketing_social_chat_link_clicks',
      'marketing_social_chat_summaries',
      'marketing_create_social_chat_summary',
      'marketing_send_social_chat_message',
      'marketing_delete_social_message',
      'marketing_score_social_conversation',
      'marketing_export_social_chats',
      'marketing_social_chat_lead_options',
      'marketing_map_social_conversation',
      'marketing_unmap_social_conversation',
      'marketing_refresh_social_participant',
      'marketing_analyse_social_conversation',
      'marketing_set_social_auto_reply',
      'marketing_social_dm_automation',
      'marketing_update_social_dm_automation',
      'marketing_suggest_social_message',
      'marketing_marketing_alerts',
      'marketing_mark_marketing_alerts_seen',
      'marketing_save_marketing_alert_prefs',
    ];
    expect(named.filter((name) => of(name)?.category !== 'marketing')).toEqual([]);
    expect(instructionsFor('marketing')).toContain(SOCIAL_CHATS_RULE);
    expect(instructionsFor('crm')).not.toContain(SOCIAL_CHATS_RULE);
  });

  it('lend the Chats tab’s two reads to the CRM and Admin connectors, and nothing else of the chats', () => {
    const lent = [...tools.values()].filter((tool) => /social_(chat|message|conversation)/.test(tool.name) && ['crm', 'admin'].some((endpoint) => isListedOn(tool, endpoint)));
    expect(lent.map((tool) => tool.name).sort()).toEqual(['marketing_social_chat_history', 'marketing_social_chat_history_thread']);
    for (const endpoint of ['crm', 'admin']) expect(lent.every((tool) => isListedOn(tool, endpoint))).toBe(true);
  });
});

describe('followers', () => {
  it('are worked from the marketing connector, every operation of the page a tool its rule or its docs name', () => {
    const named = [
      'marketing_social_follower_accounts',
      'marketing_social_followers_table',
      'marketing_social_follower_messages_table',
      'marketing_social_follower_reads_table',
      'marketing_social_follower_bulk_preview',
      'marketing_social_follower_settings',
      'marketing_read_social_followers',
      'marketing_import_social_followers',
      'marketing_send_social_follower_message',
      'marketing_record_social_follower_message',
      'marketing_queue_social_follower_messages',
      'marketing_cancel_social_follower_messages',
      'marketing_set_social_followers_do_not_message',
      'marketing_update_social_follower_settings',
    ];
    expect(named.filter((name) => tools.get(name)?.category !== 'marketing')).toEqual([]);
    expect(instructionsFor('marketing')).toContain(SOCIAL_FOLLOWERS_RULE);
    expect(instructionsFor('crm')).not.toContain(SOCIAL_FOLLOWERS_RULE);
  });
});

describe('comments', () => {
  it('are worked from the marketing connector, the delete and the automation’s settings included', () => {
    const named = [
      'marketing_social_inbox_table',
      'marketing_social_inbox_items_table',
      'marketing_suggest_social_reply',
      'marketing_reply_to_social_comment',
      'marketing_delete_social_comment',
      'marketing_social_comment_settings',
      'marketing_update_social_comment_settings',
    ];
    expect(named.filter((name) => tools.get(name)?.category !== 'marketing')).toEqual([]);
    expect(instructionsFor('marketing')).toContain(SOCIAL_COMMENTS_RULE);
    expect(instructionsFor('crm')).not.toContain(SOCIAL_COMMENTS_RULE);
  });
});

describe('the ready-made prompts', () => {
  it.each(MCP_PROMPTS.map((prompt) => [prompt.name, prompt.tools] as const))('%s uses only real tools', (_name, named) => {
    expect(named.filter((name) => !tools.has(name))).toEqual([]);
  });
});
