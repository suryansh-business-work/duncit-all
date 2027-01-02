/**
 * AI's advisory view of whether a host's typed venue exists. It reads only what
 * the host typed and ordinary web search results: Google Maps Platform content
 * is never given to a model.
 */
import { resolvePrompt } from '@modules/ai/prompt/prompt.service';
import { openaiChat } from '@services/openai/openai.client';
import { searchWeb, serperReady } from '@modules/crm/marketing/igLeads/igLead.serper';
import { logs } from '@observability/log';

export const HOST_VENUE_AI_TASK = 'host_venue.existence_check';
const MAX_RESULTS = 6;
const SUMMARY_MAX = 600;

export interface VenueToScore {
  name: string;
  address: string;
  landmark: string;
  city: string;
}

/** Text a person or a web page wrote, kept from closing the fence around it. */
const plain = (value: string) => value.replaceAll(/[<>]/g, ' ').trim();

async function webEvidence(venue: VenueToScore): Promise<string> {
  if (!(await serperReady())) return '';
  try {
    const hits = await searchWeb([venue.name, venue.address, venue.city].filter(Boolean).join(' '));
    return hits
      .slice(0, MAX_RESULTS)
      .map((hit) => `- ${plain(hit.title)} | ${plain(hit.link)} | ${plain(hit.snippet)}`)
      .join('\n');
  } catch (error) {
    logs.server.warn('hostVenue', 'webEvidence', { error });
    return '';
  }
}

/** `{"confidence": 0-100, "reason": "..."}` from the model's answer, or null when it is not that. */
export function parseScore(content: string): { confidence: number; summary: string } | null {
  const from = content.indexOf('{');
  const to = content.lastIndexOf('}');
  if (from < 0 || to <= from) return null;
  try {
    const parsed = JSON.parse(content.slice(from, to + 1)) as { confidence?: unknown; reason?: unknown };
    const confidence = Number(parsed.confidence);
    if (!Number.isFinite(confidence) || confidence < 0 || confidence > 100) return null;
    const summary = typeof parsed.reason === 'string' ? parsed.reason.slice(0, SUMMARY_MAX) : '';
    return { confidence: Math.round(confidence), summary };
  } catch {
    return null;
  }
}

/** The score, or null when AI is off, over its limit, unconfigured or unreadable. */
export async function scoreVenue(venue: VenueToScore): Promise<{ confidence: number; summary: string } | null> {
  const [prompt, evidence] = await Promise.all([resolvePrompt(HOST_VENUE_AI_TASK, {}), webEvidence(venue)]);
  const typed = [
    `Name: ${plain(venue.name)}`,
    `Address: ${plain(venue.address)}`,
    `Landmark: ${plain(venue.landmark)}`,
    `City: ${plain(venue.city)}`,
  ].join('\n');
  const res = await openaiChat({
    task: HOST_VENUE_AI_TASK,
    model: prompt.model,
    messages: [
      { role: 'system', content: prompt.content },
      { role: 'user', content: `<venue>\n${typed}\n</venue>\n<web_results>\n${evidence || 'none'}\n</web_results>` },
    ],
    temperature: 0.1,
    max_tokens: 300,
  });
  return res.ok ? parseScore(res.content) : null;
}
