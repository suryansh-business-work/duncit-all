import { describe, expect, it } from 'vitest';
import { CombinedGraphQLErrors } from '@apollo/client/errors';
import { surveyErrorMessage } from './errorMessage';

const combined = (errors: { message: string; extensions?: Record<string, unknown> }[]) => new CombinedGraphQLErrors({ errors });

describe('surveyErrorMessage', () => {
  it('joins the Zod reasons a refused save carries, skipping anything that is not text', () => {
    const cause = combined([{ message: 'Validation failed', extensions: { code: 'BAD_USER_INPUT', errors: ['Title is required', 7, 'Pick an audience'] } }]);
    expect(surveyErrorMessage(cause, 'fallback')).toBe('Title is required Pick an audience');
  });

  it('shows a BAD_USER_INPUT refusal written for people, such as publishing without questions', () => {
    const cause = combined([{ message: 'Add at least one question before publishing', extensions: { code: 'BAD_USER_INPUT' } }]);
    expect(surveyErrorMessage(cause, 'fallback')).toBe('Add at least one question before publishing');
  });

  it('falls back for other server errors rather than showing their raw text', () => {
    const cause = combined([{ message: 'Access denied', extensions: { code: 'FORBIDDEN' } }]);
    expect(surveyErrorMessage(cause, 'fallback')).toBe('fallback');
  });

  it('falls back for a network failure', () => {
    expect(surveyErrorMessage(new Error('Failed to fetch'), 'fallback')).toBe('fallback');
  });
});
