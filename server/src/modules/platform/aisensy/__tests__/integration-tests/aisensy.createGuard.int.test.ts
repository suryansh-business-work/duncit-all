/**
 * The duplicate guard against a real MongoDB: the unique index on the claim is
 * what lets exactly one of two concurrent creates through, so it is exercised
 * here rather than mocked. AiSensy itself (its lists and creates) is the only
 * thing faked.
 */
import { GraphQLError } from 'graphql';
import { createCampaign, createTemplate, listCampaigns, listTemplates } from '../../aisensy.project';
import { AisensyCreateClaimModel } from '../../aisensy.createClaim.model';
import {
  CLAIM_LEASE_MS,
  CREATE_IN_PROGRESS,
  createCampaignOnce,
  createTemplateOnce,
  DUPLICATE_CAMPAIGN,
  DUPLICATE_TEMPLATE,
  REPLAY_MS,
  type TemplateCreateInput,
} from '../../aisensy.createGuard';

jest.mock('../../aisensy.project', () => ({
  listTemplates: jest.fn(),
  listCampaigns: jest.fn(),
  createTemplate: jest.fn(),
  createCampaign: jest.fn(),
}));

const templates = listTemplates as jest.Mock;
const campaigns = listCampaigns as jest.Mock;
const submitTemplate = createTemplate as jest.Mock;
const bindCampaign = createCampaign as jest.Mock;

const input: TemplateCreateInput = {
  name: 'welcome_offer',
  category: 'MARKETING',
  language: 'English',
  type: 'TEXT',
  body: 'Hi {{1}}',
  sample: 'Hi Asha',
};

const listedTemplate = (name: string, status = 'APPROVED') => ({ id: `id-${name}`, name, status, language: 'en' });
const listedCampaign = (name: string, template_name = 'welcome_offer') => ({ id: `c-${name}`, name, status: 'LIVE', template_name });

async function errorOf(promise: Promise<unknown>): Promise<GraphQLError> {
  const error = await promise.then(
    () => null,
    (caught: unknown) => caught
  );
  expect(error).toBeInstanceOf(GraphQLError);
  return error as GraphQLError;
}

/** A create that only answers when the test says so, to hold two requests side by side. */
function deferred<T>() {
  let resolve: (value: T) => void = () => undefined;
  const promise = new Promise<T>((done) => {
    resolve = done;
  });
  return { promise, resolve };
}

beforeAll(() => AisensyCreateClaimModel.init());

beforeEach(() => {
  templates.mockReset().mockResolvedValue([listedTemplate('something_else')]);
  campaigns.mockReset().mockResolvedValue([listedCampaign('something_else')]);
  submitTemplate.mockReset().mockResolvedValue({ name: 'welcome_offer', status: 'PENDING', reason: '' });
  bindCampaign.mockReset().mockResolvedValue({ name: 'welcome', status: 'LIVE', template_name: 'welcome_offer' });
});

