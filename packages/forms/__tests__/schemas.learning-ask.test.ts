import { describe, expect, it } from 'vitest';
import { LEARNING_ASK_MAX, LEARNING_ASK_MIN, makeLearningAskSchema } from '../src/schemas';

const t = (key: string, options?: { vars?: Record<string, string | number> }) => (options?.vars ? `${key}:${JSON.stringify(options.vars)}` : key);

describe('makeLearningAskSchema', () => {
  const schema = makeLearningAskSchema(t);
  const outcome = (question: string) => {
    const result = schema.safeParse({ question });
    return result.success ? result.data.question : result.error.issues.map((issue) => issue.message);
  };

  it('takes 3 to 1000 characters and trims them', () => {
    expect(outcome('  How do I call a lead?  ')).toBe('How do I call a lead?');
    expect(outcome('a'.repeat(LEARNING_ASK_MIN))).toBe('aaa');
    expect(outcome('a'.repeat(LEARNING_ASK_MAX))).toHaveLength(LEARNING_ASK_MAX);
  });

  it('takes a question in Hindi', () => {
    expect(outcome('लीड को कॉल कैसे करें?')).toBe('लीड को कॉल कैसे करें?');
  });

  it('asks for a question first when the box is empty or only spaces', () => {
    expect(outcome('')[0]).toBe('learning.ask.errRequired');
    expect(outcome('    ')[0]).toBe('learning.ask.errRequired');
  });

  it('names the minimum when the question is too short, counting without the spaces around it', () => {
    expect(outcome('hi')).toEqual([`learning.ask.errTooShort:{"min":${LEARNING_ASK_MIN}}`]);
    expect(outcome('  hi  ')).toEqual([`learning.ask.errTooShort:{"min":${LEARNING_ASK_MIN}}`]);
  });

  it('names the limit once a question passes it', () => {
    expect(outcome('a'.repeat(LEARNING_ASK_MAX + 1))).toEqual([`learning.ask.errTooLong:{"max":${LEARNING_ASK_MAX}}`]);
  });
});
