import { z } from 'zod';
import { runCrm as run } from '../crm/lead-tools.shared';
import { defineTool } from '../define';
import { CAMPAIGN, CAMPAIGN_ANALYTICS, CAPABILITIES, DELETE_TEMPLATE, isoDate, LISTED_ON, TEMPLATE_BY_ID, TEMPLATE_LIST, TEMPLATES_BY_NAME } from './aisensy.shared';

/**
 * AiSensy's templates and campaigns, read through the Project API — every
 * page of them, not the first hundred — and the two deletes: a template
 * (AiSensy supports it) and a campaign (AiSensy does not; the tool says so
 * and changes nothing).
 */

interface Template {
  id: string;
  name: string;
  status: string;
  language: string;
}

interface TemplateList {
  templates: Template[];
  truncated: boolean;
  fetched_at: string;
  error: string;
}

const templateName = z.string().trim().min(1).max(512).describe('The template name exactly as AiSensy has it.');
const campaignName = z.string().trim().min(1).max(200).describe('The API campaign name exactly as AiSensy has it.');

export const listAllTemplatesTool = defineTool({
  name: 'aisensy_list_all_templates',
  title: 'All AiSensy templates',
  description:
    '[Communications · Read-only] Every WhatsApp template in AiSensy, paged through in full (not only the first 100): name, language, approval status, Meta’s rejection reason, quality, category, body, header, footer, buttons and links (static links exactly as approved). truncated true means AiSensy stopped the list short (the templates its campaigns send are added all the same), so some may be missing. Narrow by status or name text. fresh reads AiSensy again instead of the 5-minute copy.',
  category: 'communications',
  listedOn: LISTED_ON,
  schema: z
    .object({
      status: z.string().trim().max(40).optional().describe('Only this approval status, e.g. APPROVED, REJECTED, PENDING.'),
      name_contains: z.string().trim().max(200).optional(),
      fresh: z.boolean().optional(),
    })
    .strict(),
  async run(context, args) {
    const list = await run<TemplateList>(context, TEMPLATE_LIST, { fresh: args.fresh ?? false }, 'aisensyTemplateList');
    const needle = args.name_contains?.toLowerCase();
    const templates = list.templates.filter(
      (template) => (!args.status || template.status.toUpperCase() === args.status.toUpperCase()) && (!needle || template.name.toLowerCase().includes(needle))
    );
    return { total: templates.length, all_templates: list.templates.length, truncated: list.truncated, fetched_at: list.fetched_at, error: list.error, templates };
  },
});

export const getTemplateByNameTool = defineTool({
  name: 'aisensy_get_template_by_name',
  title: 'AiSensy template by name',
  description:
    '[Communications · Read-only] The AiSensy template with this exact name — one entry per language — with its approval status, rejection reason, quality, parameters, media header and buttons. Searches every page of templates. found false when AiSensy has none by that name.',
  category: 'communications',
  listedOn: LISTED_ON,
  schema: z.object({ name: templateName, language: z.string().trim().max(20).optional().describe('Only this language code, e.g. en or en_US.') }).strict(),
  async run(context, args) {
    const templates = await run<Template[]>(context, TEMPLATES_BY_NAME, { name: args.name, language: args.language ?? null }, 'aisensyTemplatesByName');
    return { found: templates.length > 0, templates };
  },
});

export const getTemplateByIdTool = defineTool({
  name: 'aisensy_get_template_by_id',
  title: 'AiSensy template by id',
  description: '[Communications · Read-only] One AiSensy template by AiSensy’s own id (the id aisensy_delete_template takes). found false when AiSensy has none with that id.',
  category: 'communications',
  listedOn: LISTED_ON,
  schema: z.object({ id: z.string().trim().min(1).max(100) }).strict(),
  async run(context, args) {
    const template = await run<Template | null>(context, TEMPLATE_BY_ID, { id: args.id }, 'aisensyTemplateById');
    return template ? { found: true, template } : { found: false, message: `AiSensy has no template with the id ${args.id}.` };
  },
});

