/** The survey builder's heading row: a column on a phone, with Save under the title. */
import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { FROM_SM, FROM_XS, mediaStyle } from '../../../../../../packages/ui/__tests__/helpers/mediaStyle';

const createSurvey = vi.hoisted(() => vi.fn());

vi.mock('@apollo/client/react', () => ({
  useQuery: () => ({ data: undefined, loading: false }),
  useMutation: () => [createSurvey, { loading: false }],
}));
vi.mock('./SurveyMetaCard', () => ({ default: () => <div /> }));

import SurveyBuilderPage from './SurveyBuilderPage';

describe('SurveyBuilderPage heading', () => {
  it('stacks Save under the title on a phone and puts it beside the title from sm up', () => {
    render(
      <MemoryRouter>
        <SurveyBuilderPage />
      </MemoryRouter>,
    );
    const save = screen.getByTestId('survey-builder-save');
    const row = save.parentElement as HTMLElement;

    expect(mediaStyle(row, FROM_XS, 'flex-direction')).toBe('column');
    expect(mediaStyle(row, FROM_SM, 'flex-direction')).toBe('row');
    expect(row.firstElementChild).toContainElement(screen.getByTestId('survey-builder-title'));
    expect(row.lastElementChild).toBe(save);
  });

  it('saves the new survey from that button', async () => {
    createSurvey.mockResolvedValue({ data: {} });
    render(
      <MemoryRouter>
        <SurveyBuilderPage />
      </MemoryRouter>,
    );

    fireEvent.click(screen.getByTestId('survey-builder-save'));

    expect(await screen.findByText('Survey created')).toBeInTheDocument();
    expect(createSurvey).toHaveBeenCalledTimes(1);
  });
});
