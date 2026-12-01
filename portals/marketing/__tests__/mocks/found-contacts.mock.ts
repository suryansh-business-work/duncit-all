import { GraphQLError } from 'graphql';
import type { MockedResponse } from '@apollo/client/testing';
import { AUDIENCE_CONTACT_MAP, MARK_AUDIENCE_CONTACTS_SEEN, REFRESH_AUDIENCE_CONTACTS } from '../../src/pages/found-contacts/queries';
import type { AudienceContactMap, FoundContact } from '../../src/pages/found-contacts/types';

/** What the contact mapping found for a list, and for one person. */
export const makeFoundContact = (over: Partial<FoundContact> = {}): FoundContact => ({
  id: 'f1',
  name: 'Asha Rao',
  found: 'EMAIL',
  value: 'a***@example.com',
  via: 'NUMBER',
  source: 'USER',
  source_name: 'Asha R',
  found_at: '2026-11-30T06:00:00.000Z',
  ...over,
});

export const makeContactMap = (over: Partial<AudienceContactMap> = {}): AudienceContactMap => ({
  list_id: 'l1',
  checked_at: '2026-11-30T06:00:00.000Z',
  people: 14,
  new_people: 3,
  found: [
    { found: 'EMAIL', count: 12 },
    { found: 'NUMBER', count: 1 },
    { found: 'INSTAGRAM', count: 4 },
    { found: 'ACCOUNT', count: 1 },
  ],
  sources: [
    { source: 'USER', count: 10 },
    { source: 'HOST_LEAD', count: 8 },
  ],
  ...over,
});

const toGql = (map: AudienceContactMap) => ({
  __typename: 'AudienceContactMap',
  ...map,
  found: map.found.map((row) => ({ __typename: 'FoundContactKindCount', ...row })),
  sources: map.sources.map((row) => ({ __typename: 'FoundContactSourceCount', ...row })),
});

const answer = (field: string, map: AudienceContactMap, failWith?: string) =>
  failWith ? { result: { errors: [new GraphQLError(failWith)] } } : { result: { data: { [field]: toGql(map) } } };

export const contactMapMock = (map = makeContactMap(), failWith?: string): MockedResponse => ({
  request: { query: AUDIENCE_CONTACT_MAP, variables: { list_id: map.list_id } },
  ...answer('audienceContactMap', map, failWith),
});

export const refreshContactsMock = (map = makeContactMap(), failWith?: string): MockedResponse => ({
  request: { query: REFRESH_AUDIENCE_CONTACTS, variables: { list_id: map.list_id } },
  ...answer('refreshAudienceContacts', map, failWith),
});

export const contactsSeenMock = (map = makeContactMap({ new_people: 0 }), failWith?: string): MockedResponse => ({
  request: { query: MARK_AUDIENCE_CONTACTS_SEEN, variables: { list_id: map.list_id } },
  ...answer('markAudienceContactsSeen', map, failWith),
});
