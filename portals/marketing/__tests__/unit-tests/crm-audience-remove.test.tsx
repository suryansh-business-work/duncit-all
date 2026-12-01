import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { MockedResponse } from '@apollo/client/testing';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { GraphQLError } from 'graphql';
import { renderWithProviders } from '../testkit';
import { makeCrmLead } from '../mocks';
import { __setTableRows } from './table-mock';

const { notifySuccess } = vi.hoisted(() => ({ notifySuccess: vi.fn() }));
vi.mock('@duncit/table', async () => await import('./table-mock'));
vi.mock('@duncit/dialogs', async (importOriginal) => ({ ...(await importOriginal<typeof import('@duncit/dialogs')>()), notifySuccess }));
vi.mock('@duncit/app-settings', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@duncit/app-settings')>()),
  useDateFormat: () => ({ formatDateTime: (d: Date | string) => String(d) }),
}));
vi.mock('@duncit/user-context', () => ({ useUserData: () => ({ user: null }) }));

import RemovableMembers from '../../src/pages/crm-audience-page/RemovableMembers';
import { REMOVE_CRM_AUDIENCE_MEMBERS } from '../../src/pages/crm-audience-page/queries';

/** Taking leads out of a saved CRM audience: ticked, a range of rows or every match. */

const ROWS = [makeCrmLead({ id: 'a', lead_type: 'VENUE_LEAD', name: 'Alpha' }), makeCrmLead({ id: 'b', lead_type: 'HOST_LEAD', name: 'Bravo' })];

const answers = (variables: Record<string, unknown>, result: MockedResponse['result']): MockedResponse => ({
  request: { query: REMOVE_CRM_AUDIENCE_MEMBERS, variables },
  result,
});

const bar = () => within(screen.getByTestId('crm-member-bar'));
const render = async (mocks: MockedResponse[] = []) => {
  renderWithProviders(<RemovableMembers listId="l1" />, { mocks });
  await screen.findByLabelText('tick-0');
};
const remove = async (title: string) => {
  fireEvent.click(bar().getByRole('button', { name: 'Remove from audience' }));
  const dialog = within(await screen.findByRole('dialog', { name: title }));
  fireEvent.click(dialog.getByRole('button', { name: 'Remove from audience' }));
  return dialog;
};

beforeEach(() => {
  __setTableRows(ROWS);
  notifySuccess.mockClear();
});

describe('removing leads from a saved CRM audience', () => {
  it('offers nothing to remove until something is picked', async () => {
    await render();
    expect(bar().getByRole('status')).toHaveTextContent('Tick leads to remove them from this audience');
    expect(bar().getByRole('button', { name: 'Remove from audience' })).toBeDisabled();
    expect(bar().queryByRole('button', { name: 'Clear selection' })).toBeNull();
  });

  it('removes the ticked leads by kind and id, then starts over', async () => {
    const sent = { list_id: 'l1', selection: { members: [{ lead_type: 'VENUE_LEAD', id: 'a' }, { lead_type: 'HOST_LEAD', id: 'b' }] }, expected: 2 };
    await render([answers(sent, { data: { removeCrmAudienceMembers: 2 } })]);
    fireEvent.click(screen.getByLabelText('tick-0'));
    fireEvent.click(screen.getByLabelText('tick-1'));
    expect(bar().getByRole('status')).toHaveTextContent('2 selected');

    await remove('Remove 2 leads from the audience?');

    await waitFor(() => expect(notifySuccess).toHaveBeenCalledWith('2 leads removed from the audience.'));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(bar().getByRole('status')).toHaveTextContent('Tick leads to remove them from this audience');
  });

  it('removes every match, sending the search the table shows', async () => {
    const sent = { list_id: 'l1', selection: { all_matching: true, query: { search: null, filters: [] } }, expected: 2 };
    await render([answers(sent, { data: { removeCrmAudienceMembers: null } })]);
    fireEvent.click(bar().getByRole('button', { name: 'Select all 2 matching' }));

    await remove('Remove 2 leads from the audience?');

    await waitFor(() => expect(notifySuccess).toHaveBeenCalledWith('0 leads removed from the audience.'));
  });

  it('removes rows From to To in the order shown', async () => {
    const sent = { list_id: 'l1', selection: { query: { search: null, filters: [], sort_by: null, sort_dir: 'asc' }, row_from: 2, row_to: 2 }, expected: 1 };
    await render([answers(sent, { data: { removeCrmAudienceMembers: 1 } })]);
    fireEvent.click(bar().getByRole('button', { name: 'Select rows' }));
    const rows = within(await screen.findByRole('dialog', { name: 'Select rows' }));
    fireEvent.change(rows.getByTestId('row-range-from'), { target: { value: '2' } });
    fireEvent.change(rows.getByTestId('row-range-to'), { target: { value: '2' } });
    fireEvent.click(rows.getByRole('button', { name: 'Select' }));
    await waitFor(() => expect(bar().getByRole('status')).toHaveTextContent('Row 2 selected'));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());

    await remove('Remove this lead from the audience?');

    await waitFor(() => expect(notifySuccess).toHaveBeenCalledWith('1 lead removed from the audience.'));
  });

  it('keeps the confirm open with the reason when the server refuses, and forgets it on Cancel', async () => {
    const reason = 'The selection now holds 3 leads, not 2. Nothing was removed. Select the leads again.';
    const sent = { list_id: 'l1', selection: { all_matching: true, query: { search: null, filters: [] } }, expected: 2 };
    await render([answers(sent, { errors: [new GraphQLError(reason)] })]);
    fireEvent.click(bar().getByRole('button', { name: 'Select all 2 matching' }));

    const dialog = await remove('Remove 2 leads from the audience?');

    expect(await dialog.findByText(reason)).toBeInTheDocument();
    expect(notifySuccess).not.toHaveBeenCalled();
    fireEvent.click(dialog.getByRole('button', { name: 'Cancel' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(screen.queryByText(reason)).toBeNull();
    fireEvent.click(bar().getByRole('button', { name: 'Clear selection' }));
    expect(bar().getByRole('button', { name: 'Remove from audience' })).toBeDisabled();
  });
});
