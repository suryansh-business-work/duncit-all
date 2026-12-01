import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { MockedResponse } from '@apollo/client/testing';
import { screen, within } from '@testing-library/react';
import { renderWithProviders } from '../testkit';
import { audienceKindCountMock } from '../mocks';

const userMock = vi.hoisted(() => ({ user: null as { roles: string[] } | null }));
vi.mock('@duncit/user-context', () => ({ useUserData: () => ({ user: userMock.user }) }));

import AudiencesPage from '../../src/pages/audiences-page';

/** Campaigns › Audiences: the two kinds of list, and who is offered the second. */

const renderHub = (mocks: MockedResponse[]) =>
  renderWithProviders(<AudiencesPage />, { mocks });

beforeEach(() => {
  userMock.user = { roles: ['MARKETING_MANAGER'] };
});

describe('AudiencesPage', () => {
  it('offers both kinds, each with how many lists there are and a way in', async () => {
    renderHub([audienceKindCountMock('IN_APP', 3), audienceKindCountMock('CRM', 1)]);
    expect(screen.getByRole('heading', { level: 1, name: 'Audiences' })).toBeInTheDocument();

    const inApp = within(screen.getByTestId('audience-card-in-app'));
    expect(inApp.getByRole('heading', { name: 'In-App Audience' })).toBeInTheDocument();
    expect(await inApp.findByText('3 lists')).toBeInTheDocument();
    expect(inApp.getByRole('link', { name: 'View lists' })).toHaveAttribute('href', '/audience/in-app');
    expect(inApp.getByRole('link', { name: 'Create list' })).toHaveAttribute('href', '/audience/in-app/new');

    const crm = within(screen.getByTestId('audience-card-crm'));
    expect(crm.getByRole('heading', { name: 'CRM Audience' })).toBeInTheDocument();
    expect(await crm.findByText('1 list')).toBeInTheDocument();
    expect(crm.getByRole('link', { name: 'View lists' })).toHaveAttribute('href', '/audience/crm');
    expect(crm.getByRole('link', { name: 'Create list' })).toHaveAttribute('href', '/audience/crm/new');
  });

  it('says a kind has none, and nothing at all before it is counted', async () => {
    renderHub([audienceKindCountMock('IN_APP', 0), audienceKindCountMock('CRM', 2)]);
    expect(screen.queryByText('0 lists')).not.toBeInTheDocument();
    expect(await screen.findByText('0 lists')).toBeInTheDocument();
    expect(await screen.findByText('2 lists')).toBeInTheDocument();
  });

  it.each([[['CITY_ADMIN']], [[]]])('%p is told CRM audiences are not theirs, and is never asked to count them', async (roles) => {
    userMock.user = { roles };
    // With no CRM mock, asking would answer "No more mocked responses" as an error on the page.
    renderHub([audienceKindCountMock('IN_APP', 3)]);
    expect(await screen.findByText('3 lists')).toBeInTheDocument();
    expect(screen.getByText(/Your account does not work with CRM leads/)).toBeInTheDocument();
    expect(screen.queryByTestId('audience-card-crm')).not.toBeInTheDocument();
    expect(screen.getAllByRole('alert')).toHaveLength(1);
  });

  it('waits for who is signed in before offering CRM leads', async () => {
    userMock.user = null;
    renderHub([audienceKindCountMock('IN_APP', 3)]);
    expect(await screen.findByText('3 lists')).toBeInTheDocument();
    expect(screen.queryByTestId('audience-card-crm')).not.toBeInTheDocument();
  });

  it('says why a count could not be read, and still offers the way in', async () => {
    renderHub([audienceKindCountMock('IN_APP', 3), audienceKindCountMock('CRM', 0, 'Access Denied')]);
    expect(await screen.findByText('Access Denied')).toBeInTheDocument();
    expect(within(screen.getByTestId('audience-card-crm')).getByRole('link', { name: 'View lists' })).toBeInTheDocument();
  });
});
