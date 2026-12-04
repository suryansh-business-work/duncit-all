/**
 * Host Options → Your Categories → "Host a new category" on the Partner
 * console: the same application mWeb runs at /host/apply (@duncit/earn's
 * HostApplyFlow, whose behaviour that package covers), wired to this console —
 * the copy comes from the portal's catalogue, Back and Okay return to Your
 * Categories, a refusal lands in the console's toast and each step scrolls the
 * shell's <main> back to the top.
 */
import type { ReactNode } from 'react';
import type { MockedResponse } from '@apollo/client/testing';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, screen, waitFor } from '@testing-library/react';
import { ACTIVE_SURVEY_FOR, CATEGORIES, MY_HOST_TAKEN_CATEGORY_IDS, SUBMIT_HOST_REQUEST } from '@duncit/earn';
import { renderWithProviders } from '../../__tests__/render';
import HostApplyPage from './HostApplyPage';

afterEach(cleanup);

/** A leaf super category: nothing under it, so it is submitted on its own. */
const SCOPE = { super_category_id: 'arts', category_id: '', sub_category_id: '' };

const categoryMocks: MockedResponse[] = [
  { request: { query: MY_HOST_TAKEN_CATEGORY_IDS }, result: { data: { myHostTakenCategoryIds: [] } } },
  ...[1, 2].map(() => ({
    request: { query: CATEGORIES, variables: { level: 'SUPER', parent_id: null } },
    result: { data: { categories: [{ id: 'arts', name: 'Arts', level: 'SUPER', parent_id: null, is_active: true, sort_order: 1 }] } },
  })),
  ...[1, 2].map(() => ({
    request: { query: CATEGORIES, variables: { level: 'CATEGORY', parent_id: 'arts' } },
    result: { data: { categories: [] } },
  })),
];

const noSurvey: MockedResponse = {
  request: { query: ACTIVE_SURVEY_FOR, variables: { kind: 'HOST', ...SCOPE } },
  result: { data: { activeSurveyFor: null } },
};

const submitted: MockedResponse = {
  request: {
    query: SUBMIT_HOST_REQUEST,
    variables: { input: { super_category_id: 'arts', category_id: null, sub_category_id: null, survey_id: null, answers: [] } },
  },
  result: { data: { submitHostRequest: { id: 'hr-1', request_no: 'DUN-HR-1', status: 'REQUESTED', __typename: 'HostRequest' } } },
};

const renderPage = (mocks: MockedResponse[], wrap: (page: ReactNode) => ReactNode = (page) => page) =>
  renderWithProviders(<>{wrap(<HostApplyPage />)}</>, {
    mocks: [...categoryMocks, ...mocks],
    route: '/host/apply',
    path: '/host/apply',
  });

const pickArtsAndContinue = async () => {
  const input = await screen.findByRole('combobox', { name: 'Super Category *' });
  fireEvent.mouseDown(input);
  fireEvent.click(input);
  fireEvent.click(await screen.findByRole('option', { name: 'Arts' }));
  await waitFor(() => expect(screen.queryByRole('combobox', { name: 'Category *' })).toBeNull());
  fireEvent.click(screen.getByRole('button', { name: 'Continue' }));
};

describe('Host apply on the Partner console', () => {
  it('reads its heading from the portal catalogue and Back returns to Your Categories', async () => {
    renderPage([]);
    expect(await screen.findByRole('heading', { level: 1, name: 'Host a new category' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Back' }));
    expect(screen.getByTestId('location').textContent).toBe('/host/categories');
  });

  it('submits the request, shows the confirmation and Okay returns to Your Categories', async () => {
    renderPage([noSurvey, submitted]);
    await pickArtsAndContinue();

    expect((await screen.findByTestId('host-request-success-title')).textContent).toBe('Your Request Has Been Submitted');
    fireEvent.click(screen.getByRole('button', { name: 'Okay' }));
    expect(screen.getByTestId('location').textContent).toBe('/host/categories');
  });

  it('opens the next step at the top of the shell’s scroller', async () => {
    const scrolledTo = vi.fn();
    renderPage([noSurvey, submitted], (page) => (
      <main
        ref={(node) => {
          if (node) Object.defineProperty(node, 'scrollTop', { configurable: true, get: () => 0, set: scrolledTo });
        }}
      >
        {page}
      </main>
    ));
    await pickArtsAndContinue();

    await screen.findByTestId('host-request-success');
    expect(scrolledTo).toHaveBeenCalledWith(0);
  });

  it('puts a refusal in the console’s toast and stays on the picker', async () => {
    const toasts: { message: string; severity: string }[] = [];
    const listen = (event: Event) => toasts.push((event as CustomEvent<{ message: string; severity: string }>).detail);
    globalThis.addEventListener('duncit:notify', listen);
    try {
      renderPage([{ ...noSurvey, result: undefined, error: new Error('Surveys are down') }]);
      await pickArtsAndContinue();
      await waitFor(() => expect(toasts).toEqual([expect.objectContaining({ message: 'Surveys are down', severity: 'error' })]));
      expect(screen.getByTestId('category-step')).toBeTruthy();
    } finally {
      globalThis.removeEventListener('duncit:notify', listen);
    }
  });
});
