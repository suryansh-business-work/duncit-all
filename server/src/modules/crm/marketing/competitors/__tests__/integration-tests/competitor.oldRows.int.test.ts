jest.mock('../../readers', () => ({ readSource: jest.fn() }));
jest.mock('@services/openai/openai.client', () => ({ ...jest.requireActual('@services/openai/openai.client'), openaiChat: jest.fn() }));
jest.mock('@modules/ai/intel/index/intel.indexer', () => ({ ...jest.requireActual('@modules/ai/intel/index/intel.indexer'), ensureCollections: jest.fn(async () => true), indexDocument: jest.fn(async () => 'INDEXED') }));
jest.mock('@modules/ai/intel/index/intel.search', () => ({ hybridSearch: jest.fn(async () => ({ ok: true, hits: [] })) }));

import { Types } from 'mongoose';
import { indexDocument } from '@modules/ai/intel/index/intel.indexer';
import { hybridSearch } from '@modules/ai/intel/index/intel.search';
import { WaConnectionModel, WaGroupModel } from '@modules/crm/whatsapp/whatsapp.model';
import { openaiChat } from '@services/openai/openai.client';
import { SocialAccountModel } from '../../../social/social.model';
import { competitorDetail } from '../../competitor.dashboard';
import { indexCompetitor, ownKnowledge } from '../../competitor.intel';
import { startCompetitorSync, syncPass } from '../../competitor.jobs';
import { CompetitorBusinessModel, CompetitorModel, CompetitorSourceModel, type CompetitorBusinessDoc } from '../../competitor.model';
import { CompetitorCandidateModel, CompetitorScoreModel, CompetitorSuggestionModel } from '../../competitor.results.model';
import { competitorService as svc } from '../../competitor.service';
import { candidateService, suggestionService } from '../../competitor.suggestions';
import { noRead, readOf, type ReadableSource } from '../../competitor.types';
import { readSource } from '../../readers';
import { readWhatsappGroup } from '../../readers/own.reader';
import { answered, business, daysBefore, gone, indexesReady, NOW, refusal, reload, settingsWith, USER } from '../fixtures';

/**
 * Rows written before a field existed hold only what they had then. Each of
 * them still opens, reads, scores and changes like any other.
 */

const read = readSource as jest.Mock;

const insert = async (model: { collection: { insertOne: (doc: never) => Promise<unknown> } }, doc: Record<string, unknown>): Promise<string> => {
  const _id = new Types.ObjectId();
  await model.collection.insertOne({ _id, ...doc } as never);
  return String(_id);
};
const bareCompetitor = (over: Record<string, unknown> = {}) => insert(CompetitorModel, { name: `Bare ${gone()}`, status: 'ACTIVE', ...over });
const bareSource = (owner_id: string, over: Record<string, unknown> = {}) => insert(CompetitorSourceModel, { owner: 'COMPETITOR', owner_id, kind: 'X', key: `X:${gone()}`, is_active: true, next_sync_at: daysBefore(1), ...over });

beforeAll(indexesReady, 60_000);
beforeEach(() => {
  read.mockReset().mockResolvedValue(readOf('WEB_SEARCH', { metrics: { followers: 5 } }));
  (openaiChat as jest.Mock).mockReset().mockResolvedValue(answered({ summary: 'x' }));
});

describe('a competitor with only a name', () => {
  it('is read on a press and by the schedule', async () => {
    const id = await bareCompetitor();
    await bareSource(id);
    await (await startCompetitorSync(id, { kind: 'USER', id: USER })).finished;
    expect(read.mock.calls[0][0]).toMatchObject({ city: '' });
    expect((await reload.competitor(id)).last_synced_at).toBeInstanceOf(Date);
    await CompetitorSourceModel.updateMany({}, { $set: { next_sync_at: daysBefore(1) } });
    expect(await syncPass(settingsWith(), new Date())).toBe(1);
    expect(read).toHaveBeenCalledTimes(2);
  });

  it('opens, is indexed, changed and deleted', async () => {
    const id = await bareCompetitor({ name: 'Bare' });
    expect(await competitorDetail(await reload.competitor(id), null, NOW)).toMatchObject({ competitor: { name: 'Bare', business_ids: [] }, scores: [] });
    await indexCompetitor(id);
    expect((indexDocument as jest.Mock).mock.calls[0][0]).toMatchObject({ title: 'Competitor: Bare', text: expect.stringContaining('Bare is a competitor Duncit tracks.') });
    expect(await svc.update(id, { notes: 'Kept' }, USER)).toMatchObject({ notes: 'Kept', business_ids: [] });
    expect(await svc.remove(id)).toBe(true);
  });

  it('loses a source like any other', async () => {
    const id = await bareCompetitor();
    const source = await bareSource(id, { removed_at: null });
    expect(await svc.removeSource(source)).toBe(true);
    expect((await reload.competitor(id)).source_count).toBe(0);
  });
});

