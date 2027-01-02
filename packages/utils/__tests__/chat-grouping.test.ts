import { describe, expect, it } from 'vitest';

import { chatBubbleCorners, chatGroupEdges, chatRoomInitials, isNewerChatLine } from '../src';

const never = () => false;
const LINES = [{ user_id: 'a' }, { user_id: 'a' }, { user_id: 'b' }, { user_id: 'b', offer: {} }, { user_id: 'b' }];

describe('chatGroupEdges', () => {
  it('opens a run on a sender’s first line and closes it on their last', () => {
    expect(chatGroupEdges(LINES, 0, never)).toEqual({ first: true, last: false });
    expect(chatGroupEdges(LINES, 1, never)).toEqual({ first: false, last: true });
  });

  it('breaks a run at a new day', () => {
    const startsDay = (index: number) => index === 1;
    expect(chatGroupEdges(LINES, 0, startsDay)).toEqual({ first: true, last: true });
    expect(chatGroupEdges(LINES, 1, startsDay)).toEqual({ first: true, last: true });
  });

  it('never joins an offer card to the bubbles around it', () => {
    expect(chatGroupEdges(LINES, 2, never)).toEqual({ first: true, last: true });
    expect(chatGroupEdges(LINES, 4, never)).toEqual({ first: true, last: true });
  });

  it('treats the same id written as a number or a string as one sender', () => {
    expect(chatGroupEdges([{ user_id: 7 }, { user_id: '7' }], 1, never).first).toBe(false);
  });
});

describe('chatBubbleCorners', () => {
  it('tightens the sender’s side only, mirrored between mine and theirs', () => {
    expect(chatBubbleCorners(false, { first: true, last: false })).toEqual({
      topLeft: 20,
      bottomLeft: 7,
      topRight: 20,
      bottomRight: 20,
    });
    expect(chatBubbleCorners(true, { first: false, last: true })).toEqual({
      topLeft: 20,
      bottomLeft: 20,
      topRight: 7,
      bottomRight: 5,
    });
  });
});

describe('isNewerChatLine', () => {
  it('is true only for a line sent after the one the room opened with', () => {
    const since = '2027-01-01T10:00:00.000Z';
    expect(isNewerChatLine('2027-01-01T10:00:01.000Z', since)).toBe(true);
    expect(isNewerChatLine(since, since)).toBe(false);
    expect(isNewerChatLine('2026-12-31T10:00:00.000Z', since)).toBe(false);
    expect(isNewerChatLine('2027-01-01T10:00:01.000Z', null)).toBe(false);
  });
});

describe('chatRoomInitials', () => {
  it('takes the first letters of the first two words', () => {
    expect(chatRoomInitials('  cricket champs indirapuram ')).toBe('CC');
    expect(chatRoomInitials('Pottery')).toBe('P');
    expect(chatRoomInitials('')).toBe('');
  });
});
