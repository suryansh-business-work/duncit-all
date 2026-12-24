import { describe, expect, it } from 'vitest';
import { fireEvent, screen, waitFor } from '@testing-library/react';
import PlaylistPage from '../../../src/pages/portal/PlaylistPage';
import { cardRow } from '../helpers/fixtures';
import { renderScreen, staffPage } from '../helpers/render';
import { withUploadProbe } from '../helpers/uploadProbe';

const ROWS = [cardRow('a', { playlist: 'Calling basics' }), cardRow('b', { playlist: 'Follow ups' })];
const mount = (slug: string) => renderScreen(<PlaylistPage portal="crm" slug={slug} />, { StaffLearningCards: staffPage(ROWS) }, `/p/crm/list/${slug}`);

describe('Playlist page', () => {
  it('shows one playlist with its videos in order and a way back to the console', async () => {
    mount('calling-basics');

    expect(await screen.findByRole('heading', { level: 1, name: 'Calling basics' })).toBeTruthy();
    expect(screen.getByTestId('video-card-a')).toBeTruthy();
    expect(screen.queryByTestId('video-card-b')).toBeNull();
    expect(screen.queryByRole('link', { name: 'Open playlist' })).toBeNull();
    expect(screen.getByRole('link', { name: 'Back to CRM training' }).getAttribute('href')).toBe('/p/crm');
  });

  it('says so when the playlist is not in this console', async () => {
    mount('nope');

    expect(await screen.findByText('This playlist was not found, or it has no videos for you.')).toBeTruthy();
  });

  it('switches the playlist to the other language', async () => {
    mount('calling-basics');
    await screen.findByTestId('video-card-a');

    fireEvent.click(screen.getByRole('button', { name: 'Hindi' }));

    expect(localStorage.getItem('learning.language')).toBe('hi');
  });
});

describe('Playlist page: Add upload defaults', () => {
  const mountWithProbe = (slug: string) =>
    renderScreen(withUploadProbe(<PlaylistPage portal="crm" slug={slug} />), { StaffLearningCards: staffPage(ROWS) }, `/p/crm/list/${slug}`);
  const defaults = () => screen.getByTestId('upload-defaults').textContent;

  it('files a new upload under this console and the playlist the page shows', async () => {
    mountWithProbe('calling-basics');

    await waitFor(() => expect(defaults()).toBe('{"portal":"crm","playlist":"Calling basics"}'));
  });

  it('files it under the console alone when the playlist is not found', async () => {
    mountWithProbe('nope');
    await screen.findByText('This playlist was not found, or it has no videos for you.');

    expect(defaults()).toBe('{"portal":"crm"}');
  });

  it('forgets the page when it goes away', async () => {
    const view = mountWithProbe('calling-basics');
    await waitFor(() => expect(defaults()).toContain('Calling basics'));

    view.unmount();

    expect(screen.queryByTestId('upload-defaults')).toBeNull();
  });
});
