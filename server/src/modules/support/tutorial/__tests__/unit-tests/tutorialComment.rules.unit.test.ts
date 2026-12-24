/**
 * What a comment may say and how a page of them is ordered: trimmed, 1..1000
 * characters, plain text; a moderator's reason; the name a reply to a reply starts with.
 */
import type { GraphQLError } from 'graphql';
import { TUTORIAL_COMMENT_MAX, TUTORIAL_COMMENT_REASON_MAX } from '../../tutorial.validator';
import { commentText, forbidden, removalReason, sortFor, withMention } from '../../tutorialComment.rules';

const refusal = (run: () => unknown): GraphQLError => {
  try {
    run();
  } catch (error) {
    return error as GraphQLError;
  }
  throw new Error('expected a refusal');
};

describe('commentText', () => {
  it('keeps what was written, trimmed', () => {
    expect(commentText('  Clear, thanks  ')).toBe('Clear, thanks');
    expect(commentText('Line one\nLine two')).toBe('Line one\nLine two');
  });

  it('takes exactly the longest comment and refuses one character more, naming the limit', () => {
    expect(commentText('a'.repeat(TUTORIAL_COMMENT_MAX))).toHaveLength(TUTORIAL_COMMENT_MAX);
    const error = refusal(() => commentText('a'.repeat(TUTORIAL_COMMENT_MAX + 1)));
    expect(error.message).toBe(`Keep comments under ${TUTORIAL_COMMENT_MAX} characters`);
    expect(error.extensions).toMatchObject({ code: 'BAD_USER_INPUT', errors: [error.message] });
  });

  it('counts the longest comment after trimming, so padding never turns a fitting comment away', () => {
    expect(commentText(`  ${'a'.repeat(TUTORIAL_COMMENT_MAX)}  `)).toHaveLength(TUTORIAL_COMMENT_MAX);
  });

  it.each([['an empty string', ''], ['spaces and a tab', '  \t '], ['null', null], ['undefined', undefined]])(
    'asks for a comment first when given %s',
    (_name, raw) => {
      const error = refusal(() => commentText(raw));
      expect(error.message).toBe('Write a comment first');
      expect(error.extensions).toMatchObject({ code: 'BAD_USER_INPUT', errors: ['Write a comment first'] });
    }
  );

  it.each(['<b>bold</b>', 'hello <script>alert(1)</script>', '<!-- hidden -->', 'a</div>b', '<img src=x onerror=alert(1)>'])(
    'refuses HTML in %s',
    (text) => {
      const error = refusal(() => commentText(text));
      expect(error.message).toBe('Comments are plain text: remove the HTML tags');
      expect(error.extensions).toMatchObject({ code: 'BAD_USER_INPUT' });
    }
  );

  it.each(['3 < 5 and 7 > 2', 'a <3 b', 'use <- and -> arrows', '<', '>', 'email me <asha@example.com'])(
    'lets plain text with angle brackets through: %s',
    (text) => {
      expect(commentText(text)).toBe(text);
    }
  );
});

describe('removalReason', () => {
  it('is empty when none is given, and trimmed when there is one', () => {
    expect(removalReason(undefined)).toBe('');
    expect(removalReason(null)).toBe('');
    expect(removalReason('   ')).toBe('');
    expect(removalReason('  Off topic  ')).toBe('Off topic');
  });

  it('takes the longest reason and refuses one character more', () => {
    expect(removalReason('r'.repeat(TUTORIAL_COMMENT_REASON_MAX))).toHaveLength(TUTORIAL_COMMENT_REASON_MAX);
    const error = refusal(() => removalReason('r'.repeat(TUTORIAL_COMMENT_REASON_MAX + 1)));
    expect(error.message).toBe(`Keep the reason under ${TUTORIAL_COMMENT_REASON_MAX} characters`);
    expect(error.extensions).toMatchObject({ code: 'BAD_USER_INPUT' });
  });
});

describe('withMention', () => {
  it('starts the reply with the name it answers', () => {
    expect(withMention('Thanks all', 'Meena Rao')).toBe('@Meena Rao Thanks all');
  });

  it('leaves a reply that already starts with the name alone', () => {
    expect(withMention('@Meena Rao thanks', 'Meena Rao')).toBe('@Meena Rao thanks');
  });

  it('adds nothing for a person with no name', () => {
    expect(withMention('Thanks all', '')).toBe('Thanks all');
    expect(withMention('Thanks all', '   ')).toBe('Thanks all');
  });
});

describe('sortFor', () => {
  it('puts the most liked first, then the newest', () => {
    expect(sortFor('TOP')).toEqual({ like_count: -1, created_at: -1, _id: -1 });
  });

  it('is newest first when the order is left out, as it was before replies', () => {
    expect(sortFor('NEWEST')).toEqual({ created_at: -1, _id: -1 });
    expect(sortFor(undefined)).toEqual(sortFor('NEWEST'));
    expect(sortFor(null)).toEqual(sortFor('NEWEST'));
  });

  it('is earliest first for OLDEST', () => {
    expect(sortFor('OLDEST')).toEqual({ created_at: 1, _id: 1 });
  });
});

describe('forbidden', () => {
  it('is a FORBIDDEN refusal carrying the message', () => {
    const error = forbidden('Only the author can edit a comment');
    expect(error.message).toBe('Only the author can edit a comment');
    expect(error.extensions.code).toBe('FORBIDDEN');
  });
});
