import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, screen, waitFor } from '@testing-library/react';
import ReorderDialog from '../../../../src/pages/uploads/ReorderDialog';
import { renderScreen, sentNamed, STAY_PENDING, type ScriptedAnswer, type SentOperation } from '../../helpers/render';
import { videoRow, videosPage } from '../../helpers/uploadsKit';

const h = vi.hoisted(() => ({ notifySuccess: vi.fn(), notifyError: vi.fn() }));
vi.mock('@duncit/dialogs', async (importOriginal) => ({ ...(await importOriginal<typeof import('@duncit/dialogs')>()), notifySuccess: h.notifySuccess, notifyError: h.notifyError }));

const CRM = [
  videoRow('a', { playlist: 'Basics' }),
  videoRow('b', { playlist: 'Basics', language: 'hi' }),
  videoRow('c', { playlist: 'Advanced' }),
];
const SAVED = { reorderLearningPlaylist: true };

const onClose = vi.fn();
const onSaved = vi.fn();

function mount(answers: Record<string, ScriptedAnswer>, initialPortal: string | null = 'crm') {
  const sent: SentOperation[] = [];
  renderScreen(<ReorderDialog open onClose={onClose} onSaved={onSaved} initialPortal={initialPortal} />, answers, '/', sent);
  return sent;
}

const choose = (label: string, option: string) => {
  fireEvent.mouseDown(screen.getByRole('combobox', { name: label }));
  fireEvent.click(screen.getByRole('option', { name: option }));
};

beforeEach(() => {
  vi.clearAllMocks();
});

describe('ordering a playlist', () => {
  it('asks for a console and a playlist before anything can be ordered', () => {
    mount({}, null);
    expect(screen.getByRole('dialog', { name: 'Reorder a playlist' })).toBeInTheDocument();
    expect(screen.getByText('Move a video up or down, then save the order.')).toBeInTheDocument();
    expect(screen.getByText('Pick a console and a playlist.')).toBeInTheDocument();
    expect(screen.getByRole('combobox', { name: 'Playlist' })).toHaveAttribute('aria-disabled', 'true');
    expect(screen.getByRole('button', { name: 'Save order' })).toBeDisabled();
  });

  it('shows the playlist of the console it was opened for, in order, and saves a moved video', async () => {
    const sent = mount({ LearningPortalVideos: videosPage(CRM), LearningPlaylistReorder: SAVED });
    await waitFor(() => expect(screen.getByRole('combobox', { name: 'Playlist' })).not.toHaveAttribute('aria-disabled', 'true'));
    choose('Playlist', 'Basics');
    expect(screen.getByRole('button', { name: 'Move Video a down' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Move Video b down' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Move Video c down' })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Save order' })).toBeDisabled();

    fireEvent.click(screen.getByRole('button', { name: 'Move Video a down' }));
    fireEvent.click(screen.getByRole('button', { name: 'Save order' }));

    await waitFor(() => expect(onClose).toHaveBeenCalledTimes(1));
    expect(sentNamed(sent, 'LearningPlaylistReorder')[0].variables).toEqual({ portal: 'crm', playlist: 'Basics', ids: ['b', 'a'] });
    expect(onSaved).toHaveBeenCalledTimes(1);
    expect(h.notifySuccess).toHaveBeenCalledWith('Playlist order saved');
  });

  it('reads the videos of the console that is picked', async () => {
    const sent = mount({ LearningPortalVideos: videosPage(CRM) }, null);
    choose('Console', 'Finance');
    await waitFor(() => expect(sentNamed(sent, 'LearningPortalVideos')[0]?.variables.portal).toBe('finance'));
  });

  it('keeps the dialog open and says so when the order cannot be saved', async () => {
    mount({ LearningPortalVideos: videosPage(CRM), LearningPlaylistReorder: new Error('boom') });
    await waitFor(() => expect(screen.getByRole('combobox', { name: 'Playlist' })).not.toHaveAttribute('aria-disabled', 'true'));
    choose('Playlist', 'Basics');
    fireEvent.click(screen.getByRole('button', { name: 'Move Video b up' }));
    fireEvent.click(screen.getByRole('button', { name: 'Save order' }));
    await waitFor(() => expect(h.notifyError).toHaveBeenCalledWith("We couldn't save the order."));
    expect(onClose).not.toHaveBeenCalled();
    expect(onSaved).not.toHaveBeenCalled();
  });

  it('closes without saving from Close', () => {
    mount({}, null);
    fireEvent.click(screen.getByRole('button', { name: 'Close' }));
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});

describe('what the dialog says while it cannot show a list', () => {
  it('shows progress while the console\'s videos load', () => {
    mount({ LearningPortalVideos: STAY_PENDING });
    expect(screen.getByRole('status', { name: 'Loading the playlist' })).toBeInTheDocument();
  });

  it('says a console has no playlists yet when none of its videos is filed in one', async () => {
    mount({ LearningPortalVideos: videosPage([videoRow('a', { playlist: null })]) });
    expect(await screen.findByText('This console has no playlists yet.')).toBeInTheDocument();
  });

  it('refuses to order a console that has more videos than one page, and says why', async () => {
    mount({ LearningPortalVideos: videosPage(CRM, 150), LearningPlaylistReorder: SAVED });
    await waitFor(() => expect(screen.getByRole('combobox', { name: 'Playlist' })).not.toHaveAttribute('aria-disabled', 'true'));
    choose('Playlist', 'Basics');
    expect(screen.getByText(/more than 100 videos/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Save order' })).toBeDisabled();
  });

  it('says the videos could not be loaded and tries again from the button', async () => {
    let calls = 0;
    const sent = mount({
      LearningPortalVideos: () => {
        calls += 1;
        return calls === 1 ? new Error('down') : videosPage(CRM);
      },
    });
    expect(await screen.findByText("We couldn't load this playlist.")).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    await waitFor(() => expect(screen.queryByText("We couldn't load this playlist.")).not.toBeInTheDocument());
    expect(sentNamed(sent, 'LearningPortalVideos').length).toBeGreaterThanOrEqual(2);
  });
});
