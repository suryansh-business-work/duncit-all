import { onboardingQuestionInputSchema as schema } from '../../onboardingQuestion.validator';

const valid = { kind: 'CLUB_ADMIN', question: '  Who can run a club?  ', answer: ' Anyone approved. ' };

const messages = (input: unknown) => {
  const result = schema.safeParse(input);
  return result.success ? [] : result.error.issues.map((issue) => issue.message);
};

describe('onboardingQuestionInputSchema', () => {
  it('trims the text and fills the defaults', () => {
    expect(schema.parse(valid)).toEqual({
      kind: 'CLUB_ADMIN',
      question: 'Who can run a club?',
      answer: 'Anyone approved.',
      tags: [],
      is_active: true,
      sort_order: 0,
    });
  });

  it('keeps explicit values, including a switched-off question', () => {
    expect(schema.parse({ ...valid, is_active: false, sort_order: 7, tags: ['club'] })).toMatchObject({
      is_active: false,
      sort_order: 7,
      tags: ['club'],
    });
  });

  it('drops blank tags and duplicates', () => {
    expect(schema.parse({ ...valid, tags: [' a ', 'a', '', 'b'] }).tags).toEqual(['a', 'b']);
  });

  it('accepts exactly the limits', () => {
    expect(
      messages({ ...valid, question: 'q'.repeat(500), answer: 'a'.repeat(5000), tags: Array.from({ length: 10 }, (_, i) => `${i}`.repeat(1)) })
    ).toEqual([]);
  });

  it.each([
    [{ question: '' }, 'Question is required'],
    [{ answer: '   ' }, 'Answer is required'],
    [{ question: 'q'.repeat(501) }, 'Question must be at most 500 characters'],
    [{ answer: 'a'.repeat(5001) }, 'Answer must be at most 5000 characters'],
    [{ tags: ['t'.repeat(41)] }, 'A tag must be at most 40 characters'],
    [{ tags: Array.from({ length: 11 }, (_, i) => `t${i}`) }, 'At most 10 tags'],
    [{ kind: 'PET' }, 'Pick who this question is for'],
    [{ sort_order: 1.5 }, 'Sort order must be a whole number'],
    [{ sort_order: -1 }, 'Sort order cannot be negative'],
  ])('refuses %o with "%s"', (change, message) => {
    expect(messages({ ...valid, ...change })).toContain(message);
  });
});
