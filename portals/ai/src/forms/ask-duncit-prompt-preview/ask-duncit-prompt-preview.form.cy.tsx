import { describe, expect, it } from 'vitest';
import { askDuncitPromptPreviewDefaults, buildAskDuncitPromptPreviewSchema } from './ask-duncit-prompt-preview.types';

const t = (key: string, options?: { vars?: Record<string, unknown> }) => (options?.vars ? `${key}:${JSON.stringify(options.vars)}` : key);
const schema = buildAskDuncitPromptPreviewSchema(t as never);

describe('whose prompt to show', () => {
  it('starts with a member and no question', () => {
    expect(schema.safeParse(askDuncitPromptPreviewDefaults).success).toBe(true);
  });

  it('is only ever a real role, for a question of a sensible length', () => {
    expect(schema.safeParse({ ...askDuncitPromptPreviewDefaults, role: 'ROOT' }).success).toBe(false);
    const long = schema.safeParse({ ...askDuncitPromptPreviewDefaults, question: 'x'.repeat(501) });
    expect(long.success ? [] : long.error.issues.map((i) => i.message)).toEqual(['ai.askDuncit.validation.max:{"max":500}']);
  });
});
