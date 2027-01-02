/** The kind-scoped survey list's heading: title, then its two buttons as the shared header's actions. */
import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router';

vi.mock('@apollo/client/react', () => ({
  useApolloClient: () => ({}),
  useMutation: () => [vi.fn(), { loading: false }],
}));
vi.mock('@duncit/category', () => ({ useAdminCategories: () => ({ categories: [], loading: false }) }));
vi.mock('@duncit/table', () => ({ useApolloTableFetch: () => vi.fn() }));
vi.mock('./ScopePicker', () => ({ default: () => <div />, emptyScope: { super_category_id: '', category_id: '', sub_category_id: '' } }));
vi.mock('./SurveysTable', () => ({ default: () => <div /> }));
vi.mock('./DefaultSurveyButton', () => ({ default: () => <button type="button">default-survey</button> }));

import SurveysListPage from './SurveysListPage';

function Where() {
  const { pathname, search } = useLocation();
  return <div data-testid="where">{`${pathname}${search}`}</div>;
}

const mount = () =>
  render(
    <MemoryRouter initialEntries={['/surveys/kind/venue']}>
      <Routes>
        <Route path="/surveys/kind/:kind" element={<SurveysListPage />} />
        <Route path="*" element={<Where />} />
      </Routes>
    </MemoryRouter>,
  );

describe('SurveysListPage heading', () => {
  it('names the kind, then offers the default and new survey below the title', () => {
    mount();
    const header = screen.getByTestId('page-header');

    expect(header.firstElementChild).toContainElement(screen.getByTestId('surveys-kind-title'));
    expect(header.lastElementChild).toContainElement(screen.getByRole('button', { name: 'default-survey' }));
    expect(header.lastElementChild).toContainElement(screen.getByTestId('surveys-new'));
  });

  it('starts a new survey of this kind', () => {
    mount();

    fireEvent.click(screen.getByTestId('surveys-new'));

    expect(screen.getByTestId('where')).toHaveTextContent('/surveys/new?kind=VENUE');
  });
});
