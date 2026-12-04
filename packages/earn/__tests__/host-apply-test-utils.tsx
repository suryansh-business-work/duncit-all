/**
 * Shared harness for the host-apply suites: an Apollo MockedProvider with the
 * mocks a test hands in, a theme, the real `mweb.*` copy as the translator (so
 * a test asserts the words a host reads, not raw keys), and the category /
 * survey fixtures the flow walks through.
 */
import type { ReactElement } from 'react';
import type { MockedResponse } from '@apollo/client/testing';
import { MockedProvider } from '@apollo/client/testing/react';
import { ThemeProvider, createTheme } from '@mui/material/styles';
import { MWEB_BUNDLE, flattenCatalogue } from '@duncit/app-settings';
import { act, fireEvent, render, screen } from '@testing-library/react';

import { CATEGORIES, type ActiveSurvey, type CategoryOption, type SurveyQuestion } from '../src/host-apply/queries';

const MWEB_COPY: Record<string, string> = flattenCatalogue(MWEB_BUNDLE);

/** mWeb's bundled copy, falling back to the key — what both surfaces render offline. */
export const t = (key: string) => MWEB_COPY[key] ?? key;

const theme = createTheme();

export const renderWithApollo = (ui: ReactElement, mocks: readonly MockedResponse[] = []) =>
  render(
    <MockedProvider mockLinkDefaultOptions={{ delay: 0 }} mocks={mocks}>
      <ThemeProvider theme={theme}>{ui}</ThemeProvider>
    </MockedProvider>,
  );

export const settle = async () => {
  await act(async () => {
    await new Promise((resolve) => {
      setTimeout(resolve, 0);
    });
  });
};

export const SUPERS: CategoryOption[] = [
  { id: 's1', name: 'Food', level: 'SUPER', parent_id: null, is_active: true, sort_order: 1 },
  { id: 's2', name: 'Apparel', level: 'SUPER', parent_id: null, is_active: true, sort_order: 2 },
];
export const CATS_S1: CategoryOption[] = [
  { id: 'c1', name: 'Snacks', level: 'CATEGORY', parent_id: 's1', is_active: true, sort_order: 1 },
];
export const SUBS_C1: CategoryOption[] = [
  { id: 'sub1', name: 'Chips', level: 'SUB', parent_id: 'c1', is_active: true, sort_order: 1 },
];

/** One CATEGORIES answer per expected fetch (cache-and-network fetches twice). */
export const catMock = (level: string, parentId: string | null, categories: CategoryOption[], times = 2) =>
  Array.from({ length: times }, () => ({
    request: { query: CATEGORIES, variables: { level, parent_id: parentId } },
    result: { data: { categories } },
  }));

export const fullCategoryMocks = [
  ...catMock('SUPER', null, SUPERS),
  ...catMock('CATEGORY', 's1', CATS_S1),
  ...catMock('SUB', 'c1', SUBS_C1),
];

export const q = (
  over: Partial<SurveyQuestion> & Pick<SurveyQuestion, 'qid' | 'type' | 'label'>,
): SurveyQuestion => ({
  help: null,
  required: false,
  multi: false,
  options: [],
  ...over,
});

export const makeSurvey = (questions: SurveyQuestion[], title = 'My Survey'): ActiveSurvey => ({
  id: 'survey-1',
  kind: 'HOST',
  title,
  questions,
});

/** Opens a combobox by its accessible name and picks the option with that text. */
export const openAndPick = async (comboName: string, optionText: string) => {
  // A level gains its " *" only once its options load, so wait for that label.
  const input = await screen.findByRole('combobox', { name: comboName });
  fireEvent.mouseDown(input);
  fireEvent.click(input);
  const option = await screen.findByRole('option', { name: optionText });
  fireEvent.click(option);
};
