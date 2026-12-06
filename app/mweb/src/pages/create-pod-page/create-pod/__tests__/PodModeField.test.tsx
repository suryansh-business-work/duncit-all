/**
 * Physical or virtual: two cards side by side, or one under the other on a
 * screen narrower than the shared compact width (the native twin stacks at the
 * same width), so neither card's name is cut off on a small phone.
 */
import { ThemeProvider, createTheme } from '@mui/material/styles';
import { fireEvent, render } from '@testing-library/react';
import { useForm } from 'react-hook-form';
import { describe, expect, it } from 'vitest';
import { layout } from '@duncit/auth-tokens';

import PodModeField from '../steps/PodModeField';
import { blankCreatePodForm, type CreatePodForm, type CreatePodFormValues } from '../create-pod.types';

let form: CreatePodForm;

function Harness() {
  form = useForm<CreatePodFormValues, any, CreatePodFormValues>({
    defaultValues: { ...blankCreatePodForm, pod_mode: 'PHYSICAL', club_id: 'club-1' },
  });
  return <PodModeField form={form} />;
}

const renderField = () =>
  render(
    <ThemeProvider theme={createTheme()}>
      <Harness />
    </ThemeProvider>,
  );

/** Every CSS rule emotion injected, flattened to text. */
const injectedCss = () =>
  Array.from(document.querySelectorAll('style'))
    .map((style) => style.textContent ?? '')
    .join('\n');

/** The rules inside the compact-width media query that target one element. */
function compactRulesFor(element: Element): string {
  const query = `@media (max-width: ${layout.compactWidth - 0.02}px)`;
  const classes = Array.from(element.classList);
  return injectedCss()
    .split(query)
    .slice(1)
    .map((block) => block.slice(0, block.indexOf('}}') + 1))
    .filter((block) => classes.some((name) => block.includes(`.${name}`)))
    .join('\n');
}

describe('PodModeField (mWeb)', () => {
  it('stacks the two cards on a screen narrower than the compact width', () => {
    const { getByTestId } = renderField();
    expect(compactRulesFor(getByTestId('create-pod-mode'))).toMatch(/flex-direction:\s*column/);
  });

  it('turns each stacked card into a full-width row that keeps clear of the check', () => {
    const { getByTestId } = renderField();
    const rules = compactRulesFor(getByTestId('create-pod-mode-PHYSICAL'));
    expect(rules).toMatch(/flex-direction:\s*row/);
    expect(rules).toMatch(/flex:\s*none/);
    expect(rules).toMatch(/padding-right/);
  });

  it('picks the other mode and clears the club, which may not exist in the new mode', () => {
    const { getByTestId } = renderField();
    fireEvent.click(getByTestId('create-pod-mode-VIRTUAL'));
    expect(form.getValues('pod_mode')).toBe('VIRTUAL');
    expect(form.getValues('club_id')).toBe('');
    expect(getByTestId('create-pod-mode-VIRTUAL')).toHaveAttribute('aria-checked', 'true');
  });

  it('ignores a press on the mode that is already picked', () => {
    const { getByTestId } = renderField();
    fireEvent.click(getByTestId('create-pod-mode-PHYSICAL'));
    expect(form.getValues('club_id')).toBe('club-1');
  });
});
