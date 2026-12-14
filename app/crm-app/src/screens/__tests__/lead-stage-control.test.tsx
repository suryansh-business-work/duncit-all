import { act, fireEvent, screen, waitFor } from '@testing-library/react-native';

import { CrmAppLeadStatusDocument, CrmAppSetLeadStatusDocument } from '@/graphql/leadStages';
import { gqlRequest } from '@/services/graphql.client';
import { renderWithTheme } from '@/test-utils';
import { LeadStageControl } from '../lead/tabs/overview/LeadStageControl';

jest.mock('@/services/graphql.client', () => ({ gqlRequest: jest.fn() }));

/** The lead page's "Change stage" (the portal's lead detail pages have the same). */

const request = gqlRequest as jest.Mock;
const onChanged = jest.fn();
const state = {
  crmLeadStatus: {
    lead_status: 'Contacted',
    stages: ['New', 'Contacted', 'Won'].map((name, i) => ({
      name,
      outcome: 'OPEN',
      allowed: i >= 1,
    })),
  },
};

function serve({
  status = async () => state,
  move = async () => ({ setCrmLeadStatus: { lead_status: 'Won' } }),
}: Partial<Record<'status' | 'move', () => Promise<unknown>>> = {}) {
  request.mockImplementation((doc: unknown) => {
    if (doc === CrmAppLeadStatusDocument) return status();
    if (doc === CrmAppSetLeadStatusDocument) return move();
    throw new Error('unexpected operation');
  });
}
const moves = () => request.mock.calls.filter(([doc]) => doc === CrmAppSetLeadStatusDocument);

const open = () => {
  renderWithTheme(
    <LeadStageControl kind="HOST_LEAD" id="h1" status="Contacted" onChanged={onChanged} />,
  );
  fireEvent.press(screen.getByTestId('lead-stage-change'));
};
const stage = (name: string) => screen.findByTestId(`lead-stage-sheet-${name}`);
const press = async (testID: string) => {
  await act(async () => {
    fireEvent.press(screen.getByTestId(testID));
  });
};

beforeEach(() => jest.clearAllMocks());

describe('LeadStageControl', () => {
  it('reads the stages only when opened and locks the earlier and current ones', async () => {
    serve();
    renderWithTheme(
      <LeadStageControl kind="HOST_LEAD" id="h1" status="Contacted" onChanged={onChanged} />,
    );
    expect(request).not.toHaveBeenCalled();

    fireEvent.press(screen.getByTestId('lead-stage-change'));

    expect(await stage('New')).toHaveProp('aria-disabled', true);
    expect(await stage('Contacted')).toHaveProp('aria-disabled', true);
    expect(await stage('Won')).toHaveProp('aria-disabled', false);
    expect(request).toHaveBeenCalledWith(CrmAppLeadStatusDocument, {
      entity_type: 'HOST_LEAD',
      id: 'h1',
    });
  });

  it('saves only after the move is confirmed, then re-reads the lead', async () => {
    serve();
    open();
    await stage('Won');
    await press('lead-stage-sheet-Won');
    expect(screen.getByText('Move to Won?')).toBeOnTheScreen();
    expect(moves()).toHaveLength(0);

    await press('lead-stage-confirm-confirm');

    expect(moves()).toEqual([
      [CrmAppSetLeadStatusDocument, { entity_type: 'HOST_LEAD', id: 'h1', lead_status: 'Won' }],
    ]);
    expect(onChanged).toHaveBeenCalledTimes(1);
    expect(screen.queryByTestId('lead-stage-confirm')).not.toBeOnTheScreen();
  });

  it('keeps the dialog open with the reason when the move is refused, and can be cancelled', async () => {
    serve({
      move: async () => Promise.reject(new Error('This lead was changed by someone else.')),
    });
    open();
    await stage('Won');
    await press('lead-stage-sheet-Won');
    await press('lead-stage-confirm-confirm');

    expect(screen.getByTestId('lead-stage-confirm-error')).toBeOnTheScreen();
    expect(onChanged).not.toHaveBeenCalled();

    await press('lead-stage-confirm-cancel');
    expect(screen.queryByTestId('lead-stage-confirm')).not.toBeOnTheScreen();
  });

  it('says the stages could not be loaded and reopens to read them again', async () => {
    let fail = true;
    serve({
      status: async () => {
        if (fail) throw new Error('offline');
        return state;
      },
    });
    open();
    await waitFor(() =>
      expect(screen.getByTestId('lead-stage-sheet-state')).toHaveProp('aria-disabled', false),
    );
    fail = false;

    await press('lead-stage-sheet-state');

    expect(await stage('Won')).toBeOnTheScreen();
  });
});