describe('createTemplateOnce', () => {
  it('creates a template whose name AiSensy does not have, and keeps the claim for the replay window', async () => {
    const before = Date.now();

    await expect(createTemplateOnce(input)).resolves.toEqual({ name: 'welcome_offer', status: 'PENDING', reason: '' });

    expect(submitTemplate).toHaveBeenCalledWith(input);
    const claim = await AisensyCreateClaimModel.findOne({ kind: 'template' }).lean();
    expect(claim).toMatchObject({ key: 'welcome_offer', state: 'DONE', result: { name: 'welcome_offer', status: 'PENDING' } });
    expect(claim?.expires_at.getTime()).toBeGreaterThanOrEqual(before + REPLAY_MS);
  });

  it('refuses a name AiSensy already has, naming it, and frees the name again', async () => {
    templates.mockResolvedValue([listedTemplate('welcome_offer', 'APPROVED')]);

    const error = await errorOf(createTemplateOnce(input));

    expect(error.extensions).toMatchObject({
      code: DUPLICATE_TEMPLATE,
      existing: { kind: 'template', name: 'welcome_offer', status: 'APPROVED', template_name: '' },
    });
    expect(error.message).toBe(
      'A WhatsApp template named "welcome_offer" already exists at AiSensy (status APPROVED). Choose a different name.'
    );
    expect(submitTemplate).not.toHaveBeenCalled();
    expect(await AisensyCreateClaimModel.countDocuments()).toBe(0);
  });

  it.each(['  welcome_offer  ', 'WELCOME_OFFER', 'Welcome_Offer\t'])('refuses %j when AiSensy has welcome_offer', async (name) => {
    templates.mockResolvedValue([listedTemplate('welcome_offer')]);

    const error = await errorOf(createTemplateOnce({ ...input, name }));

    expect(error.extensions.code).toBe(DUPLICATE_TEMPLATE);
    expect(submitTemplate).not.toHaveBeenCalled();
  });

  it('refuses a listed name that differs only in case and inner spacing', async () => {
    templates.mockResolvedValue([listedTemplate('Welcome   Offer', '')]);

    const error = await errorOf(createTemplateOnce({ ...input, name: 'welcome offer' }));

    expect(error.message).toContain('"Welcome   Offer" already exists at AiSensy (status unknown)');
  });

  it('lets a different name through', async () => {
    templates.mockResolvedValue([listedTemplate('welcome_offer')]);
    submitTemplate.mockResolvedValue({ name: 'welcome_offer_v2', status: 'PENDING', reason: '' });

    await expect(createTemplateOnce({ ...input, name: 'welcome_offer_v2' })).resolves.toMatchObject({ name: 'welcome_offer_v2' });
    expect(submitTemplate).toHaveBeenCalledTimes(1);
  });

  it('releases the claim when AiSensy refuses the create, so a second attempt can go ahead', async () => {
    submitTemplate.mockRejectedValueOnce(new Error('AiSensy Project API: HTTP 500'));

    await expect(createTemplateOnce(input)).rejects.toThrow('HTTP 500');
    expect(await AisensyCreateClaimModel.countDocuments()).toBe(0);

    await expect(createTemplateOnce(input)).resolves.toMatchObject({ status: 'PENDING' });
    expect(submitTemplate).toHaveBeenCalledTimes(2);
  });

  it('releases the claim when the list cannot be read', async () => {
    templates.mockRejectedValueOnce(new Error('AiSensy Project API: HTTP 502'));

    await expect(createTemplateOnce(input)).rejects.toThrow('HTTP 502');
    expect(submitTemplate).not.toHaveBeenCalled();
    expect(await AisensyCreateClaimModel.countDocuments()).toBe(0);
  });

  it('lets exactly one of two concurrent creates of the same name through', async () => {
    const answer = deferred<{ name: string; status: string; reason: string }>();
    submitTemplate.mockReturnValueOnce(answer.promise);

    const first = createTemplateOnce(input);
    // The second arrives while the first is still waiting on AiSensy, in another spelling.
    while (submitTemplate.mock.calls.length === 0) {
      // eslint-disable-next-line no-await-in-loop
      await new Promise((done) => setTimeout(done, 5));
    }
    const second = await errorOf(createTemplateOnce({ ...input, name: ' Welcome_Offer ' }));
    answer.resolve({ name: 'welcome_offer', status: 'PENDING', reason: '' });

    await expect(first).resolves.toMatchObject({ name: 'welcome_offer' });
    expect(second.extensions).toMatchObject({ code: CREATE_IN_PROGRESS, existing: { kind: 'template', name: ' Welcome_Offer ' } });
    expect(second.message).toBe(
      'A WhatsApp template named " Welcome_Offer " is being created by another request right now. Wait a moment and refresh the list before trying again.'
    );
    expect(submitTemplate).toHaveBeenCalledTimes(1);
  });

  it('starts many creates of one name at once and makes exactly one', async () => {
    const outcomes = await Promise.allSettled(Array.from({ length: 6 }, () => createTemplateOnce(input)));

    // A request that lands after the winner finished gets the winner's answer back (same create);
    // one that lands while it is still running is refused. Either way AiSensy saw one create.
    expect(submitTemplate).toHaveBeenCalledTimes(1);
    for (const outcome of outcomes) {
      if (outcome.status === 'fulfilled') expect(outcome.value).toMatchObject({ name: 'welcome_offer' });
      else expect((outcome.reason as GraphQLError).extensions.code).toBe(CREATE_IN_PROGRESS);
    }
    expect(outcomes.some((outcome) => outcome.status === 'fulfilled')).toBe(true);
  });

  it('answers the same create sent again with the first result, without calling AiSensy twice', async () => {
    const first = await createTemplateOnce(input);
    // AiSensy now lists it; the replay must not trip over its own template.
    templates.mockResolvedValue([listedTemplate('welcome_offer', 'PENDING')]);

    await expect(createTemplateOnce({ ...input, name: 'WELCOME_OFFER ' })).resolves.toEqual(first);
    expect(submitTemplate).toHaveBeenCalledTimes(1);
  });

  it('refuses a different template under a name created moments ago', async () => {
    await createTemplateOnce(input);

    const error = await errorOf(createTemplateOnce({ ...input, body: 'Hello {{1}}', headerText: 'Hey', footerText: 'Team' }));

    expect(error.extensions).toMatchObject({ code: DUPLICATE_TEMPLATE, existing: { name: 'welcome_offer', status: 'PENDING' } });
    expect(submitTemplate).toHaveBeenCalledTimes(1);
  });

  it('takes over the claim of a request that died mid-way once its lease has run out', async () => {
    await AisensyCreateClaimModel.create({
      kind: 'template',
      key: 'welcome_offer',
      fingerprint: 'stale',
      token: 'dead-request',
      state: 'PENDING',
      expires_at: new Date(Date.now() - 1000),
    });

    await expect(createTemplateOnce(input)).resolves.toMatchObject({ name: 'welcome_offer' });
    const claim = await AisensyCreateClaimModel.findOne({ kind: 'template', key: 'welcome_offer' }).lean();
    expect(claim?.state).toBe('DONE');
    expect(claim?.token).not.toBe('dead-request');
  });

  it('refuses while a live claim is still held, whatever its body', async () => {
    await AisensyCreateClaimModel.create({
      kind: 'template',
      key: 'welcome_offer',
      fingerprint: 'other',
      token: 'live-request',
      state: 'PENDING',
      expires_at: new Date(Date.now() + CLAIM_LEASE_MS),
    });

    const error = await errorOf(createTemplateOnce(input));

    expect(error.extensions.code).toBe(CREATE_IN_PROGRESS);
    expect(submitTemplate).not.toHaveBeenCalled();
    // The other request's claim is left as it was.
    expect(await AisensyCreateClaimModel.findOne({ token: 'live-request' }).lean()).not.toBeNull();
  });
});

