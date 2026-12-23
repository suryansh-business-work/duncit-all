import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { renderWithProviders } from '../testkit';
import { mutation, ops, resetOps } from '../mocks/ops';
import { crmApp, storeChecklist } from '../mocks/mobile-apps.mock';

vi.mock('@apollo/client/react', async (io) => (await import('../mocks/ops')).apolloOpsFactory(io));
vi.mock('@duncit/dialogs', async (io) => (await import('../mocks/ops')).dialogsOpsFactory(io));

import PreflightButton from '../../src/pages/mobile-apps/checklist/PreflightButton';
import PlatformReleases from '../../src/pages/mobile-apps/platform/PlatformReleases';

beforeEach(() => resetOps());

const seed = (over: Parameters<typeof storeChecklist>[0] = {}) => {
  ops.q.StoreChecklist = { data: { storeChecklist: storeChecklist(over) } };
};
const openDialog = () => {
  const view = renderWithProviders(<PreflightButton app={crmApp()} platform="ANDROID" />);
  fireEvent.click(screen.getByTestId('preflight-button'));
  return view;
};

describe('the pre-flight check button', () => {
  it('opens the check of this application on this store, read fresh', () => {
    seed();
    openDialog();
    expect(screen.getByRole('dialog', { name: /Pre-flight check: Duncit CRM, Google Play/ })).toBeInTheDocument();
    expect(ops.queryVars.StoreChecklist).toEqual({ app: 'CRM', platform: 'ANDROID' });
  });

  it('names the App Store for an iOS application', () => {
    ops.q.StoreChecklist = { data: { storeChecklist: storeChecklist({ platform: 'IOS', items: [{ key: 'ios_age_rating', status: 'BLOCK', detail: 'The age rating questions are not answered.', fix: 'Answer them.' }], declarations: null }) } };
    renderWithProviders(<PreflightButton app={crmApp()} platform="IOS" />);
    fireEvent.click(screen.getByTestId('preflight-button'));
    expect(screen.getByRole('dialog', { name: /Pre-flight check: Duncit CRM, App Store/ })).toBeInTheDocument();
    expect(screen.getByTestId('preflight-check-ios_age_rating')).toHaveTextContent('Age rating · Blocked');
    expect(ops.queryVars.StoreChecklist).toEqual({ app: 'CRM', platform: 'IOS' });
  });

  it('sits above the store and history views of the Releases section', () => {
    seed();
    renderWithProviders(<PlatformReleases app={crmApp()} platform="IOS" />);
    expect(screen.getByTestId('preflight-button')).toBeInTheDocument();
  });

  it('closes again', async () => {
    seed();
    openDialog();
    fireEvent.click(screen.getByRole('button', { name: 'Close' }));
    await waitFor(() => expect(screen.queryByTestId('checklist-dialog')).not.toBeInTheDocument());
  });
});

describe('the pre-flight check list', () => {
  it('shows each item as pass, check this or blocked, in words, with what to do about it', () => {
    seed();
    openDialog();
    expect(screen.getByTestId('preflight-check-android_text')).toHaveTextContent('Google Play text · Passed');
    const rating = screen.getByTestId('preflight-check-android_content_rating');
    expect(rating).toHaveTextContent('Content rating · Blocked');
    expect(rating).toHaveTextContent('The content rating has not been confirmed.');
    expect(screen.getByTestId('preflight-fix-android_content_rating')).toHaveTextContent('How to fix: Finish App content in Google Play Console.');
    expect(screen.getByTestId('preflight-check-android_ad_id')).toHaveTextContent('Advertising ID · Check this');
    expect(screen.getByTestId('preflight-check-android_16kb')).toHaveTextContent('libjsiudp.so');
    // A passing item has nothing to fix.
    expect(screen.queryByTestId('preflight-fix-android_text')).not.toBeInTheDocument();
  });

  it('says the release is blocked while anything blocks, and which build the binary checks used', () => {
    seed();
    openDialog();
    expect(screen.getByTestId('checklist-verdict')).toHaveTextContent('Fix the blocked items before you release.');
    expect(screen.getByText('Binary checks use build DUN-BLD-9 (v2.1.0).')).toBeInTheDocument();
  });

  it('says nothing blocks when everything passes, and that binary checks wait while there is no build', () => {
    seed({ can_submit: true, build_no: '', version: '', items: [{ key: 'ios_text', status: 'PASS', detail: '', fix: '' }], declarations: null });
    openDialog();
    expect(screen.getByTestId('checklist-verdict')).toHaveTextContent('Nothing blocks a release.');
    expect(screen.getByText(/no production build yet/)).toBeInTheDocument();
    expect(screen.queryByTestId('declare-android_content_rating')).not.toBeInTheDocument();
  });

  it('shows a skeleton while loading and the reason when the check cannot be read', () => {
    ops.q.StoreChecklist = { loading: true };
    const first = openDialog();
    expect(screen.getByTestId('checklist-loading')).toBeInTheDocument();
    first.unmount();
    ops.q.StoreChecklist = { error: new Error('Not allowed') };
    openDialog();
    expect(screen.getByText('Not allowed')).toBeInTheDocument();
    expect(screen.queryByTestId('checklist-loading')).not.toBeInTheDocument();
  });

  it('checks again on request', () => {
    const refetch = vi.fn().mockResolvedValue({});
    ops.q.StoreChecklist = { data: { storeChecklist: storeChecklist() }, refetch };
    openDialog();
    fireEvent.click(screen.getByRole('button', { name: 'Check again' }));
    expect(refetch).toHaveBeenCalledTimes(1);
  });
});

