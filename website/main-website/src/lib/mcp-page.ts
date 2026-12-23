/**
 * duncit.com/solutions/mcp: connecting Claude or ChatGPT to a partner's own
 * Duncit studio. The words are the shared `website.mcp.*` (partners.duncit.com/mcp
 * reads them too); the videos come from the API (scripts/apps/mcp-demo.ts).
 */
import type { PlayerCopy } from '../scripts/video-player/dom';

/** The `<script type="application/json">` the demo videos' words travel in. */
export const MCP_DEMO_COPY_ID = 'mcp-demo-copy';

export interface McpDemoCopy {
  player: PlayerCopy;
  /** The video list's name, for a screen reader. */
  playlist: string;
}

export interface FaqItem {
  question: string;
  answer: string;
}

/** The FAQ as schema.org FAQPage data, made safe inside a `<script>` element. */
export function faqJsonLd(items: readonly FaqItem[]): string {
  const data = {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity: items.map((item) => ({ '@type': 'Question', name: item.question, acceptedAnswer: { '@type': 'Answer', text: item.answer } })),
  };
  return JSON.stringify(data).replaceAll('<', String.raw`\u003c`);
}
