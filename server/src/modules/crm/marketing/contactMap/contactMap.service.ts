import type { Types } from 'mongoose';
import { defaultDialCode } from '@modules/crm/call/phone';
import { inSequence } from '@utils/in-sequence';
import { stoppedNumbers } from '../campaigns/reach/whatsapp.reach';
import { ContactIndex, ContactSearch } from './contactMap.match';
import { accountRecords, storedRecords } from './contactMap.records';
import type { ContactRecord, FoundContact } from './contactMap.types';

/** Finding the contacts a person is missing in the other records Duncit has of them. */

/** Somebody in an audience, as far as looking them up goes. */
export interface Mappable {
  type: string;
  id: Types.ObjectId | null;
  emails: readonly { address: string }[];
  whatsapp: string;
  active: boolean;
  consent: { do_not_campaign?: boolean; opted_out_at?: Date | null } | null;
}

/** A number leads to an address, and that to a handle: two steps, and no further from who was asked for. */
const ROUNDS = [1, 2];

/** Everything Duncit keeps but the accounts, read once for as many audiences as are looked up with it. */
export const readRecords = async (): Promise<ContactRecord[]> => storedRecords(await defaultDialCode());

/** Whoever may be looked up: not a closed account, and nobody who asked not to be written to. */
async function lookedUp<T extends Mappable>(people: readonly T[]): Promise<T[]> {
  const open = people.filter(({ active, consent }) => active && !consent?.do_not_campaign && !consent?.opted_out_at);
  const stopped = await stoppedNumbers(open.map((person) => person.whatsapp).filter(Boolean));
  return open.filter((person) => !stopped.has(person.whatsapp));
}

const subjectOf = (person: Mappable) => ({
  type: person.type,
  id: person.id ? String(person.id) : null,
  emails: person.emails.map(({ address }) => address),
  numbers: person.whatsapp ? [person.whatsapp] : [],
  handles: [],
});

/** What other records add to each of these people. Somebody nothing was found for is not in it. */
export async function findContacts<T extends Mappable>(people: readonly T[], records?: readonly ContactRecord[]): Promise<Map<T, FoundContact[]>> {
  const asked = await lookedUp(people);
  if (asked.length === 0) return new Map();
  const index = new ContactIndex();
  index.add(records ?? (await readRecords()));
  const known = new Set<string>();
  const addAccounts = async (emails: readonly string[], numbers: readonly string[], ids: readonly string[]) => {
    const accounts = await accountRecords({ emails: [...new Set(emails)], numbers: [...new Set(numbers)] }, ids);
    index.add(accounts.filter(({ id }) => !known.has(id)));
    for (const { id } of accounts) known.add(id);
  };
  // Their own accounts first: a search starts from the handles its own record keeps.
  await addAccounts([], [], asked.filter((person) => person.type === 'USER').map((person) => String(person.id)));
  const searches = asked.map((person) => ({ person, search: new ContactSearch(subjectOf(person), index) }));
  await inSequence(ROUNDS, async () => {
    const keys = searches.map(({ search }) => search.keys);
    await addAccounts(
      keys.flatMap(({ emails }) => emails),
      keys.flatMap(({ numbers }) => numbers),
      []
    );
    for (const { search } of searches) search.look(index);
  });
  return new Map(searches.flatMap(({ person, search }) => (search.found.length > 0 ? [[person, search.found] as const] : [])));
}
