import { describe, expect, it } from 'vitest';
import { followerMessageSchema, toFollowerMessageInput } from './follower-message.types';

const schema = followerMessageSchema({ short: 'short', long: 'long', https: 'https' });
const first = (value: unknown) => schema.safeParse(value).error?.issues[0]?.message;

describe('the follower message rules', () => {
  it('takes an update of 10 to 500 characters, with or without an https link', () => {
    expect(schema.parse({ update: '  Gate 2 this Sunday  ', link: '' })).toEqual({ update: 'Gate 2 this Sunday', link: '' });
    expect(schema.safeParse({ update: 'x'.repeat(500), link: 'https://duncit.com' }).success).toBe(true);
  });

  it('refuses a short or long update and a link that is not https', () => {
    expect(first({ update: 'short', link: '' })).toBe('short');
    expect(first({ update: 'x'.repeat(501), link: '' })).toBe('long');
    expect(first({ update: 'Gate 2 this Sunday', link: 'http://duncit.com' })).toBe('https');
  });

  it('leaves the link out when there is none, so the club page is used', () => {
    expect(toFollowerMessageInput({ update: 'Gate 2 this Sunday', link: '' })).toEqual({ update: 'Gate 2 this Sunday' });
    expect(toFollowerMessageInput({ update: 'Gate 2 this Sunday', link: 'https://x.com' })).toEqual({ update: 'Gate 2 this Sunday', link: 'https://x.com' });
  });
});
