import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, screen, waitFor } from '@testing-library/react';
import { renderWithProviders } from '../testkit';
import { mutation, ops, resetOps } from '../mocks/ops';
import { preflight } from '../mocks/mobile-apps.mock';

vi.mock('@apollo/client/react', async (io) => (await import('../mocks/ops')).apolloOpsFactory(io));
vi.mock('@duncit/dialogs', async (io) => (await import('../mocks/ops')).dialogsOpsFactory(io));

import ReleaseDialog from '../../src/pages/mobile-apps/release/ReleaseDialog';
import type { ReleaseRequest } from '../../src/pages/mobile-apps/release/useReleaseAction';
import { RELEASE_NOTES_MAX, releaseNotesSchema } from '../../src/pages/mobile-apps/release/release-notes';

/** Release notes, added and changed in the release dialog itself: saved to that platform's Store listing. */

const refetchOne = vi.fn(() => Promise.resolve({}));
const refetchLatest = vi.fn(() => Promise.resolve({}));
const BUILD: ReleaseRequest = { kind: 'build', buildId: 'b1', target: 'PLAY_PRODUCTION' };
const LATEST: ReleaseRequest = { kind: 'latest', app: 'CRM', store: 'APP_STORE' };

const open = (request: ReleaseRequest, over: Parameters<typeof preflight>[0] = {}) => {
  const data = preflight({ target: 'PLAY_PRODUCTION', production: true, release_notes: '', ...over });
  ops.q.ReleasePreflight = { data: { releasePreflight: data }, refetch: refetchOne };
  ops.q.LatestReleasePreflight = { data: { latestReleasePreflight: data }, refetch: refetchLatest };
  return renderWithProviders(<ReleaseDialog request={request} onClose={vi.fn()} onReleased={vi.fn()} />);
};
const notesField = () => screen.getByRole('textbox', { name: /Release notes/ });

beforeEach(() => {
  resetOps();
  refetchOne.mockClear();
  refetchLatest.mockClear();
});

describe('release notes in the release dialog', () => {
  it('offers to add notes when there are none, saves them to the Play listing and checks again', async () => {
    open(BUILD);
    fireEvent.click(screen.getByRole('button', { name: 'Add release notes' }));
    fireEvent.change(notesField(), { target: { value: '  Faster check-in and fixes.  ' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save notes' }));
    await waitFor(() => expect(mutation('UpdateStoreListing')).toHaveBeenCalled());
    expect(mutation('UpdateStoreListing').mock.calls[0][0].variables).toEqual({
      input: { whats_new: 'Faster check-in and fixes.' },
      app: 'DUNCIT',
      platform: 'ANDROID',
    });
    expect(ops.notifySuccess).toHaveBeenCalledWith('Release notes saved.');
    expect(refetchOne).toHaveBeenCalled();
    expect(refetchLatest).not.toHaveBeenCalled();
    expect(await screen.findByRole('button', { name: 'Add release notes' })).toBeInTheDocument();
  });

  it('edits the notes already there, for the App Store listing of the app being released', async () => {
    open(LATEST, { app: 'CRM', store: 'APP_STORE', target: 'APP_REVIEW', distribution: 'APPLE_CUSTOM_APP', release_notes: 'Old notes' });
    fireEvent.click(screen.getByRole('button', { name: 'Edit release notes' }));
    expect(notesField()).toHaveValue('Old notes');
    fireEvent.change(notesField(), { target: { value: 'New notes' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save notes' }));
    await waitFor(() => expect(refetchLatest).toHaveBeenCalled());
    expect(mutation('UpdateStoreListing').mock.calls[0][0].variables).toMatchObject({ app: 'CRM', platform: 'IOS' });
  });

  it('refuses empty or too-long notes before anything is sent', async () => {
    open(BUILD);
    fireEvent.click(screen.getByRole('button', { name: 'Add release notes' }));
    fireEvent.change(notesField(), { target: { value: '   ' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save notes' }));
    expect(await screen.findByText('Write the release notes.')).toBeInTheDocument();
    fireEvent.change(notesField(), { target: { value: 'x'.repeat(RELEASE_NOTES_MAX + 1) } });
    fireEvent.click(screen.getByRole('button', { name: 'Save notes' }));
    expect(await screen.findByText(`Use at most ${RELEASE_NOTES_MAX} characters.`)).toBeInTheDocument();
    expect(mutation('UpdateStoreListing')).not.toHaveBeenCalled();
  });

  it('says why a save failed, keeps the notes open, and closes without saving on cancel', async () => {
    open(BUILD);
    mutation('UpdateStoreListing').mockRejectedValueOnce(new Error('Release notes are 600 characters; at most 500.'));
    fireEvent.click(screen.getByRole('button', { name: 'Add release notes' }));
    fireEvent.change(notesField(), { target: { value: 'Notes' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save notes' }));
    await waitFor(() => expect(ops.notifyError).toHaveBeenCalledWith('Release notes are 600 characters; at most 500.'));
    expect(refetchOne).not.toHaveBeenCalled();
    fireEvent.click(screen.getAllByRole('button', { name: 'Cancel' })[0]);
    expect(screen.getByRole('button', { name: 'Add release notes' })).toBeInTheDocument();
  });

  it('is not offered for a push to testers, which sends no notes', () => {
    open({ kind: 'build', buildId: 'b1', target: 'PLAY_INTERNAL' }, { target: 'PLAY_INTERNAL', production: false });
    expect(screen.queryByTestId('release-notes-edit')).not.toBeInTheDocument();
  });
});

describe('releaseNotesSchema', () => {
  const schema = releaseNotesSchema({ required: 'required', tooLong: 'long' });

  it('trims the notes and holds them to the store limit', () => {
    expect(schema.parse({ whats_new: ' a ' })).toEqual({ whats_new: 'a' });
    expect(schema.safeParse({ whats_new: 'x'.repeat(RELEASE_NOTES_MAX) }).success).toBe(true);
    expect(schema.safeParse({ whats_new: 'x'.repeat(RELEASE_NOTES_MAX + 1) }).error?.issues[0].message).toBe('long');
    expect(schema.safeParse({ whats_new: '' }).error?.issues[0].message).toBe('required');
  });
});
