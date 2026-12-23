import type { DocumentNode } from 'graphql';

import {
  VenueComplaintStatus,
  VenueReplyStyle,
  VenueReviewSource,
} from '@/generated/graphql/graphql';
import { fallbackT } from '@/i18n/fallback';

import * as fragments from '../fragments';
import * as mutations from '../mutations';
import * as queries from '../queries';
import { ReputationScreen } from '../ReputationScreen';
import { REPUTATION_SCREENS } from '../routes';
import {
  makeComplaintSchema,
  makeReplySchema,
  makeReviewLinkSchema,
  makeSettingsSchema,
  REPUTATION_LIMITS,
} from '../schemas';
import { periodWindow } from '../useReputation';

const issues = (result: { success: boolean; error?: { issues: { message: string }[] } }) =>
  result.error?.issues.map((issue) => issue.message) ?? [];

describe('Reviews & ratings registration', () => {
  it('opens the Reviews & ratings screen on its one route', () => {
    expect(REPUTATION_SCREENS).toEqual({ VenueSmartReputation: ReputationScreen });
  });

  it('names every operation and fragment with the module’s own prefix, each once', () => {
    const documents = [
      ...Object.values(queries),
      ...Object.values(mutations),
      ...Object.values(fragments),
    ] as DocumentNode[];
    const names = documents.flatMap((doc) =>
      doc.definitions.map((definition) => ('name' in definition ? definition.name?.value : '')),
    );
    // A query carries the fragments it spreads, so a fragment name repeats; each export still adds one name of its own.
    expect(new Set(names).size).toBe(documents.length);
    for (const name of names) expect(name).toMatch(/^VenueSmartReputation[A-Z]/);
  });
});

describe('periodWindow', () => {
  it('reads the last N days up to now as ISO instants', () => {
    const now = Date.parse('2026-12-23T12:00:00.000Z');
    expect(periodWindow(7, now)).toEqual({
      from: '2026-12-16T12:00:00.000Z',
      to: '2026-12-23T12:00:00.000Z',
    });
    expect(periodWindow(90, now).from).toBe('2026-09-24T12:00:00.000Z');
  });
});

describe('reply rules', () => {
  const schema = makeReplySchema(fallbackT);

  it('asks for a reply first and refuses one longer than Google takes', () => {
    expect(issues(schema.safeParse({ text: '   ' }))).toEqual(['Write a reply first']);
    expect(issues(schema.safeParse({ text: 'x'.repeat(REPUTATION_LIMITS.replyMax + 1) }))).toEqual([
      'Keep it under 4000 characters',
    ]);
  });

  it('keeps a reply at the limit, trimmed', () => {
    const text = 'y'.repeat(REPUTATION_LIMITS.replyMax);
    expect(schema.parse({ text: `  ${text}  ` })).toEqual({ text });
  });
});

describe('complaint rules', () => {
  const schema = makeComplaintSchema(fallbackT);

  it('takes a status, a short name and a note, trimmed', () => {
    expect(
      schema.parse({ status: VenueComplaintStatus.InProgress, assignee: ' Meera ', note: ' ok ' }),
    ).toEqual({ status: VenueComplaintStatus.InProgress, assignee: 'Meera', note: 'ok' });
  });

  it('refuses a name or note over the server’s limits, and an unknown status', () => {
    const tooLong = schema.safeParse({
      status: VenueComplaintStatus.Open,
      assignee: 'a'.repeat(81),
      note: 'n'.repeat(1001),
    });
    expect(issues(tooLong)).toEqual([
      'Keep the name under 80 characters',
      'Keep the note under 1000 characters',
    ]);
    expect(schema.safeParse({ status: 'CLOSED', assignee: '', note: '' }).success).toBe(false);
  });
});

describe('settings rules', () => {
  const schema = makeSettingsSchema(fallbackT);
  const valid = {
    google_place_id: 'ChIJN1t_tDeuEmsRUsoyG83frY4',
    ai_enabled: false,
    brand_voice: 'Friendly',
    reply_style: VenueReplyStyle.Concise,
    complaints_enabled: true,
  };

  it('keeps valid settings, and an empty place id', () => {
    expect(schema.parse(valid)).toEqual(valid);
    expect(schema.parse({ ...valid, google_place_id: '' }).google_place_id).toBe('');
  });

  it('refuses a place id or brand voice over the limits', () => {
    expect(issues(schema.safeParse({ ...valid, google_place_id: 'p'.repeat(201) }))).toEqual([
      'That does not look like a Google place ID',
    ]);
    expect(issues(schema.safeParse({ ...valid, brand_voice: 'v'.repeat(301) }))).toEqual([
      'Keep it under 300 characters',
    ]);
  });
});

describe('review QR rules', () => {
  const schema = makeReviewLinkSchema(fallbackT);

  it('takes a placement with an optional label of up to 40 characters', () => {
    expect(schema.parse({ source: VenueReviewSource.Table, ref: ' T4 ' })).toEqual({
      source: VenueReviewSource.Table,
      ref: 'T4',
    });
    expect(
      issues(schema.safeParse({ source: VenueReviewSource.Nfc, ref: 'r'.repeat(41) })),
    ).toEqual(['Keep it under 40 characters']);
  });
});
