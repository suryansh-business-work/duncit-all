/**
 * mWeb's /host/apply: @duncit/earn's HostApplyFlow (covered in that package)
 * wired to mWeb — Back and the success screen's Okay return to Host Studio, a
 * failure lands in mWeb's toast, each step opens at the top of the page, and
 * the copy is mWeb's own.
 */
import { describe, expect, it, vi, beforeEach } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { MockedProvider } from '@apollo/client/testing/react';
import type { MockedResponse } from '@apollo/client/testing';
import { ACTIVE_SURVEY_FOR, CATEGORIES, MY_HOST_TAKEN_CATEGORY_IDS, SUBMIT_HOST_REQUEST } from '@duncit/earn';
import HostApplyPage from '../index';

const h = vi.hoisted(() => ({ navigate: vi.fn(), notifyError: vi.fn(), scrollPageTo: vi.fn() }));

vi.mock('react-router', async (importOriginal) => {
  const actual = await importOriginal<typeof import('react-router')>();
  return { ...actual, useNavigate: () => h.navigate };
});
vi.mock('../../../components/AuthLogo', () => ({ default: () => <div data-testid="auth-logo" /> }));
vi.mock('../../../components/notify', () => ({ notifyError: h.notifyError }));
vi.mock('../../../app/pageScroll', () => ({ scrollPageTo: h.scrollPageTo }));

/** A leaf super category: nothing under it, so it is submitted on its own. */
const SCOPE = { super_category_id: 'arts', category_id: '', sub_category_id: '' };

const baseMocks: MockedResponse[] = [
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

const renderPage = (mocks: MockedResponse[]) =>
  render(
    <MockedProvider mockLinkDefaultOptions={{ delay: 0 }} mocks={[...baseMocks, ...mocks]}>
      <MemoryRouter initialEntries={['/host/apply']}>
        <HostApplyPage />
      </MemoryRouter>
    </MockedProvider>,
  );

const pickArtsAndContinue = async () => {
  const input = screen.getByRole('combobox', { name: 'Super Category *' });
  fireEvent.mouseDown(input);
  fireEvent.click(input);
  fireEvent.click(await screen.findByRole('option', { name: 'Arts' }));
  await waitFor(() => expect(screen.queryByRole('combobox', { name: 'Category *' })).toBeNull());
  fireEvent.click(screen.getByRole('button', { name: 'Continue' }));
};

describe('HostApplyPage', () => {
  beforeEach(() => {
    h.navigate.mockReset();
    h.notifyError.mockReset();
    h.scrollPageTo.mockReset();
  });

  it('heads the page in mWeb’s words, draws the brand logo and goes back to Host Studio', () => {
    renderPage([]);
    expect(screen.getByRole('heading', { level: 1, name: 'Host a new category' })).toBeInTheDocument();
    expect(screen.getByTestId('auth-logo')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Back' }));
    expect(h.navigate).toHaveBeenCalledWith('/host/pods');
  });

  it('submits a category without a survey, scrolls to the success screen and Okay returns to Host Studio', async () => {
    renderPage([
      { request: { query: ACTIVE_SURVEY_FOR, variables: { kind: 'HOST', ...SCOPE } }, result: { data: { activeSurveyFor: null } } },
      {
        request: {
          query: SUBMIT_HOST_REQUEST,
          variables: {
            input: { super_category_id: 'arts', category_id: null, sub_category_id: null, survey_id: null, answers: [] },
          },
        },
        result: { data: { submitHostRequest: { id: 'hr-1', request_no: 'DUN-HR-1', status: 'REQUESTED', __typename: 'HostRequest' } } },
      },
    ]);
    await pickArtsAndContinue();

    expect(await screen.findByTestId('host-request-success')).toBeInTheDocument();
    expect(h.scrollPageTo).toHaveBeenCalledWith(0);
    fireEvent.click(screen.getByRole('button', { name: 'Okay' }));
    expect(h.navigate).toHaveBeenCalledWith('/host/pods');
    expect(h.notifyError).not.toHaveBeenCalled();
  });

  it('shows a failed request in mWeb’s toast', async () => {
    renderPage([
      { request: { query: ACTIVE_SURVEY_FOR, variables: { kind: 'HOST', ...SCOPE } }, error: new Error('Surveys are down') },
    ]);
    await pickArtsAndContinue();
    await waitFor(() => expect(h.notifyError).toHaveBeenCalledWith('Surveys are down'));
    expect(screen.queryByTestId('host-request-success')).toBeNull();
  });
});
