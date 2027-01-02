import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import HostReviewDialog from './index';
import type { HostRow } from '../queries';

// The dialog reads the admin's date format from the server; there is no Apollo provider here.
vi.mock('@duncit/app-settings', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@duncit/app-settings')>()),
  useDateFormat: () => ({ formatDateTime: (value: string) => value }),
}));
vi.mock('../../../components/survey-answers', () => ({ SurveyAnswers: () => null }));
vi.mock('./HostReviewCategories', () => ({ default: () => null }));
vi.mock('./HostReviewDetails', () => ({ default: () => null }));
vi.mock('./HostReviewDocuments', () => ({ default: () => null }));
vi.mock('../HostRequestLimitPanel', () => ({ default: () => null }));
vi.mock('./HostReviewCommission', () => ({
  default: ({ ownValue, defaultOwnPct }: { ownValue: number | null; defaultOwnPct: number | null }) => (
    <div data-testid="commission">
      {String(ownValue)}/{String(defaultOwnPct)}
    </div>
  ),
}));

const renderDialog = (host: Partial<HostRow>) =>
  render(
    <HostReviewDialog
      active={{ id: 'h1', full_name: 'Ananya Iyer', status: 'SUBMITTED', host_categories: [], ...host } as HostRow}
      notes=""
      setNotes={vi.fn()}
      tagsText=""
      setTagsText={vi.fn()}
      saveError={null}
      dismissError={vi.fn()}
      defaultCommissionPct={10}
      defaultOwnVenuePct={20}
      surveyCategory={null}
      onClose={vi.fn()}
      onApprove={vi.fn()}
      onReject={vi.fn()}
      onSaveCommission={vi.fn()}
      onSaveOwnCommission={vi.fn()}
      onSaveCategories={vi.fn()}
      onLimitSaved={vi.fn()}
      savingCommission={false}
      savingCategories={false}
      deciding={false}
    />,
  );

describe('HostReviewDialog commission', () => {
  it("passes the host's own-venue rate and Finance's default to the commission card", () => {
    renderDialog({ own_venue_commission_override: 18 });
    expect(screen.getByTestId('commission')).toHaveTextContent('18/20');
  });

  it('reads a host with no rate of their own as following the default', () => {
    renderDialog({});
    expect(screen.getByTestId('commission')).toHaveTextContent('null/20');
  });
});
