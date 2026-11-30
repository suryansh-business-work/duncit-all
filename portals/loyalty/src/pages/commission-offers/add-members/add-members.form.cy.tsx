import { describe, expect, it, vi } from 'vitest';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import AddMembersForm from './add-members.form';
import { BLANK_ADD_MEMBERS, makeAddMembersSchema, toAddMembersInput } from './add-members.types';
import { candidatesMock } from '../../../../__tests__/mocks/commission-offer.mock';
import { renderWithProviders } from '../../../../__tests__/testkit';
import type { OfferGroups } from '../queries';

const GROUPS: OfferGroups = {
  groups: [
    { group: 'ALL_HOSTS', count: 12 },
    { group: 'NEW_HOSTS', count: 4 },
  ],
  audience_lists: [{ id: 'list-1', name: 'VIP', count: 40 }],
};
const host = { id: 'u9', kind: 'HOST' as const, name: 'Ravi', detail: 'ravi@x.com', already_added: false };

describe('makeAddMembersSchema', () => {
  const t = (key: string) => key;

  it('asks for somebody, one way or another', () => {
    const result = makeAddMembersSchema(t).safeParse(BLANK_ADD_MEMBERS);
    expect(result.success).toBe(false);
    expect(result.error?.issues[0]).toMatchObject({ path: ['groups'], message: 'loyalty.commissionOffers.addNobody' });
    expect(makeAddMembersSchema(t).safeParse({ ...BLANK_ADD_MEMBERS, hosts: [host] }).success).toBe(true);
    expect(makeAddMembersSchema(t).safeParse({ ...BLANK_ADD_MEMBERS, groups: ['ALL_VENUES'] }).success).toBe(true);
  });

  it('sends ids only', () => {
    expect(toAddMembersInput({ groups: ['NEW_HOSTS'], lists: GROUPS.audience_lists, hosts: [host], venues: [{ ...host, id: 'v1', kind: 'VENUE' }] })).toEqual({
      groups: ['NEW_HOSTS'],
      audience_list_ids: ['list-1'],
      host_user_ids: ['u9'],
      venue_ids: ['v1'],
    });
  });
});

describe('AddMembersForm', () => {
  const setup = (over: Partial<Parameters<typeof AddMembersForm>[0]> = {}) => {
    const onSubmit = vi.fn();
    const onCancel = vi.fn();
    renderWithProviders(
      <AddMembersForm open offerId="off-1" messagesNow={false} groups={GROUPS} busy={false} onCancel={onCancel} onSubmit={onSubmit} {...over} />,
      {
        mocks: [
          candidatesMock({ kind: 'HOST', term: 'ravi', offer_id: 'off-1' }, [{}, { id: 'u10', name: '', detail: 'old@x.com', already_added: true }]),
          candidatesMock({ kind: 'VENUE', term: 'zz', offer_id: 'off-1' }, []),
        ],
      }
    );
    return { onSubmit, onCancel };
  };

  it('refuses to add nobody, and says so', async () => {
    const { onSubmit } = setup();
    expect(screen.getByText(/Nobody is told yet/)).toBeInTheDocument();
    fireEvent.click(screen.getByTestId('add-members-confirm'));
    expect(await screen.findByText('Choose at least one group, list, host or venue.')).toBeInTheDocument();
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it('adds a group and a saved list, with how many each holds', async () => {
    const { onSubmit, onCancel } = setup();
    fireEvent.click(screen.getByLabelText('All hosts (12)'));
    fireEvent.click(screen.getByLabelText('New hosts, who have not hosted a pod (4)'));
    fireEvent.click(screen.getByLabelText('New hosts, who have not hosted a pod (4)'));
    fireEvent.mouseDown(screen.getByLabelText('Saved audience lists'));
    fireEvent.click(await screen.findByText('VIP (40)'));
    fireEvent.click(screen.getByTestId('add-members-confirm'));
    await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
    expect(onSubmit.mock.calls[0][0]).toEqual({ groups: ['ALL_HOSTS'], audience_list_ids: ['list-1'], host_user_ids: [], venue_ids: [] });
    fireEvent.click(screen.getByText('Cancel'));
    expect(onCancel).toHaveBeenCalled();
  });

  it('finds a host by name, offers nobody already on it, and adds the pick', async () => {
    const { onSubmit } = setup({ messagesNow: true, errorMessage: 'Server said no' });
    expect(screen.getByText(/emailed and messaged straight away/)).toBeInTheDocument();
    expect(screen.getByText('Server said no')).toBeInTheDocument();
    const box = screen.getByLabelText('Hosts');
    fireEvent.mouseDown(box);
    expect(await screen.findByText('Type at least two characters')).toBeInTheDocument();
    fireEvent.change(box, { target: { value: 'ravi' } });
    const option = await screen.findByText('Ravi');
    const added = screen.getByText('Already on this offer').closest('li') as HTMLElement;
    expect(added).toHaveAttribute('aria-disabled', 'true');
    expect(within(added).getByText('old@x.com')).toBeInTheDocument();
    fireEvent.click(option);
    fireEvent.click(screen.getByTestId('add-members-confirm'));
    await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
    expect(onSubmit.mock.calls[0][0]).toMatchObject({ host_user_ids: ['u9'] });
  });

  it('says when no venue matches', async () => {
    setup();
    const box = screen.getByLabelText('Venues');
    fireEvent.mouseDown(box);
    fireEvent.change(box, { target: { value: 'zz' } });
    expect(await screen.findByText('Nobody matches that')).toBeInTheDocument();
  });
});