describe('recording what a person did in the Play Console', () => {
  const lastCall = (name: string) => mutation(name).mock.calls.at(-1)?.[0];

  it('marks the content rating done, explaining that only a person can', async () => {
    seed();
    openDialog();
    const box = screen.getByTestId('declare-android_content_rating');
    expect(box).toHaveTextContent('Only a person can do this');
    fireEvent.click(within(box).getByRole('button', { name: 'Mark as done' }));
    await waitFor(() => expect(mutation('RecordStoreDeclaration')).toHaveBeenCalled());
    expect(lastCall('RecordStoreDeclaration').variables).toEqual({ app: 'CRM', key: 'CONTENT_RATING', done: true, ad_id: null });
    await waitFor(() => expect(ops.notifySuccess).toHaveBeenCalledWith('Recorded.'));
  });

  it('offers to take a recorded declaration back, not to record it again', async () => {
    seed();
    openDialog();
    const box = screen.getByTestId('declare-android_data_safety');
    expect(within(box).queryByRole('button', { name: 'Mark as done' })).not.toBeInTheDocument();
    expect(box).not.toHaveTextContent('Only a person can do this');
    fireEvent.click(within(box).getByRole('button', { name: 'Take back' }));
    await waitFor(() => expect(mutation('RecordStoreDeclaration')).toHaveBeenCalled());
    expect(lastCall('RecordStoreDeclaration').variables).toEqual({ app: 'CRM', key: 'DATA_SAFETY', done: false, ad_id: null });
  });

  it('records the Advertising ID answer as Yes or No', async () => {
    seed();
    openDialog();
    const box = screen.getByTestId('declare-android_ad_id');
    fireEvent.click(within(box).getByRole('button', { name: 'It uses the Advertising ID' }));
    await waitFor(() => expect(lastCall('RecordStoreDeclaration')?.variables).toMatchObject({ key: 'AD_ID', done: true, ad_id: 'USES' }));
    fireEvent.click(within(box).getByRole('button', { name: 'It does not use it' }));
    await waitFor(() => expect(lastCall('RecordStoreDeclaration')?.variables).toMatchObject({ key: 'AD_ID', done: true, ad_id: 'NONE' }));
    expect(within(box).queryByRole('button', { name: 'Take back' })).not.toBeInTheDocument();
  });

  it('can take an Advertising ID answer back once recorded', async () => {
    seed({ declarations: { content_rating_at: null, data_safety_at: null, ad_id: 'NONE' } });
    openDialog();
    fireEvent.click(within(screen.getByTestId('declare-android_ad_id')).getByRole('button', { name: 'Take back' }));
    await waitFor(() => expect(lastCall('RecordStoreDeclaration')?.variables).toMatchObject({ key: 'AD_ID', done: false }));
  });

  it('writes the fresh checklist the server answers with into the cache, so the list follows at once', async () => {
    seed();
    openDialog();
    fireEvent.click(within(screen.getByTestId('declare-android_content_rating')).getByRole('button', { name: 'Mark as done' }));
    await waitFor(() => expect(mutation('RecordStoreDeclaration')).toHaveBeenCalled());
    const { update } = lastCall('RecordStoreDeclaration');
    const writeQuery = vi.fn();
    update({ writeQuery }, { data: { recordStoreDeclaration: storeChecklist({ can_submit: true }) } });
    expect(writeQuery).toHaveBeenCalledWith(expect.objectContaining({ variables: { app: 'CRM', platform: 'ANDROID' }, data: { storeChecklist: expect.objectContaining({ can_submit: true }) } }));
    update({ writeQuery }, { data: null });
    expect(writeQuery).toHaveBeenCalledTimes(1);
  });

  it('reports a refusal in the server’s words and records nothing', async () => {
    ops.mut.RecordStoreDeclaration = vi.fn().mockRejectedValue(new Error('Say whether the app uses the Advertising ID: Yes or No.'));
    seed();
    openDialog();
    fireEvent.click(within(screen.getByTestId('declare-android_ad_id')).getByRole('button', { name: 'It uses the Advertising ID' }));
    await waitFor(() => expect(ops.notifyError).toHaveBeenCalledWith('Say whether the app uses the Advertising ID: Yes or No.'));
    expect(ops.notifySuccess).not.toHaveBeenCalled();
  });

  it('leaves every other item without buttons, and disables them while one is being saved', () => {
    ops.mutLoading.RecordStoreDeclaration = true;
    seed();
    openDialog();
    expect(screen.queryByTestId('declare-android_16kb')).not.toBeInTheDocument();
    expect(within(screen.getByTestId('declare-android_content_rating')).getByRole('button', { name: 'Mark as done' })).toBeDisabled();
  });
});
