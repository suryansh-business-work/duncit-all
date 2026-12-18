import { describe, expect, it } from 'vitest';
import { validate, type DocumentNode } from 'graphql';
import * as plans from '../../src/plans/plans.documents';
import { serverSchema } from '../pos/schema-mock';

const ALL = Object.entries(plans) as [string, DocumentNode][];

describe('venue plan operations', () => {
  it.each(ALL)('%s is valid against the server schema', (_name, doc) => {
    const schema = serverSchema();
    if (!schema) throw new Error('The server schema was not found');
    expect(validate(schema, doc).map((err) => err.message)).toEqual([]);
  });

  it('covers the five reads and the five writes', () => {
    expect(ALL).toHaveLength(10);
  });
});
