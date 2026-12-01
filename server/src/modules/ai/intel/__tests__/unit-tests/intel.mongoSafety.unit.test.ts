/**
 * Live-database safety rules: what a read may contain, what a write may do and
 * what is stripped before anything reaches the model or the screen.
 */
import mongoose from 'mongoose';
import { assertNoForbidden, assertNoSensitiveFields, assertWriteShape, describeShape, fromExtendedJson, previewUpdate, redact, sanitizePipeline, typeName, UnsafeQueryError } from '../../connectors/mongo/mongo.safety';

describe('assertNoForbidden', () => {
  it.each(['$where', '$function', '$accumulator', '$out', '$merge', '$objectToArray', '$getField'])('refuses %s at any depth', (op) => {
    expect(() => assertNoForbidden({ a: { b: [{ [op]: 'x' }] } })).toThrow(UnsafeQueryError);
    expect(() => assertNoForbidden({ a: { b: [{ [op]: 'x' }] } })).toThrow(/a\.b\[0\]/);
  });

  it('accepts ordinary filters with operators', () => {
    expect(() => assertNoForbidden({ status: { $in: ['A', 'B'] }, created_at: { $gte: '2026-01-01' } })).not.toThrow();
  });
});

describe('assertNoSensitiveFields', () => {
  it.each([
    ['a filter on a protected field', { 'bank_account.ifsc': { $exists: true } }],
    ['one nested in $and', { $and: [{ status: 'LIVE' }, { password_hash: /^a/ }] }],
    ['an expression reading one', { $expr: { $eq: ['$pan_number', 'X'] } }],
    ['a rename', { plain: '$password_hash' }],
    ['a rename through $$ROOT', { plain: '$$ROOT.bank_account' }],
    ['a projection', { pan: 1 }],
    ['a join on one', { $lookup: { from: 'users', localField: 'upi_id', foreignField: 'x', as: 'u' } }],
    ['a join against one', { $lookup: { from: 'users', localField: 'x', foreignField: 'otp', as: 'u' } }],
  ])('refuses %s', (_what, query) => {
    expect(() => assertNoSensitiveFields(query)).toThrow(/is protected and cannot be used in a query/);
  });

  it('leaves ordinary fields, operators and values alone', () => {
    expect(() => assertNoSensitiveFields({ pincode: '226010', name: 'password', tags: ['otp', 'bank'], price: { $gte: 100 }, shipping: '$shipping_fee' })).not.toThrow();
    for (const value of [undefined, null, 5, 'bank']) expect(() => assertNoSensitiveFields(value)).not.toThrow();
  });
});

describe('sanitizePipeline', () => {
  const only = (...names: string[]) => (name: string) => names.includes(name);

  it('appends a row cap no larger than 50', () => {
    const out = sanitizePipeline([{ $match: { a: 1 } }], only('pods'), 500);
    expect(out.at(-1)).toEqual({ $limit: 50 });
    expect(sanitizePipeline([{ $match: {} }], only('pods'), 10).at(-1)).toEqual({ $limit: 10 });
  });

  it('refuses write stages, unknown stages, empty stages and multi-key stages', () => {
    expect(() => sanitizePipeline([{ $out: 'x' }], only(), 10)).toThrow(UnsafeQueryError);
    expect(() => sanitizePipeline([{ $geoNear: {} }], only(), 10)).toThrow(/not allowed in a read/);
    expect(() => sanitizePipeline([null], only(), 10)).toThrow(/\(empty\) is not allowed/);
    expect(() => sanitizePipeline([{ $match: {}, $sort: {} }], only(), 10)).toThrow(UnsafeQueryError);
  });

  it('lets $lookup read only permitted collections', () => {
    expect(() => sanitizePipeline([{ $lookup: { from: 'users', as: 'u' } }], only('pods'), 10)).toThrow(/permitted collections/);
    expect(() => sanitizePipeline([{ $lookup: { as: 'u', pipeline: [] } }], only('pods'), 10)).toThrow(/permitted collections/);
    expect(() => sanitizePipeline([{ $lookup: undefined }], only('pods'), 10)).toThrow(/permitted collections/);
    expect(() => sanitizePipeline([{ $lookup: { from: 'clubs', as: 'c' } }], only('pods', 'clubs'), 10)).not.toThrow();
  });

  it('checks the pipelines inside $lookup and $facet the same way', () => {
    const hidden = { $lookup: { from: 'payments', as: 'p' } };
    expect(() => sanitizePipeline([{ $lookup: { from: 'pods', as: 'x', pipeline: [hidden] } }], only('pods'), 10)).toThrow(/permitted collections/);
    expect(() => sanitizePipeline([{ $facet: { a: [{ $match: {} }], b: [hidden] } }], only('pods'), 10)).toThrow(/permitted collections/);
    expect(() => sanitizePipeline([{ $facet: { a: [{ $unionWith: 'payments' }] } }], only('pods'), 10)).toThrow(/\$unionWith is not allowed/);
    expect(() => sanitizePipeline([{ $facet: { a: { $match: {} } } }], only('pods'), 10)).toThrow(/array/);
    expect(() => sanitizePipeline([{ $facet: null }], only('pods'), 10)).not.toThrow();
    expect(() => sanitizePipeline([{ $lookup: { from: 'pods', as: 'x', pipeline: [{ $match: {} }] } }], only('pods'), 10)).not.toThrow();
  });

  it('refuses to group or rename by a protected field', () => {
    expect(() => sanitizePipeline([{ $group: { _id: '$bank_account.account_number' } }], only('hosts'), 10)).toThrow(/protected/);
    expect(() => sanitizePipeline([{ $group: { _id: '$city', hosts: { $sum: 1 } } }], only('hosts'), 10)).not.toThrow();
  });

  it('refuses something that is not an array and pipelines over 20 stages', () => {
    expect(() => sanitizePipeline({ $match: {} }, only(), 10)).toThrow(/array/);
    expect(() => sanitizePipeline(Array.from({ length: 21 }, () => ({ $match: {} })), only(), 10)).toThrow(/20 stages/);
  });
});

