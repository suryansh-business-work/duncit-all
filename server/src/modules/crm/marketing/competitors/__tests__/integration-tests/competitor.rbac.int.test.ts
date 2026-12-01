jest.mock('../../competitor.jobs', () => ({ ...jest.requireActual('../../competitor.jobs'), startAnalysis: jest.fn(), startBusinessSync: jest.fn(), startCompetitorSync: jest.fn() }));
jest.mock('../../competitor.discovery', () => ({ ...jest.requireActual('../../competitor.discovery'), startSearch: jest.fn() }));
jest.mock('../../competitor.first', () => ({ ensureFirstBusiness: jest.fn() }));

import type { GraphQLContext } from '@context';
import { startSearch } from '../../competitor.discovery';
import { startAnalysis, startBusinessSync, startCompetitorSync } from '../../competitor.jobs';
import { CompetitorBusinessModel, CompetitorModel } from '../../competitor.model';
import { CompetitorSuggestionModel } from '../../competitor.results.model';
import { competitorResolvers } from '../../competitor.resolver';
import { CompetitorSettingsModel } from '../../competitor.settings';
import { as, business, competitor, gone, indexesReady, nobody, refusal } from '../fixtures';

/** Who may do what: the whole marketing team reads and works the list; what spends, deletes or rescores is a manager's. */

type Resolver = (parent: unknown, args: Record<string, unknown>, ctx: GraphQLContext) => unknown;
const operations = { ...competitorResolvers.Query, ...competitorResolvers.Mutation } as unknown as Record<string, Resolver>;
const call = (name: string, ctx: GraphQLContext) => refusal(async () => operations[name]?.({}, ARGS[name] ?? {}, ctx));

const id = gone();
/** Arguments each operation needs to get past its door; none of them names anything that is there. */
const ARGS: Record<string, Record<string, unknown>> = {
  competitorDetail: { id },
  competitorComparison: { business_id: id },
  competitorAnalyses: { business_id: id },
  competitorOwnSources: { business_id: id },
  saveCompetitorBusiness: { id, input: { name: 'Pods' } },
  deleteCompetitorBusiness: { id },
  createCompetitor: { input: { name: 'Misfits', business_ids: [id] } },
  updateCompetitor: { id, input: { name: 'Misfits' } },
  deleteCompetitor: { id },
  addCompetitorSource: { input: { competitor_id: id, link: 'https://misfits.in' } },
  updateCompetitorSource: { id, input: {} },
  removeCompetitorSource: { id },
  syncCompetitor: { id },
  syncCompetitorBusiness: { business_id: id },
  runCompetitorAnalysis: { business_id: id },
  startCompetitorSearch: { business_id: id },
  addCompetitorCandidate: { id },
  dismissCompetitorCandidates: { ids: [id] },
  createCompetitorSuggestion: { input: { business_id: id, title: 'Post reels' } },
  updateCompetitorSuggestions: { ids: [id], input: { status: 'DONE' } },
  deleteCompetitorSuggestion: { id },
  updateCompetitorSettings: { input: { sync_every_hours: 5 } },
};

const MANAGER_ONLY = ['saveCompetitorBusiness', 'deleteCompetitorBusiness', 'deleteCompetitor', 'runCompetitorAnalysis', 'startCompetitorSearch', 'deleteCompetitorSuggestion', 'updateCompetitorSettings'];
const FOR_THE_TEAM = Object.keys(operations).filter((name) => !MANAGER_ONLY.includes(name));
const DOOR = ['UNAUTHENTICATED', 'FORBIDDEN'];

beforeAll(indexesReady, 60_000);

it('knows every operation of the section', () => {
  expect(Object.keys(competitorResolvers.Query)).toHaveLength(14);
  expect(Object.keys(competitorResolvers.Mutation)).toHaveLength(18);
  expect(MANAGER_ONLY.every((name) => name in competitorResolvers.Mutation)).toBe(true);
});

describe.each(Object.keys(operations))('%s', (name) => {
  it('is for nobody who is not signed in', async () => {
    expect(await call(name, nobody)).toMatchObject({ code: 'UNAUTHENTICATED' });
  });

  it.each(['USER', 'HOST', 'FINANCE_MANAGER', 'CRM_MANAGER', 'TECH_MANAGER'])('is not for %s', async (role) => {
    expect(await call(name, as(role))).toMatchObject({ code: 'FORBIDDEN' });
  });

  it('is for nobody without a role', async () => {
    expect(await call(name, as())).toMatchObject({ code: 'FORBIDDEN' });
  });

  it.each(['SUPER_ADMIN', 'CITY_ADMIN', 'MARKETING_MANAGER'])('lets %s past the door', async (role) => {
    expect(DOOR).not.toContain((await call(name, as(role))).code);
  });
});

it.each(MANAGER_ONLY)('%s is not for an editor', async (name) => {
  expect(await call(name, as('MARKETING_EDITOR'))).toMatchObject({ code: 'FORBIDDEN' });
});

it.each(FOR_THE_TEAM)('%s is for an editor too', async (name) => {
  expect(DOOR).not.toContain((await call(name, as('MARKETING_EDITOR'))).code);
});

it('changes and starts nothing for somebody turned away', async () => {
  const pods = await business({ name: 'Pods' });
  const doc = await competitor([pods], { name: 'Misfits' });
  const podsId = String(pods._id);
  await CompetitorSuggestionModel.create({ business_id: podsId, title: 'Idea', key: 'k' });
  const attempts: [string, Record<string, unknown>][] = [
    ['deleteCompetitorBusiness', { id: podsId }],
    ['deleteCompetitor', { id: String(doc._id) }],
    ['deleteCompetitorSuggestion', { id: String((await CompetitorSuggestionModel.findOne())?._id) }],
    ['saveCompetitorBusiness', { id: podsId, input: { name: 'Taken' } }],
    ['updateCompetitorSettings', { input: { sync_enabled: false } }],
    ['runCompetitorAnalysis', { business_id: podsId }],
    ['startCompetitorSearch', { business_id: podsId }],
  ];
  for (const [name, args] of attempts) expect(await refusal(async () => operations[name]?.({}, args, as('MARKETING_EDITOR')))).toMatchObject({ code: 'FORBIDDEN' });
  for (const name of ['syncCompetitor', 'syncCompetitorBusiness']) expect((await refusal(async () => operations[name]?.({}, { id: String(doc._id), business_id: podsId }, as('HOST')))).code).toBe('FORBIDDEN');
  expect((await CompetitorBusinessModel.find().lean()).map(({ name }) => name)).toEqual(['Pods']);
  expect(await CompetitorModel.countDocuments()).toBe(1);
  expect(await CompetitorSuggestionModel.countDocuments()).toBe(1);
  expect(await CompetitorSettingsModel.countDocuments()).toBe(0);
  for (const start of [startAnalysis, startBusinessSync, startCompetitorSync, startSearch]) expect(start).not.toHaveBeenCalled();
});