describe('createCampaignOnce', () => {
  it('binds a campaign whose name AiSensy does not have', async () => {
    await expect(createCampaignOnce('welcome_offer', 'welcome')).resolves.toEqual({
      name: 'welcome',
      status: 'LIVE',
      template_name: 'welcome_offer',
    });
    expect(bindCampaign).toHaveBeenCalledWith('welcome_offer', 'welcome');
  });

  it('refuses a campaign name AiSensy already has, naming it and its template', async () => {
    campaigns.mockResolvedValue([listedCampaign('Welcome', 'old_template')]);

    const error = await errorOf(createCampaignOnce('welcome_offer', ' welcome '));

    expect(error.extensions).toMatchObject({
      code: DUPLICATE_CAMPAIGN,
      existing: { kind: 'campaign', name: 'Welcome', status: 'LIVE', template_name: 'old_template' },
    });
    expect(error.message).toBe(
      'An AiSensy campaign named "Welcome" already exists at AiSensy (status LIVE, template "old_template"). Choose a different name.'
    );
    expect(bindCampaign).not.toHaveBeenCalled();
  });

  it('keeps templates and campaigns apart: a campaign may share its template’s name', async () => {
    await createTemplateOnce({ ...input, name: 'welcome' });

    await expect(createCampaignOnce('welcome', 'welcome')).resolves.toMatchObject({ status: 'LIVE' });
    expect(await AisensyCreateClaimModel.countDocuments({ key: 'welcome' })).toBe(2);
  });

  it('replays the same binding and refuses the name bound to another template', async () => {
    const first = await createCampaignOnce('welcome_offer', 'welcome');

    await expect(createCampaignOnce('WELCOME_OFFER', 'Welcome')).resolves.toEqual(first);
    const error = await errorOf(createCampaignOnce('another_template', 'welcome'));
    expect(error.extensions).toMatchObject({ code: DUPLICATE_CAMPAIGN, existing: { name: 'welcome', status: 'LIVE' } });
    expect(bindCampaign).toHaveBeenCalledTimes(1);
  });
});
