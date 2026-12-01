import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { renderWithProviders } from '../testkit';
import { audienceFilterOptionsMock, audienceListOwnersMock, createAudienceListMock } from '../mocks';

vi.mock('@duncit/table', () => import('./table-mock'));
vi.mock('@duncit/location', () => ({ useAdminLocations: () => ({ locations: [] }) }));
vi.mock('@duncit/user-context', () => ({ useUserData: () => ({ user: { user_id: 'me' } }) }));
const navigateMock = vi.hoisted(() => ({ fn: vi.fn() }));
vi.mock('react-router', async (importOriginal) => ({
  ...(await importOriginal<typeof import('react-router')>()),
  useNavigate: () => navigateMock.fn,
}));

import CreateAudienceListPage from '../../src/pages/target-audience-page/CreateAudienceListPage';
import { audienceListSchema, emptyAudienceList } from '../../src/pages/target-audience-page/audience-list-form';

/** How a new In-App list updates: said on the second step, and only there. */

const INPUT = { name: 'Pune 25+', description: '', owner: 'Asha Rao', owner_user_id: 'me', filters: [], search: '' };

beforeEach(() => navigateMock.fn.mockClear());

describe('the mode of a new list', { timeout: 30_000 }, () => {
  const toStepTwo = async (mode: string) => {
    renderWithProviders(<CreateAudienceListPage />, { mocks: [audienceFilterOptionsMock, audienceListOwnersMock, createAudienceListMock({ ...INPUT, mode })] });
    fireEvent.click(await screen.findByTestId('audience-step-next'));
    await waitFor(() => expect(screen.getByLabelText(/List owner/)).toHaveValue('Asha Rao'));
    fireEvent.change(screen.getByLabelText(/List name/), { target: { value: INPUT.name } });
  };

  it('offers the three ways with what each means, starting on live', async () => {
    await toStepTwo('LIVE');
    const group = within(screen.getByRole('radiogroup', { name: 'How this list updates' }));
    expect(group.getAllByRole('radio')).toHaveLength(3);
    expect(group.getByRole('radio', { name: /^Live Always matches the filters/ })).toBeChecked();
    expect(group.getByRole('radio', { name: /^Fixed Saves who matches now/ })).not.toBeChecked();
    expect(group.getByRole('radio', { name: /^Live, add only New matches join/ })).not.toBeChecked();
    expect(screen.getByText('You cannot change this later.')).toBeInTheDocument();
  });

  it.each([
    [/^Fixed/, 'FIXED'],
    [/^Live, add only/, 'GROWING'],
  ])('%s is saved as %s', async (label, mode) => {
    await toStepTwo(mode);
    fireEvent.click(screen.getByRole('radio', { name: label }));
    fireEvent.click(screen.getByRole('button', { name: /Save list/ }));
    await waitFor(() => expect(navigateMock.fn).toHaveBeenCalledWith('/audience/in-app'));
  });
});

describe('audienceListSchema', () => {
  const valid = { ...emptyAudienceList('me'), name: 'Pune' };

  it('starts live', () => {
    expect(emptyAudienceList()).toEqual({ name: '', description: '', owner_user_id: '', mode: 'LIVE' });
  });

  it('takes only the three modes there are', () => {
    for (const mode of ['LIVE', 'FIXED', 'GROWING']) expect(audienceListSchema.safeParse({ ...valid, mode }).success).toBe(true);
    expect(audienceListSchema.safeParse({ ...valid, mode: 'SOMETIMES' }).success).toBe(false);
    expect(audienceListSchema.safeParse({ ...valid, mode: undefined }).success).toBe(false);
  });
});