it('waits longer after a source that never counted its failures fails', async () => {
  const id = await bareCompetitor();
  const source = await bareSource(id);
  read.mockResolvedValue(noRead('FAILED', 'WEB_SEARCH', 'No.'));
  await (await startCompetitorSync(id, { kind: 'USER', id: USER })).finished;
  expect(await reload.source(source)).toMatchObject({ fails: 1, status: 'FAILED' });
});

it('indexes a score without dimensions as the score alone', async () => {
  const pods = await business({ name: 'Pods' });
  const id = await bareCompetitor({ business_ids: [String(pods._id)] });
  await insert(CompetitorScoreModel, { business_id: String(pods._id), owner: 'COMPETITOR', owner_id: id, day: '2026-12-01', overall: 70, coverage_pct: 50 });
  await indexCompetitor(id);
  expect((indexDocument as jest.Mock).mock.calls[0][0].text).toContain('Pods: Score 70/100 (rank -, 50% measured): ');
});

it('asks Intel about a business by its name when it has nothing else', async () => {
  await ownKnowledge({ name: 'Pods' } as CompetitorBusinessDoc);
  expect((hybridSearch as jest.Mock).mock.calls[0][0]).toMatchObject({ query: 'Pods', scopes: ['SHARED'], sources: ['MEDIA'], level: 'EMPLOYEE' });
});

describe('a suggestion and a search result with only what they must hold', () => {
  it('are changed and tracked like any other', async () => {
    const pods = String((await business({ name: 'Pods' }))._id);
    const suggestion = await insert(CompetitorSuggestionModel, { business_id: pods, title: 'Idea', key: 'k' });
    expect(await suggestionService.update([suggestion], { status: 'PLANNED' }, USER)).toEqual([expect.objectContaining({ status: 'PLANNED', competitor_ids: [], competitor_names: [], assignee_id: null, assignee_name: '', business_name: 'Pods' })]);
    const candidate = await insert(CompetitorCandidateModel, { business_id: pods, name: 'Playo', key: 'playo', status: 'NEW' });
    expect(await candidateService.add(candidate, USER)).toMatchObject({ name: 'Playo', source_count: 0 });
  });
});

describe('a WhatsApp group and an account with only their ids', () => {
  const JID = '9@g.us';

  it('are offered and added under what they have', async () => {
    const pods = String((await business())._id);
    await insert(WaGroupModel, { connection_key: 'default', group_jid: JID });
    const account = await insert(SocialAccountModel, { provider: 'X', platform: 'X', external_id: 'x1' });
    expect(await svc.whatsappGroups()).toEqual([{ jid: JID, name: JID, members: 0 }]);
    expect(await svc.ownAccounts()).toEqual([{ id: account, platform: 'X', name: '', handle: '', followers: 0 }]);
    expect(await svc.addSource({ business_id: pods, whatsapp_group_jid: JID }, USER)).toMatchObject({ handle: JID, label: '' });
    expect(await svc.addSource({ business_id: pods, social_account_id: account }, USER)).toMatchObject({ kind: 'X', handle: account, url: '', label: '' });
  });

  it('a group nobody’s number is noted on is read by the first that is connected', async () => {
    await insert(WaGroupModel, { connection_key: 'default', group_jid: JID, name: 'Old group' });
    await insert(WaGroupModel, { connection_key: 'default', group_jid: '8@g.us', name: 'Old members', accounts: [{}] });
    await WaConnectionModel.create({ key: 'default', base_url: 'https://wa.test', api_key: 'k', session_id: 'sess1', status: 'CONNECTED', phone: '918791234693' });
    const realFetch = globalThis.fetch;
    globalThis.fetch = jest.fn(async () => Response.json([])) as typeof fetch;
    try {
      for (const [handle, name] of [[JID, 'Old group'], ['8@g.us', 'Old members']]) {
        const read = await readWhatsappGroup({ id: 's', kind: 'WHATSAPP_GROUP', url: '', handle, social_account_id: '', subject: '', city: '' } as ReadableSource, { posts: 1, pages: 1, messages: 20, now: NOW });
        expect(read).toMatchObject({ status: 'OK', profile: { name, bio: '' }, metrics: { members: null } });
      }
    } finally {
      globalThis.fetch = realFetch;
    }
  });
});

it('says a business is gone when it was deleted while it was being saved', async () => {
  const pods = await business({ name: 'Pods' });
  const save = jest.spyOn(CompetitorBusinessModel, 'findByIdAndUpdate').mockImplementationOnce((() => ({
    lean: async () => {
      await CompetitorBusinessModel.deleteOne({ _id: pods._id });
      return null;
    },
  })) as never);
  expect(await refusal(svc.saveBusiness(String(pods._id), { name: 'Pods' }, USER))).toMatchObject({ code: 'NOT_FOUND' });
  save.mockRestore();
});
