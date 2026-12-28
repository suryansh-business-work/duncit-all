import { Types } from 'mongoose';
import { aliasOf, entitySignature, indexBody, indexProjection, newIndexName, toIndexDocument } from '../../search.mapping';
import { SEARCH_ENTITIES, SEARCH_NOT_INDEXED } from '../../search.registry';

describe('toIndexDocument', () => {
  const entity = { fields: ['name', 'contacts.email', 'tags', 'count'] };
  const _id = new Types.ObjectId('6b329dc24046b7c5f32bb221');

  it('takes only the declared text, out of nested lists too', () => {
    const record = { _id, name: 'Asha', contacts: [{ email: 'a@example.test' }, { email: null }, 'odd'], tags: ['x', '', 'y'], count: 7, password: 'secret' };
    expect(toIndexDocument(entity, record)).toEqual({
      id: String(_id),
      created: _id.getTimestamp(),
      name: ['Asha'],
      contacts__email: ['a@example.test'],
      tags: ['x', 'y'],
    });
  });

  it('gives a record whose id carries no time none', () => {
    expect(toIndexDocument(entity, { _id: 'key-1' })).toEqual({ id: 'key-1', created: undefined });
    expect(toIndexDocument(entity, { _id: { getTimestamp: () => 'no date' } as never }).created).toBeUndefined();
  });

  it('keeps long text in pieces that overlap, so words at the joins are still found', () => {
    const text = Array.from({ length: 20_000 }, (_, i) => String.fromCodePoint(97 + (i % 26))).join('');
    const pieces = toIndexDocument({ fields: ['name'] }, { _id, name: text }).name as string[];
    expect(pieces.length).toBeGreaterThan(2);
    expect(Math.max(...pieces.map((piece) => piece.length))).toBe(8_000);
    expect(pieces[1].startsWith(pieces[0].slice(-200))).toBe(true);
    expect(text.endsWith(pieces.at(-1) as string)).toBe(true);
  });

  it('builds a computed field from its stored parts', () => {
    const record = { _id, profile: { first_name: 'Asha' }, auth: { phone: { extension: '+91', number: '900' } } };
    expect(toIndexDocument(SEARCH_ENTITIES.User, record)).toMatchObject({ full_name: 'Asha ', full_phone: '+91900' });
  });
});

describe('index definitions', () => {
  it('refuses unknown fields, keeps no copy of the record and analyses only catalogue records', () => {
    expect(indexBody(SEARCH_ENTITIES.Club)).toMatchObject({
      settings: { number_of_replicas: 0, analysis: { analyzer: { near: {}, sounds: {} } } },
      mappings: { dynamic: 'strict', _source: { enabled: false }, properties: { club_name: { type: 'wildcard', fields: { near: {}, sounds: {} } } } },
    });
    const user = indexBody(SEARCH_ENTITIES.User);
    expect(user.settings).not.toHaveProperty('analysis');
    expect(Object.keys(user.mappings.properties)).toEqual(expect.arrayContaining(['auth__email', 'full_name']));
  });

  it('changes its signature with the mapping, and names each version', () => {
    const base = entitySignature({ fields: ['a'] });
    expect(entitySignature({ fields: ['a'] })).toBe(base);
    expect(entitySignature({ fields: ['a', 'b'] })).not.toBe(base);
    expect(aliasOf('StoreProduct')).toBe('duncit-local-store-product');
    expect(newIndexName('Club', 'abc', 5)).toBe('duncit-local-club-vabc-5');
    expect(newIndexName('Club', 'abc')).toMatch(/^duncit-local-club-vabc-\d{13}$/);
  });

  it('reads only what it indexes', () => {
    expect(indexProjection({ fields: ['a.b'] })).toEqual({ 'a.b': 1 });
    expect(indexProjection(SEARCH_ENTITIES.User)).toMatchObject({ 'auth.phone.extension': 1 });
  });
});

describe('the registry', () => {
  it('indexes no secret, code or payment credential', () => {
    const fields = Object.entries(SEARCH_ENTITIES).flatMap(([name, entity]) => entity.fields.map((field) => `${name}.${field}`));
    expect(fields.filter((field) => /password|otp|token|secret|pin$|account_number|upi|ifsc|card_number|passcode|last4|pan$|aadhaar/i.test(field))).toEqual([]);
    for (const left of Object.keys(SEARCH_NOT_INDEXED)) {
      expect(fields).not.toContain(left);
      expect(SEARCH_ENTITIES).not.toHaveProperty([left]);
    }
  });

  it('never offers near matches on people, orders or payments', () => {
    for (const name of ['User', 'Payment', 'ProductOrder', 'GiftCard', 'HrEmployee', 'Host', 'EventTicket']) expect(SEARCH_ENTITIES[name].near).toBeUndefined();
  });
});
