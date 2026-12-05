import { describe, expect, it, vi } from 'vitest';
import { fireEvent, screen, waitFor } from '@testing-library/react';
import { renderWithProviders } from '../../../__tests__/testkit';
import AutomationFlowForm from './automation-flow.form';
import { buildAutomationFlowSchema } from './automation-flow.types';

/** Reads the key back, so a message names the rule it came from. */
const t = (key: string) => key;
const schema = buildAutomationFlowSchema(t);

const errorsOf = (input: unknown) => {
  const result = schema.safeParse(input);
  return result.success ? {} : Object.fromEntries(result.error.issues.map((issue) => [issue.path.join('.'), issue.message]));
};

describe('buildAutomationFlowSchema', () => {
  it('accepts a name with an optional line, trimmed', () => {
    expect(schema.parse({ name: '  Welcome  ' })).toEqual({ name: 'Welcome', description: '' });
    expect(errorsOf({ name: 'x'.repeat(80), description: 'y'.repeat(300) })).toEqual({});
  });

  it('refuses a blank or long name and a long line', () => {
    expect(errorsOf({ name: '   ', description: '' })).toEqual({ name: 'ai.automation.form.nameRequired' });
    expect(errorsOf({ name: 'x'.repeat(81), description: '' })).toEqual({ name: 'ai.automation.form.nameMax' });
    expect(errorsOf({ name: 'ok', description: 'y'.repeat(301) })).toEqual({ description: 'ai.automation.form.descriptionMax' });
  });
});

describe('AutomationFlowForm', () => {
  it('creates only once the name is filled in', async () => {
    const onSubmit = vi.fn();
    renderWithProviders(<AutomationFlowForm open onClose={vi.fn()} onSubmit={onSubmit} />);
    const submit = screen.getByTestId('automation-flow-submit');
    expect(submit).toBeDisabled();
    fireEvent.change(screen.getByTestId('automation-flow-name'), { target: { value: 'Welcome' } });
    await waitFor(() => expect(submit).toBeEnabled());
    fireEvent.click(submit);
    await waitFor(() => expect(onSubmit).toHaveBeenCalledWith({ name: 'Welcome', description: '' }));
  });
});
