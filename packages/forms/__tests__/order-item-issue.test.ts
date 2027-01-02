import { describe, expect, it } from 'vitest';
import { makeOrderItemIssueSchema } from '../src/schemas/order-item-issue';

const schema = makeOrderItemIssueSchema((key) => key);
const valid = { issue_type: 'DAMAGED', description: 'Cracked on arrival', photos: ['https://img/1.jpg'] };
const errorsOf = (values: unknown) => schema.safeParse(values).error?.issues.map((i) => i.message) ?? [];

describe('makeOrderItemIssueSchema', () => {
  it('accepts a picked type, a description and one to five photos', () => {
    expect(schema.safeParse(valid).success).toBe(true);
    expect(schema.safeParse({ ...valid, photos: Array(5).fill('https://img/1.jpg') }).success).toBe(true);
  });

  it('refuses an unpicked or unknown issue type', () => {
    expect(errorsOf({ ...valid, issue_type: '' })).toEqual(['mweb.itemIssue.errorPickType']);
    expect(errorsOf({ ...valid, issue_type: 'LATE' })).toEqual(['mweb.itemIssue.errorPickType']);
  });

  it('bounds the description after trimming it', () => {
    expect(errorsOf({ ...valid, description: '   short    ' })).toEqual(['mweb.itemIssue.errorDescriptionShort']);
    expect(errorsOf({ ...valid, description: 'a'.repeat(2001) })).toEqual(['mweb.itemIssue.errorDescriptionLong']);
    expect(schema.safeParse({ ...valid, description: 'a'.repeat(2000) }).success).toBe(true);
  });

  it('asks for at least one photo and at most five', () => {
    expect(errorsOf({ ...valid, photos: [] })).toEqual(['mweb.itemIssue.errorPhotoRequired']);
    expect(errorsOf({ ...valid, photos: Array(6).fill('https://img/1.jpg') })).toEqual(['mweb.itemIssue.errorTooManyPhotos']);
  });
});
