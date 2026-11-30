/** What a promotion of a pod would say, and the pod's own page, with the banner maker and Claude stood in for. */
jest.mock('@modules/crm/marketing/podPromo/podPromo.ai', () => ({
  ...jest.requireActual('@modules/crm/marketing/podPromo/podPromo.ai'),
  aiCaption: jest.fn(async () => ({ caption: 'Dogs welcome', hashtags: ['pets'], ai: true })),
}));

import { Types } from 'mongoose';
import { podPromoService } from '../../podPromo.service';

const USER = { id: new Types.ObjectId().toHexString() };
const POD = new Types.ObjectId().toHexString();
const DAY_MS = 86_400_000;

const kit = (over: Record<string, unknown> = {}) => ({ logo_url: '', instagram_handle: '', photo_urls: [], tagline: '', bio: '', collab_opt_in: true, ...over });

const made = (over: Record<string, unknown> = {}) => ({
  data: { id: POD, title: 'Dog park Sunday', url: 'https://duncit.com/pods/dog-park', start: new Date(Date.now() + 10 * DAY_MS), venue: null, host: null, ...over },
  copy: {},
  slides: [{ kind: 'COVER', url: 'https://ik.imagekit.io/duncit/cover.png' }],
  style: 'PLAYFUL_PASTEL',
  size: 'PORTRAIT',
});

const preview = (answer: unknown) => {
  jest.spyOn(podPromoService, 'generate').mockResolvedValue({ made: answer, run_id: 'r1' } as never);
  return podPromoService.preview({ pod_id: POD }, USER);
};

afterEach(() => jest.restoreAllMocks());

describe('previewing a pod’s promotion', () => {
  it('names the pod’s page beside its banner and its words', async () => {
    const answer = made({ venue: { kit: kit({ instagram_handle: 'the.park' }) }, host: { kit: kit({ instagram_handle: 'shy.host', collab_opt_in: false }) } });
    expect(await preview(answer)).toMatchObject({
      pod_id: POD,
      pod_title: 'Dog park Sunday',
      pod_url: 'https://duncit.com/pods/dog-park',
      banner_url: 'https://ik.imagekit.io/duncit/cover.png',
      caption: 'Dogs welcome',
      hashtags: ['pets'],
      collaborators: ['the.park'],
      // Nobody has published the pod, so the planner would leave it alone.
      ineligible_reason: 'The pod is outside the settings filters, or not published and public.',
    });
  });

  it('says when it is too close to promote', async () => {
    const found = await preview({ ...made({ start: new Date(Date.now() + DAY_MS / 24) }), slides: [] });
    expect(found).toMatchObject({ scheduled_at: null, banner_url: '', ineligible_reason: 'The pod starts within a day; the planner does not promote it.' });
  });
});