export const deleteTemplateTool = defineTool({
  name: 'aisensy_delete_template',
  title: 'Delete AiSensy template',
  description:
    '[Communications · Destructive] Delete one WhatsApp template from AiSensy by its id. Campaigns built on it stop sending, and WhatsApp may not let the same name be reused for a while. Cannot be undone. Look it up with aisensy_get_template_by_name first and confirm with the user. Communications/Super admin and city admins only.',
  category: 'communications',
  risk: 'DESTRUCTIVE',
  confirm: true,
  outward: true,
  listedOn: LISTED_ON,
  schema: z.object({ template_id: z.string().trim().min(1).max(100) }).strict(),
  async run(context, args) {
    const deleted = await run<boolean>(context, DELETE_TEMPLATE, { template_id: args.template_id }, 'deleteAisensyTemplate');
    return { deleted, template_id: args.template_id };
  },
});

export const getCampaignDetailsTool = defineTool({
  name: 'aisensy_get_campaign_details',
  title: 'AiSensy campaign details',
  description:
    '[Communications · Read-only] One AiSensy API campaign by exact name: its status (LIVE or not), the template it sends with that template’s approval status, category and language, and the header media it was built with. Errors when AiSensy has no campaign by that name.',
  category: 'communications',
  listedOn: LISTED_ON,
  schema: z.object({ name: campaignName }).strict(),
  async run(context, args) {
    return { campaign: await run<unknown>(context, CAMPAIGN, { name: args.name }, 'aisensyCampaignDetail') };
  },
});

export const getCampaignAnalyticsTool = defineTool({
  name: 'aisensy_get_campaign_analytics',
  title: 'AiSensy campaign analytics',
  description:
    '[Communications · Read-only] What AiSensy counted for one campaign in a window (default the last 7 days, at most 92): delivered, read, replied, clicked and failed contacts, and what it billed for the delivered ones by template category (empty when the template is not known) — beside what Duncit’s own log counted for the same campaign, so a gap shows. Needs the AiSensy Project API.',
  category: 'communications',
  listedOn: LISTED_ON,
  schema: z.object({ name: campaignName, from: isoDate, to: isoDate }).strict(),
  run(context, args) {
    return run<unknown>(context, CAMPAIGN_ANALYTICS, { name: args.name, from: args.from ?? null, to: args.to ?? null }, 'aisensyCampaignAnalytics');
  },
});

interface Capability {
  operation: string;
  supported: boolean;
  reason: string;
}

export const deleteCampaignTool = defineTool({
  name: 'aisensy_delete_campaign',
  title: 'Delete AiSensy campaign (unsupported)',
  description:
    '[Communications · Read-only] AiSensy offers no API to delete or stop an API campaign, so this tool never deletes anything: it answers supported false with the reason and where to do it (the AiSensy dashboard). To stop a Duncit campaign from sending, use the campaign tools (cancel or end) instead.',
  category: 'communications',
  listedOn: LISTED_ON,
  schema: z.object({ name: campaignName }).strict(),
  async run(context, args) {
    const capabilities = await run<Capability[]>(context, CAPABILITIES, {}, 'aisensyCapabilities');
    const capability = capabilities.find((entry) => entry.operation === 'CAMPAIGN_DELETE');
    return { supported: false, deleted: false, campaign: args.name, reason: capability?.reason ?? 'AiSensy offers no API to delete a campaign' };
  },
});

export const capabilitiesTool = defineTool({
  name: 'aisensy_capabilities',
  title: 'What AiSensy can do here',
  description:
    '[Communications · Read-only] Every AiSensy operation and whether it can be done from Duncit, with the reason when it cannot (no per-message status endpoint, no campaign delete, no webhook signature, billing per campaign not per message, unknown messages never resent). Read this before promising the user something AiSensy cannot do.',
  category: 'communications',
  listedOn: LISTED_ON,
  schema: z.object({}).strict(),
  async run(context) {
    return { capabilities: await run<Capability[]>(context, CAPABILITIES, {}, 'aisensyCapabilities') };
  },
});

export const AISENSY_CATALOG_TOOLS = [
  getTemplateByNameTool,
  getTemplateByIdTool,
  listAllTemplatesTool,
  getCampaignDetailsTool,
  getCampaignAnalyticsTool,
  deleteTemplateTool,
  deleteCampaignTool,
  capabilitiesTool,
] as const;
