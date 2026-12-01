import { describe, expect, it } from 'vitest';
import type { Lesson } from '../../../lib/types';
import { buildLessonSchema, lessonInput, lessonValues, LESSON_LIMITS } from './lesson.types';

const t = (key: string, options?: { vars?: Record<string, unknown> }) => (options?.vars ? `${key}:${JSON.stringify(options.vars)}` : key);
const schema = buildLessonSchema(t as never);
const messageFor = (text: string) => {
  const result = schema.safeParse({ text, workflow_id: '', active: true });
  return result.success ? null : result.error.issues[0].message;
};
const lesson = { id: 'l1', workflow_id: 'w1', workflow_name: 'Plan', node_id: 'decide', text: 'Prefer reels', active: false } as Lesson;

describe('a lesson', () => {
  it('says something, and not too much', () => {
    expect(messageFor(' ab ')).toBe('workflows.decisions.lessonShort');
    expect(messageFor('x'.repeat(LESSON_LIMITS.max + 1))).toBe('workflows.decisions.tooLong:{"max":1000}');
    expect(messageFor('Prefer reels')).toBeNull();
  });

  it('starts told to AI, for every workflow', () => {
    expect(lessonValues(null)).toEqual({ text: '', workflow_id: '', active: true });
    expect(lessonInput({ text: 'Prefer reels', workflow_id: '', active: true }, null)).toEqual({ text: 'Prefer reels', workflow_id: null, node_id: null, active: true });
  });

  it('stays with its step until it is moved to another workflow', () => {
    expect(lessonInput(lessonValues(lesson), lesson)).toEqual({ text: 'Prefer reels', workflow_id: 'w1', node_id: 'decide', active: false });
    expect(lessonInput({ ...lessonValues(lesson), workflow_id: 'w2' }, lesson).node_id).toBeNull();
    expect(lessonInput(lessonValues({ ...lesson, node_id: '' }), { ...lesson, node_id: '' }).node_id).toBeNull();
  });
});
