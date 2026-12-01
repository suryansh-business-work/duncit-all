import type { CampaignPerson } from '../campaigns/campaignPeople';
import type { Planned } from '../campaigns/reach/reach.types';
import { findContacts } from './contactMap.service';
import type { FoundContact, FoundSource } from './contactMap.types';

/** The people of a campaign, with the address or number they lacked when another record of theirs has it. */

function filled(person: CampaignPerson, found: readonly FoundContact[]): CampaignPerson {
  const email = person.emails.length === 0 ? found.find((one) => one.found === 'EMAIL') : undefined;
  const number = person.whatsapp ? undefined : found.find((one) => one.found === 'NUMBER');
  return {
    ...person,
    ...(email ? { emails: [{ address: email.value, name: person.name || email.source_name, found: email }] } : {}),
    ...(number ? { whatsapp: number.value, whatsapp_name: person.whatsapp_name || number.source_name, has_number: true, whatsapp_found: number } : {}),
  };
}

/** The same people in the same order. Whoever can already be written to both ways is left as they are. */
export async function withFoundContacts(people: readonly CampaignPerson[]): Promise<CampaignPerson[]> {
  const found = await findContacts(people.filter((person) => person.emails.length === 0 || !person.whatsapp));
  return people.map((person) => {
    const theirs = found.get(person);
    return theirs ? filled(person, theirs) : person;
  });
}

/** How the address a person is written to on was found; null when it is their own. */
export function foundOf({ person, address }: Planned): FoundContact | null {
  const email = person.emails.find((one) => one.address === address);
  if (email) return email.found ?? null;
  return person.whatsapp === address ? (person.whatsapp_found ?? null) : null;
}

/** How a recipient's row says it. */
export interface FoundOnRow {
  found_via: FoundContact['via'] | null;
  found_source: FoundSource | null;
  found_id: string;
}

export function foundOnRow(planned: Planned): FoundOnRow {
  const found = foundOf(planned);
  return { found_via: found?.via ?? null, found_source: found?.source ?? null, found_id: found?.source_id ?? '' };
}

/** How many of those a message goes to are written to on a contact the mapping found, by where it was. */
export function foundCounts(send: readonly Planned[]): { source: FoundSource; count: number }[] {
  const counts = new Map<FoundSource, number>();
  for (const planned of send) {
    const found = foundOf(planned);
    if (found) counts.set(found.source, (counts.get(found.source) ?? 0) + 1);
  }
  return [...counts].map(([source, count]) => ({ source, count })).sort((a, b) => b.count - a.count || a.source.localeCompare(b.source));
}
