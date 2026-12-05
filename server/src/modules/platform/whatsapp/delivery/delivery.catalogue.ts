import { logs } from '@observability/log';
import {
  isProjectApiConfigured,
  listCampaigns,
  listTemplatesDetailed,
  type AisensyCampaign,
  type AisensyTemplate,
} from '@modules/platform/aisensy/aisensy.project';

/**
 * AiSensy's campaigns and templates, read once and kept for a few minutes.
 *
 * The log names a message's template, the drawer renders its preview, the test
 * dialog checks approval and parameters, and the MCP looks templates up by
 * name — each from the same answer, so one page of the log is not a burst of
 * AiSensy reads. `fetched_at` and `truncated` travel with it, so a reader
 * always knows how fresh and how complete it is.
 */

export interface Catalogue {
  campaigns: AisensyCampaign[];
  templates: AisensyTemplate[];
  /** AiSensy stopped the template list short (see `ListResult.truncated`). */
  truncated: boolean;
  fetched_at: Date | null;
  /** Why it could not be read; empty when it was. */
  error: string;
}

const KEEP_MS = 5 * 60_000;
const EMPTY: Catalogue = {
  campaigns: [],
  templates: [],
  truncated: false,
  fetched_at: null,
  error: '',
};

let cached: Catalogue | null = null;
let inFlight: Promise<Catalogue> | null = null;

async function read(): Promise<Catalogue> {
  if (!(await isProjectApiConfigured()))
    return {
      ...EMPTY,
      error: 'AiSensy Project API is not configured in the Tech portal',
    };
  try {
    const [campaigns, { templates, truncated }] = await Promise.all([listCampaigns(), listTemplatesDetailed()]);
    return {
      campaigns,
      templates,
      truncated,
      fetched_at: new Date(),
      error: '',
    };
  } catch (error) {
    logs.server.warn('whatsapp', 'deliveryCatalogue', { error });
    return {
      ...EMPTY,
      error: error instanceof Error ? error.message.slice(0, 300) : 'AiSensy did not answer',
    };
  }
}

/** The catalogue; `fresh` reads AiSensy again now. A failed read is not kept. */
export async function catalogue(fresh = false, now = Date.now()): Promise<Catalogue> {
  if (!fresh && cached?.fetched_at && now - cached.fetched_at.getTime() < KEEP_MS) return cached;
  inFlight ??= read().finally(() => {
    inFlight = null;
  });
  const answer = await inFlight;
  if (!answer.error) cached = answer;
  return answer;
}

/** Forget what was read — after a template or campaign is created or deleted. */
export function forgetCatalogue(): void {
  cached = null;
}

/** The template a campaign sends, or undefined. */
export function templateOfCampaign(cat: Catalogue, campaignName: string): AisensyTemplate | undefined {
  const campaign = cat.campaigns.find((entry) => entry.name === campaignName);
  if (!campaign) return undefined;
  return cat.templates.find((template) => template.name === campaign.template_name);
}

/** Campaign name → template name, for every campaign bound to a template. */
export function campaignTemplatePairs(cat: Catalogue): { c: string; t: string }[] {
  return cat.campaigns.filter((campaign) => campaign.template_name).map((campaign) => ({ c: campaign.name, t: campaign.template_name }));
}

/** Every template with this exact name (one per language), optionally only one language. */
export function templatesNamed(cat: Catalogue, name: string, language?: string | null): AisensyTemplate[] {
  const wanted = name.trim();
  const lang = (language ?? '').trim().toLowerCase();
  return cat.templates.filter((template) => template.name === wanted && (!lang || template.language.toLowerCase() === lang));
}
