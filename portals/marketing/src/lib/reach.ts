/**
 * How many people a campaign, notification or audience list reaches.
 *
 * Three screens phrase the same sentence, and each had grown its own copy of
 * the singular/plural ternary inline — which is what Sonar S3358 was pointing
 * at. One helper here keeps "1 person" from drifting into "1 people" on
 * whichever screen is edited next.
 */
export function peopleCount(count: number): string {
  const noun = count === 1 ? 'person' : 'people';
  return `${count.toLocaleString()} ${noun}`;
}

/** The same phrase, with the not-yet-counted state a list preview starts in. */
export function peopleLabel(count: number | null): string {
  return count === null ? 'Counting…' : peopleCount(count);
}

type Translate = (key: string, options?: { vars?: Record<string, string | number> }) => string;

/** A saved list as a dropdown offers it: how many it holds, and that they are leads when they are. */
export function audienceOptionLabel(t: Translate, list: { name: string; kind: 'IN_APP' | 'CRM'; member_count: number }): string {
  const count = list.member_count.toLocaleString();
  return list.kind === 'CRM' ? t('marketing.audiences.crmOption', { vars: { name: list.name, count } }) : `${list.name} · ${count}`;
}
