/** What a campaign of posts is saved from: its own fields, and each post's own time. */
import { parseCampaign, type SocialCampaignInput } from '../../social.input';

const input = (over: Partial<SocialCampaignInput> = {}): SocialCampaignInput => ({ channel: 'INSTAGRAM', name: 'Diwali dogs', ...over });

const refusal = (over: Partial<SocialCampaignInput>) => {
  try {
    parseCampaign(input(over));
  } catch (error) {
    return error as { message: string; extensions: { code: string; field: string } };
  }
  throw new Error('it was not refused');
};

describe('parseCampaign', () => {
  it('fills in what was left out, and trims what was typed', () => {
    expect(parseCampaign(input({ name: '  Diwali dogs  ' }))).toEqual({
      fields: { channel: 'INSTAGRAM', name: 'Diwali dogs', description: '', goal: '', account_ids: [], needs_approval: false },
      posts: [],
    });
    const full = parseCampaign(input({ description: ' Two reels ', goal: ' 50 bookings ', account_ids: ['a', 'b', 'a'], needs_approval: true, posts: null }));
    expect(full.fields).toMatchObject({ description: 'Two reels', goal: '50 bookings', account_ids: ['a', 'b'], needs_approval: true });
  });

  it('reads each post with the time of its own it may have', () => {
    const posts = [{ text: 'One' }, { id: 'p2', text: 'Two', scheduled_at: '2026-12-01T10:00:00.000Z' }, { id: '', text: 'Three', scheduled_at: null }];
    expect(parseCampaign(input({ posts })).posts).toEqual([
      { id: null, at: null, content: posts[0] },
      { id: 'p2', at: new Date('2026-12-01T10:00:00.000Z'), content: posts[1] },
      { id: null, at: null, content: posts[2] },
    ]);
  });

  it.each([
    [{ name: 'Hi' }, 'name'],
    [{ name: 'x'.repeat(121) }, 'name'],
    [{ description: 'x'.repeat(601) }, 'description'],
    [{ goal: 'x'.repeat(201) }, 'goal'],
    [{ channel: 'EMAIL' as never }, 'channel'],
    [{ account_ids: Array.from({ length: 21 }, (_one, index) => `a${index}`) }, 'account_ids'],
    [{ posts: Array.from({ length: 31 }, () => ({ text: 'x' })) }, 'posts'],
    [{ posts: [{ text: 'x' }, { text: 'y', scheduled_at: 'soon' }] }, 'posts'],
  ])('refuses %j and says which field', (over, field) => {
    const error = refusal(over as Partial<SocialCampaignInput>);
    expect(error.extensions).toEqual({ code: 'BAD_USER_INPUT', field });
    expect(error.message.length).toBeGreaterThan(5);
  });
});
