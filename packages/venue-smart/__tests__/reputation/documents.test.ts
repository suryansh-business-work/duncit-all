import { describe, expect, it } from 'vitest';
import { validate, type DocumentNode } from 'graphql';
import * as documents from '../../src/reputation/reputation.documents';
import { operationOf, variablesOf } from '../pos/gql-contract';
import { serverSchema } from '../pos/schema-mock';

const isDocument = (value: unknown): value is DocumentNode => typeof value === 'object' && value !== null && (value as { kind?: unknown }).kind === 'Document';
const ALL = Object.entries(documents).filter((entry): entry is [string, DocumentNode] => isDocument(entry[1]));

describe('Reviews & ratings operations', () => {
  it('covers every read and write the owner page sends', () => {
    expect(ALL.map(([, doc]) => operationOf(doc).name).sort()).toEqual(
      [
        'VenueReputationApproveReply',
        'VenueReputationChooseLocation',
        'VenueReputationConnectGoogle',
        'VenueReputationDashboard',
        'VenueReputationDeleteGoogleReply',
        'VenueReputationDisconnectGoogle',
        'VenueReputationDraftReply',
        'VenueReputationGoogleLocations',
        'VenueReputationGoogleReviews',
        'VenueReputationGoogleStatus',
        'VenueReputationOwnerFeedback',
        'VenueReputationRejectReply',
        'VenueReputationReplies',
        'VenueReputationReviewLink',
        'VenueReputationSaveReply',
        'VenueReputationSaveSettings',
        'VenueReputationSettings',
        'VenueReputationSuggestImprovements',
        'VenueReputationSuggestResolution',
        'VenueReputationUpdateComplaint',
      ].sort(),
    );
  });

  it.each(ALL)('%s is valid against the server schema', (_name, doc) => {
    const schema = serverSchema();
    expect(schema).toBeTruthy();
    if (!schema) return;
    expect(validate(schema, doc).map((err) => err.message)).toEqual([]);
  });

  it('never sends a device session: these are the owner calls', () => {
    for (const [, doc] of ALL) expect(Object.keys(variablesOf(doc))).not.toContain('deviceSession');
  });
});
