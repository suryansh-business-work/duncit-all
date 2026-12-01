import { isWhatsappDestination } from '@utils/phone';
import { FOUND_SOURCES, FOUND_VIA, type ContactKeys, type ContactRecord, type ContactSubject, type FoundContact, type FoundKind, type FoundVia } from './contactMap.types';

/**
 * How two records are known to be the same person: an equal number (with its
 * country code), an equal email address or an equal Instagram handle. A shared
 * name is never enough.
 */

/** What a person and a record can have in common, read off either. */
const KEYS: Readonly<Record<FoundVia, keyof ContactKeys>> = { NUMBER: 'numbers', EMAIL: 'emails', INSTAGRAM: 'handles' };

/** A number or an address that leads to more different contacts than this is a shared desk, not one person. */
const MOST_DIFFERENT = 3;

interface Hit {
  record: ContactRecord;
  via: FoundVia;
}

const rank = ({ record, via }: Hit): number => FOUND_SOURCES.indexOf(record.source) * FOUND_VIA.length + FOUND_VIA.indexOf(via);

/** The records, by everything a person can be recognised on. */
export class ContactIndex {
  private readonly byKey = new Map<string, ContactRecord[]>();
  private readonly byRecord = new Map<string, ContactRecord[]>();

  add(records: readonly ContactRecord[]): void {
    for (const record of records) {
      const own = `${record.source}:${record.id}`;
      this.byRecord.set(own, [...(this.byRecord.get(own) ?? []), record]);
      for (const via of FOUND_VIA) {
        for (const value of record[KEYS[via]]) {
          const key = `${via}:${value}`;
          const held = this.byKey.get(key);
          if (held) held.push(record);
          else this.byKey.set(key, [record]);
        }
      }
    }
  }

  /** The handles a person's own record keeps, which is all an audience does not read of it. */
  ownHandles(subject: ContactSubject): string[] {
    return (this.byRecord.get(`${subject.type}:${subject.id ?? ''}`) ?? []).flatMap((record) => record.handles);
  }

  /** Every other record that is this person, the most trusted first. */
  hits(subject: ContactSubject): Hit[] {
    const found = FOUND_VIA.flatMap((via) =>
      subject[KEYS[via]].flatMap((value) => (this.byKey.get(`${via}:${value}`) ?? []).map((record): Hit => ({ record, via })))
    );
    return found.filter(({ record }) => record.source !== subject.type || record.id !== subject.id).sort((a, b) => rank(a) - rank(b));
  }
}

/** What a record offers of one kind. */
function offered({ source, id, emails, numbers, handles }: ContactRecord, kind: FoundKind): string[] {
  switch (kind) {
    case 'EMAIL':
      return emails;
    case 'NUMBER':
      return numbers.filter(isWhatsappDestination);
    case 'INSTAGRAM':
      return handles;
    default:
      return source === 'USER' ? [id] : [];
  }
}

/** The best contact of this kind among the hits, or null when there is none or they disagree too much to be one person. */
function pick(hits: readonly Hit[], kind: FoundKind): FoundContact | null {
  const all = hits.flatMap(({ record, via }) => offered(record, kind).map((value) => ({ record, via, value })));
  if (all.length === 0 || new Set(all.map(({ value }) => value)).size > MOST_DIFFERENT) return null;
  const [{ record, via, value }] = all;
  return { found: kind, value, via, source: record.source, source_id: record.id, source_name: record.name };
}

/** What a person is missing. Somebody who is an account is not looked up as one. */
function missing(subject: ContactSubject): FoundKind[] {
  return [
    ...(subject.emails.length === 0 ? ['EMAIL' as const] : []),
    ...(subject.numbers.length === 0 ? ['NUMBER' as const] : []),
    ...(subject.handles.length === 0 ? ['INSTAGRAM' as const] : []),
    ...(subject.type === 'USER' ? [] : ['ACCOUNT' as const]),
  ];
}

/** One person being looked up. What one round finds is what the next looks by, so a number leads to an address and that to a handle. */
export class ContactSearch {
  readonly found: FoundContact[] = [];
  private readonly subject: ContactSubject;
  private wanted: FoundKind[];

  constructor(subject: ContactSubject, index: ContactIndex) {
    const handles = [...new Set([...subject.handles, ...index.ownHandles(subject)])];
    this.subject = { ...subject, handles };
    this.wanted = missing(this.subject);
  }

  /** What to look by: everything known of the person so far. */
  get keys(): ContactKeys {
    return this.subject;
  }

  /** One round. */
  look(index: ContactIndex): void {
    const hits = index.hits(this.subject);
    const fresh = this.wanted.map((kind) => pick(hits, kind)).filter((one): one is FoundContact => one !== null);
    this.found.push(...fresh);
    this.wanted = this.wanted.filter((kind) => !fresh.some(({ found }) => found === kind));
    for (const { found, value } of fresh) if (found !== 'ACCOUNT') this.subject[KEYS[found]] = [value];
  }
}