describe('assertWriteShape', () => {
  it('requires a non-empty filter for updates and deletes — never "every document"', () => {
    expect(() => assertWriteShape('deleteMany', {}, {})).toThrow(/non-empty filter/);
    expect(() => assertWriteShape('updateMany', null, { $set: { a: 1 } })).toThrow(/non-empty filter/);
  });

  it('requires update operators, refusing a replacement document', () => {
    expect(() => assertWriteShape('updateOne', { _id: 1 }, { name: 'x' })).toThrow(/operators/);
    expect(() => assertWriteShape('updateOne', { _id: 1 }, { $set: { name: 'x' } })).not.toThrow();
  });

  it('accepts one plain document for insertOne and refuses operators in it', () => {
    expect(() => assertWriteShape('insertOne', {}, { name: 'x' })).not.toThrow();
    expect(() => assertWriteShape('insertOne', {}, { $set: { a: 1 } })).toThrow(/operators/);
    expect(() => assertWriteShape('insertOne', {}, [{ a: 1 }])).toThrow(/one document/);
  });

  it('refuses unknown operations and code-running operators in the payload', () => {
    expect(() => assertWriteShape('drop', { a: 1 }, {})).toThrow(/Unknown write operation/);
    expect(() => assertWriteShape('updateOne', { a: 1 }, { $set: { b: { $function: 'x' } } })).toThrow(UnsafeQueryError);
  });
});

describe('redact', () => {
  it('removes credential-like fields at any depth and keeps the rest', () => {
    const out = redact({ name: 'Asha', password: 'p', profile: { api_key: 'k', city: 'BLR' }, tokens: [{ refresh_token: 'r' }] }) as Record<string, unknown>;
    expect(out).toEqual({ name: 'Asha', password: '[redacted]', profile: { api_key: '[redacted]', city: 'BLR' }, tokens: '[redacted]' });
  });

  it('removes bank and identity fields, and keeps the ones that only look like them', () => {
    expect(redact({ name: 'Asha', bank_account: { ifsc: 'HDFC0001' }, panNumber: 'ABCDE1234F', aadhar_number: '1', company: 'Duncit' })).toEqual({ name: 'Asha', bank_account: '[redacted]', panNumber: '[redacted]', aadhar_number: '[redacted]', company: 'Duncit' });
  });

  it('masks secrets written into ordinary text', () => {
    const out = redact({
      note: 'Use mongodb://duncit:hunter2@host:27017/test then call',
      key: 'key sk-abcdefghijklmnopqrstuv end',
      jwt: 'eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxMjM0NSJ9.c2lnbmF0dXJl',
      pem: '-----BEGIN PRIVATE KEY-----\nMIIE\n-----END PRIVATE KEY----- after',
    }) as Record<string, string>;
    expect(out).toEqual({ note: 'Use mongodb://[redacted]@host:27017/test then call', key: 'key [redacted] end', jwt: '[redacted]', pem: '[redacted] after' });
  });

  it('turns ObjectIds and dates into strings and cuts very long strings', () => {
    const id = new mongoose.Types.ObjectId();
    const out = redact({ id, at: new Date('2026-01-02T03:04:05Z'), note: 'x'.repeat(2500) }) as Record<string, string>;
    expect(out.id).toBe(id.toHexString());
    expect(out.at).toBe('2026-01-02T03:04:05.000Z');
    expect(out.note).toHaveLength(2001);
  });
});

describe('fromExtendedJson', () => {
  it('turns $oid and $date into BSON values for a live filter', () => {
    const hex = '65a1b2c3d4e5f6a7b8c9d0e1';
    const out = fromExtendedJson<{ _id: mongoose.Types.ObjectId; at: Date }>({ _id: { $oid: hex }, at: { $date: '2026-01-01T00:00:00Z' } });
    expect(String(out._id)).toBe(hex);
    expect(out.at).toBeInstanceOf(Date);
  });
});

describe('previewUpdate', () => {
  it('applies $set, $unset and $inc (dotted paths too) to a copy', () => {
    const doc = { a: 1, b: { c: 2 }, d: 'x' };
    expect(previewUpdate(doc, { $set: { 'b.c': 5 }, $unset: { d: '' }, $inc: { a: 2 } })).toEqual({ a: 3, b: { c: 5 } });
    expect(doc).toEqual({ a: 1, b: { c: 2 }, d: 'x' });
  });

  it('answers null for operators it cannot simulate', () => {
    expect(previewUpdate({ a: [1] }, { $push: { a: 2 } })).toBeNull();
  });
});

describe('describeShape / typeName', () => {
  it('lists field paths with every type seen across samples', () => {
    const shape = describeShape([{ title: 'a', seats: 3, venue: { city: 'BLR' } }, { title: null, seats: 4 }]);
    expect(shape).toEqual(expect.arrayContaining([{ path: 'title', types: ['string', 'null'] }, { path: 'seats', types: ['number'] }, { path: 'venue.city', types: ['string'] }]));
  });

  it('names arrays, dates and ObjectIds', () => {
    expect(typeName([])).toBe('array');
    expect(typeName(new Date())).toBe('date');
    expect(typeName(new mongoose.Types.ObjectId())).toBe('ObjectId');
  });
});
