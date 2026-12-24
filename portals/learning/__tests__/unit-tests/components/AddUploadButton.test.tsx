import type { ReactNode } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { fireEvent, screen, waitFor } from '@testing-library/react';
import { useQuery } from '@apollo/client/react';
import AddUploadButton from '../../../src/components/AddUploadButton';
import { UploadDefaultsProvider, useRegisterUploadDefaults } from '../../../src/layout/uploadDefaults';
import { STAFF_LEARNING_PORTALS } from '../../../src/lib/queries';
import { portalsAnswer, renderScreen, sentNamed, type SentOperation } from '../helpers/render';

vi.mock('../../../src/pages/uploads', () => ({
  VideoUploadDialog: (props: { open: boolean; onClose: () => void; defaults?: { portal?: string; playlist?: string }; onSaved?: () => void }) =>
    props.open ? (
      <div role="dialog" aria-label="Add a training video" data-portal={props.defaults?.portal ?? ''} data-playlist={props.defaults?.playlist ?? ''}>
        <button type="button" onClick={props.onSaved}>
          save
        </button>
        <button type="button" onClick={props.onClose}>
          close
        </button>
      </div>
    ) : null,
}));

function Page({ portal, playlist }: Readonly<{ portal?: string; playlist?: string }>) {
  useRegisterUploadDefaults(portal, playlist);
  return null;
}

/** A list on show, which the saved video must refresh. */
function Lists() {
  useQuery(STAFF_LEARNING_PORTALS);
  return null;
}

const PORTALS = portalsAnswer([{ portal: 'crm', label: 'CRM & Calling', count: 3 }]);
const mount = (page: ReactNode, route = '/p/crm', sent: SentOperation[] = []) =>
  renderScreen(
    <UploadDefaultsProvider>
      <Lists />
      {page}
      <AddUploadButton />
    </UploadDefaultsProvider>,
    { StaffLearningPortals: PORTALS },
    route,
    sent,
  );
const open = async () => {
  fireEvent.click(screen.getByRole('button', { name: 'Add upload' }));
  return screen.findByRole('dialog', { name: 'Add a training video' });
};

describe('Add upload button', () => {
  it('does not show the dialog until it is asked for', () => {
    mount(<Page portal="crm" />);

    expect(screen.getByRole('button', { name: 'Add upload' })).toBeTruthy();
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('opens the dialog filed under the console and the playlist of the page that is open', async () => {
    mount(<Page portal="crm" playlist="Calling basics" />, '/p/crm/list/calling-basics');

    const dialog = await open();

    expect(dialog.getAttribute('data-portal')).toBe('crm');
    expect(dialog.getAttribute('data-playlist')).toBe('Calling basics');
  });

  it('files under the console alone on a page that names no playlist', async () => {
    mount(<Page portal="finance" />, '/p/finance');

    const dialog = await open();

    expect(dialog.getAttribute('data-portal')).toBe('finance');
    expect(dialog.getAttribute('data-playlist')).toBe('');
  });

  it('opens with nothing filed on a page that is not about one console', async () => {
    mount(null, '/');

    const dialog = await open();

    expect(dialog.getAttribute('data-portal')).toBe('');
    expect(dialog.getAttribute('data-playlist')).toBe('');
  });

  it('closes the dialog and lets it open again', async () => {
    mount(<Page portal="crm" />);
    await open();

    fireEvent.click(screen.getByRole('button', { name: 'close' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());

    expect(await open()).toBeTruthy();
  });

  it('asks the lists on show again once the video is saved', async () => {
    const sent: SentOperation[] = [];
    mount(<Page portal="crm" />, '/p/crm', sent);
    await waitFor(() => expect(sentNamed(sent, 'StaffLearningPortals')).toHaveLength(1));
    await open();

    fireEvent.click(screen.getByRole('button', { name: 'save' }));

    await waitFor(() => expect(sentNamed(sent, 'StaffLearningPortals')).toHaveLength(2));
  });

  it('is not offered on the uploads page, which has its own button', () => {
    mount(<Page portal="crm" />, '/settings/uploads');

    expect(screen.queryByRole('button', { name: 'Add upload' })).toBeNull();
  });
});
