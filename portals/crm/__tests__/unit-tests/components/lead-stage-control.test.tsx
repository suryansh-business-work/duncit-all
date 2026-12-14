import { describe, expect, it } from 'vitest';
import { fireEvent, screen, waitFor } from '@testing-library/react';
import type { MockedResponse } from '@apollo/client/testing';
import { GraphQLError } from 'graphql';
import LeadStageControl from '@/components/lead-stage/LeadStageControl';
import { LEAD_STATUS, SET_LEAD_STATUS } from '@/api/leadStages.gql';
import { renderWithApollo } from '../helpers/renderWithApollo';

const variables = { entity_type: 'HOST_LEAD', id: 'h1' };
const stateAt = (lead_status: string) => ({
  __typename: 'CrmLeadStatusState',
  entity_type: 'HOST_LEAD',
  id: 'h1',
  lead_status,
  stages: ['New', 'Contacted', 'Won'].map((name, i, all) => ({
    __typename: 'CrmLeadStatusChoice',
    name,
    allowed: i >= all.indexOf(lead_status),
  })),
});
const stagesMock: MockedResponse = {
  request: { query: LEAD_STATUS, variables },
  result: { data: { crmLeadStatus: stateAt('Contacted') } },
  maxUsageCount: 3,
};
const moveMock = (result: MockedResponse['result']): MockedResponse => ({
  request: { query: SET_LEAD_STATUS, variables: { ...variables, lead_status: 'Won' } },
  result,
});

const renderControl = (mocks: MockedResponse[]) =>
  renderWithApollo(<LeadStageControl entity="HOST_LEAD" leadId="h1" status="Contacted" />, mocks);

const openMenu = () => fireEvent.click(screen.getByTestId('lead-stage-change'));
const item = (name: string) => screen.findByRole('menuitem', { name });

describe('LeadStageControl', () => {
  it('offers only later stages: earlier ones and the current one cannot be picked', async () => {
    renderControl([stagesMock]);
    openMenu();
    expect(screen.getByText('Loading stages…')).toBeInTheDocument();

    expect(await item('New')).toHaveAttribute('aria-disabled', 'true');
    expect(await item('Contacted')).toHaveAttribute('aria-disabled', 'true');
    expect(await item('Won')).not.toHaveAttribute('aria-disabled');
  });

  it('moves the lead only after the move is confirmed, then closes the dialog', async () => {
    let moved = false;
    renderControl([
      stagesMock,
      moveMock(() => {
        moved = true;
        return { data: { setCrmLeadStatus: stateAt('Won') } };
      }),
    ]);
    openMenu();
    fireEvent.click(await item('Won'));
    expect(await screen.findByText('Move to Won?')).toBeInTheDocument();
    expect(screen.getByText('A lead only moves forward, so it cannot go back to Contacted.')).toBeInTheDocument();
    expect(moved).toBe(false);

    fireEvent.click(screen.getByTestId('confirm-dialog-confirm'));

    await waitFor(() => expect(screen.queryByTestId('confirm-dialog')).not.toBeInTheDocument());
    expect(moved).toBe(true);
  });

  it('keeps the dialog open with the server reason when the move is refused', async () => {
    renderControl([stagesMock, moveMock({ errors: [new GraphQLError('This lead was changed by someone else.')] })]);
    openMenu();
    fireEvent.click(await item('Won'));
    fireEvent.click(await screen.findByTestId('confirm-dialog-confirm'));

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Could not change the stage. This lead was changed by someone else.',
    );
    expect(screen.getByTestId('confirm-dialog')).toBeInTheDocument();

    fireEvent.click(screen.getByTestId('confirm-dialog-cancel'));
    await waitFor(() => expect(screen.queryByTestId('confirm-dialog')).not.toBeInTheDocument());
  });

  it('says the stages could not be loaded and reads them again on tap', async () => {
    renderControl([{ request: { query: LEAD_STATUS, variables }, error: new Error('offline') }, stagesMock]);
    openMenu();
    fireEvent.click(await item('Could not load the stages. Try again.'));
    expect(await item('Won')).toBeInTheDocument();
  });

  it('closes the menu on Escape without asking for anything', async () => {
    renderControl([stagesMock]);
    openMenu();
    fireEvent.keyDown(await screen.findByRole('menu'), { key: 'Escape' });
    await waitFor(() => expect(screen.queryByRole('menu')).not.toBeInTheDocument());
  });
});
