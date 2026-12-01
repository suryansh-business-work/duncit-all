import { getUrlConfigs } from '@config/url-configs';
import { hasBlockingFlag, scanForInjection, stripInvisible } from '@microservices/mcp/guard/injection';
import { keywordsOf, searchKnowledge } from '@modules/ai/askDuncit/knowledge/askDuncit.knowledge';
import { websiteUpcomingPods } from '@modules/pods/pod/pod.websiteRail';
import { appDateTime } from '@utils/app-time';
import { trimTrailingSlash } from '@utils/url';
import { urlsIn } from './social.chat.links';
import type { DmAutomation } from './social.automation.settings';

/**
 * Everything the AI that answers chats may know. Only what anybody can read
 * already: the upcoming pods the Duncit websites list without signing in, the
 * FAQs and help articles a member sees, and the notes the team wrote for it.
 * No account, lead, booking, payment, other chat or staff record is read here,
 * so there is nothing of theirs an answer could give away.
 */
export interface ReplyFacts {
  /** As the model reads them. */
  text: string;
  /** The links it may send. */
  links: string[];
}

const PODS_READ = 24;
const PODS_GIVEN = 6;
const PASSAGES = 4;
const QUESTION_WORDS = 8;

type Pod = Awaited<ReturnType<typeof websiteUpcomingPods>>[number];

/** A host writes a pod's title: one written to steer an AI is not shown to it. */
const isPlain = (pod: Pod): boolean => !hasBlockingFlag(scanForInjection([pod.pod_title, pod.zone_name]));

const printable = (text: string): string => String(stripInvisible(text).value);

/** How many of the question's words the pod answers to; 0 for one that has nothing to do with it. */
function relevance(pod: Pod, words: readonly string[]): number {
  const about = `${pod.pod_title} ${pod.zone_name ?? ''}`.toLowerCase();
  return words.filter((word) => about.includes(word)).length;
}

const priceOf = (pod: Pod): string => (pod.pod_amount > 0 ? `₹${pod.pod_amount}` : 'free');

/** The pods closest to what was asked, then the soonest: a question about nothing in particular gets what is next. */
function pick(pods: readonly Pod[], question: string): Pod[] {
  const words = keywordsOf(question, QUESTION_WORDS);
  return pods
    .filter(isPlain)
    .map((pod) => ({ pod, score: relevance(pod, words) }))
    .sort((a, b) => b.score - a.score)
    .slice(0, PODS_GIVEN)
    .map(({ pod }) => pod);
}

export async function factsFor(question: string, settings: Pick<DmAutomation, 'ai_reply_knowledge'>): Promise<ReplyFacts> {
  const [pods, passages, urls] = await Promise.all([websiteUpcomingPods(PODS_READ), searchKnowledge(question, 'MEMBER', PASSAGES), getUrlConfigs()]);
  const mweb = trimTrailingSlash(urls.mwebUrl);
  const site = trimTrailingSlash(urls.websiteUrl);
  const listed = pick(pods, question).map((pod) => ({ pod, link: `${mweb}/club/${pod.club_slug}/pod/${pod.pod_id}` }));
  const lines = [
    `Duncit website: ${site}`,
    `All upcoming pods: ${mweb}`,
    ...listed.map(
      ({ pod, link }) => `Upcoming pod: ${printable(pod.pod_title)} | ${appDateTime(pod.pod_date_time)} | ${pod.zone_name ?? 'area not given'} | ticket ${priceOf(pod)} | ${link}`
    ),
    ...passages.map((passage) => `Help: ${passage.title}: ${passage.body}`),
    ...(settings.ai_reply_knowledge ? [`From the team: ${settings.ai_reply_knowledge}`] : []),
  ];
  // A help article is the team's own word too, so a link in one may be given.
  const written = [settings.ai_reply_knowledge, ...passages.map((passage) => passage.body)].flatMap(urlsIn);
  return { text: lines.join('\n'), links: [site, mweb, ...listed.map(({ link }) => link), ...written] };
}
