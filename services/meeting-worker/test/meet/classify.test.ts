import { describe, expect, it } from 'vitest';
import { classifyPage, participantsFrom } from '../../src/meet/classify.ts';
import { LOADING, PRE_JOIN, WAITING, inCall, screen, snap } from '../helpers/meet.ts';

describe('classifyPage', () => {
  it('is in the meeting when the Leave call control is there, whatever the chat says', () => {
    expect(classifyPage(inCall(4))).toEqual({ kind: 'IN_MEETING', participants: 3 });
    expect(classifyPage({ ...inCall(2), text: 'someone typed: unusual traffic, the call ended, you can’t join this call' })).toEqual({
      kind: 'IN_MEETING',
      participants: 1,
    });
  });

  it('reads the join screen and the waiting room', () => {
    expect(classifyPage(PRE_JOIN)).toEqual({ kind: 'PRE_JOIN' });
    expect(classifyPage(snap({ joinButton: true }))).toEqual({ kind: 'PRE_JOIN' });
    expect(classifyPage(snap({ nameInput: true }))).toEqual({ kind: 'PRE_JOIN' });
    expect(classifyPage(WAITING)).toEqual({ kind: 'WAITING' });
    expect(classifyPage(screen('You’ll join the call when someone lets you in'))).toEqual({ kind: 'WAITING' });
    expect(classifyPage(screen("You'll join the call when someone lets you in"))).toEqual({ kind: 'WAITING' });
    expect(classifyPage(screen('Waiting for the host to let you in'))).toEqual({ kind: 'WAITING' });
  });

  it('is loading when nothing is recognised yet', () => {
    expect(classifyPage(LOADING)).toEqual({ kind: 'LOADING' });
    expect(classifyPage(screen('Google Meet'))).toEqual({ kind: 'LOADING' });
  });

  it.each([
    ['VERIFICATION_REQUIRED', 'Our systems have detected unusual traffic from your computer network'],
    ['VERIFICATION_REQUIRED', 'Please verify you’re a human'],
    ['VERIFICATION_REQUIRED', "Verify that you're human to continue"],
    ['VERIFICATION_REQUIRED', "I'm not a robot"],
    ['VERIFICATION_REQUIRED', 'Complete the CAPTCHA'],
    ['INVALID_LINK', 'Check your meeting code. Make sure you entered the correct meeting code in the URL'],
    ['INVALID_LINK', 'Invalid video call name.'],
    ['INVALID_LINK', 'This meeting code is not valid'],
    ['VERIFICATION_REQUIRED', 'Verify it’s you. To help keep your account safe'],
    ['NOT_ALLOWED', 'You can’t join this video call. Return to home screen'],
    ['NOT_ALLOWED', "You can't join this video call"],
    ['LOGIN_EXPIRED', 'Sign in to join this meeting'],
    ['LOGIN_EXPIRED', 'You can’t join this video call. Sign in with a Google Account'],
    ['DENIED', 'Someone in the call denied your request to join'],
    ['DENIED', 'You can’t join this call. Return to home screen'],
    ['DENIED', 'Your request to join was declined'],
  ])('fails with %s on “%s”', (code, text) => {
    expect(classifyPage(screen(text))).toEqual({ kind: 'FAILED', code });
  });

  it('tells an expired sign-in from a meeting that refuses the signed-in account', () => {
    const refused = 'You can’t join this video call';
    // Signed in: Meet shows the account and no name field.
    expect(classifyPage(screen(refused))).toEqual({ kind: 'FAILED', code: 'NOT_ALLOWED' });
    // Signed out: the guest's name field is there.
    expect(classifyPage(snap({ text: refused, nameInput: true }))).toEqual({ kind: 'FAILED', code: 'LOGIN_EXPIRED' });
    // Bounced to Google's sign-in page, whatever it says.
    expect(classifyPage(snap({ text: 'Email or phone', url: 'https://accounts.google.com/v3/signin/identifier' }))).toEqual({ kind: 'FAILED', code: 'LOGIN_EXPIRED' });
    // An address that cannot be read is not a sign-in page.
    expect(classifyPage(snap({ url: '' }))).toEqual({ kind: 'LOADING' });
  });

  it('counts the people tiles when the people button says nothing', () => {
    expect(classifyPage({ ...inCall(null), tiles: 3 })).toEqual({ kind: 'IN_MEETING', participants: 2 });
    expect(classifyPage({ ...inCall(null), tiles: 1 })).toEqual({ kind: 'IN_MEETING', participants: 0 });
    expect(classifyPage(inCall(null))).toEqual({ kind: 'IN_MEETING', participants: null });
    // The button, when it can be read, wins over the tiles on screen.
    expect(classifyPage({ ...inCall(5), tiles: 2 })).toEqual({ kind: 'IN_MEETING', participants: 4 });
  });

  it('fails before anything else when a verification page shows a join button too', () => {
    expect(classifyPage({ ...PRE_JOIN, text: 'unusual traffic' })).toEqual({ kind: 'FAILED', code: 'VERIFICATION_REQUIRED' });
  });

  it.each([
    'You’ve been removed from the meeting',
    "You've been removed from the meeting",
    'The call ended because everyone left',
    'This call has ended',
    'The meeting has ended',
    'You left the meeting',
    'Return to home screen',
  ])('has ended on “%s”', (text) => {
    expect(classifyPage(screen(text))).toEqual({ kind: 'ENDED' });
  });
});

describe('participantsFrom', () => {
  it('counts the others, never the notetaker itself', () => {
    expect(participantsFrom('Show everyone 5')).toBe(4);
    expect(participantsFrom('People 1')).toBe(0);
    expect(participantsFrom('0')).toBe(0);
  });

  it('is unknown without a number', () => {
    expect(participantsFrom('Show everyone')).toBeNull();
    expect(participantsFrom(null)).toBeNull();
  });
});
