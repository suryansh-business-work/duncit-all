import { describe, expect, it, vi } from 'vitest';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { GraphQLError } from 'graphql';
import { renderWithProviders } from '../testkit';
import { audienceListOwnersMock } from '../mocks';
import LeadOwnerDialog from '../../src/pages/leads-shared/LeadOwnerDialog';
import { crmLeadUrl } from '../../src/pages/leads-shared/crmLink';
import { canMoveLeads, canPickOwner } from '../../src/pages/leads-shared/roles';
import { AUDIENCE_LIST_OWNERS } from '../../src/pages/target-audience-page/queries';

const settle = () => new Promise((resolve) => setTimeout(resolve, 20));

describe('roles', () => {
  it('lets managers and city admins pick owners, editors not', () => {
    expect(canPickOwner(['CITY_ADMIN'])).toBe(true);
    expect(canPickOwner(['MARKETING_MANAGER'])).toBe(true);
    expect(canPickOwner(['MARKETING_EDITOR'])).toBe(false);
    expect(canPickOwner(undefined)).toBe(false);
  });

  it('lets the CRM’s and Marketing’s managers and super admins move CRM leads, nobody else', () => {
    expect(canMoveLeads(['MARKETING_MANAGER'])).toBe(true);
    expect(canMoveLeads(['CRM_MANAGER'])).toBe(true);
    expect(canMoveLeads(['SUPER_ADMIN'])).toBe(true);
    expect(canMoveLeads(['MARKETING_EDITOR', 'CITY_ADMIN'])).toBe(false);
    expect(canMoveLeads(null)).toBe(false);
  });
});

describe('crmLeadUrl', () => {
  it('points at the CRM record of each lead type, on this build’s CRM portal', () => {
    expect(crmLeadUrl('VENUE_LEAD', 'v1')).toBe('http://localhost:2007/venue-leads/v1/view');
    expect(crmLeadUrl('HOST_LEAD', 'h1')).toBe('http://localhost:2007/host-leads/h1/view');
    expect(crmLeadUrl('ECOMM_LEAD', 'e 1')).toBe('http://localhost:2007/ecomm-leads/e%201/view');
    expect(crmLeadUrl('CREATOR_LEAD', 'c1')).toBe('http://localhost:2007/creator-leads/c1/view');
    expect(crmLeadUrl('COMMUNITY_LEAD', 'm1')).toBe('http://localhost:2007/community-leads/m1/view');
  });
});

describe('LeadOwnerDialog', () => {
  it('asks the question it is given, and saves nobody once the owner is cleared', async () => {
    const onClose = vi.fn();
    const onSave = vi.fn().mockResolvedValue(true);
    renderWithProviders(<LeadOwnerDialog ownerUserId="me" title="Who handles this comment?" busy={false} onClose={onClose} onSave={onSave} />, {
      mocks: [audienceListOwnersMock],
    });
    const dialog = screen.getByRole('dialog', { name: 'Who handles this comment?' });
    const input = within(dialog).getByRole('combobox', { name: 'Owner' });
    await waitFor(() => expect(input).toHaveValue('Asha Rao'));
    // The clear button is hidden until the field has focus, as it is for a pointer user.
    expect(within(dialog).queryByRole('button', { name: 'Clear' })).not.toBeInTheDocument();
    fireEvent.focus(input);
    fireEvent.click(within(dialog).getByRole('button', { name: 'Clear' }));
    expect(input).toHaveValue('');
    fireEvent.click(within(dialog).getByTestId('lead-owner-save'));
    await waitFor(() => expect(onSave).toHaveBeenCalledWith(null));
    await waitFor(() => expect(onClose).toHaveBeenCalledTimes(1));
  });

  it('says when the people cannot be read, and stays open when the save fails', async () => {
    const onClose = vi.fn();
    const onSave = vi.fn().mockResolvedValue(false);
    renderWithProviders(<LeadOwnerDialog ownerUserId={null} title="Who handles this comment?" busy={false} onClose={onClose} onSave={onSave} />, {
      mocks: [{ request: { query: AUDIENCE_LIST_OWNERS }, result: { errors: [new GraphQLError('People list unavailable')] } }],
    });
    const dialog = screen.getByRole('dialog', { name: 'Who handles this comment?' });
    expect(await within(dialog).findByRole('alert')).toHaveTextContent('People list unavailable');
    fireEvent.click(within(dialog).getByTestId('lead-owner-save'));
    await waitFor(() => expect(onSave).toHaveBeenCalledWith(null));
    await settle();
    expect(onClose).not.toHaveBeenCalled();
  });
});
