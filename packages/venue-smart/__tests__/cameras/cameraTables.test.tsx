import { describe, expect, it } from 'vitest';
import { fireEvent, screen, within } from '@testing-library/react';
import { VENUE_SMART_FLAGS } from '@duncit/utils';
import { FLOOR_FLAGS, sentAs, serverError, type ScriptedResult, type SentOperation } from '../common/floor';
import { cameraAnswer, mountCamera as mount, zoneTables } from './cameraFixtures';

describe('One camera: a tables camera', () => {
  const tablesCamera = () => cameraAnswer({ purpose: 'TABLES', kind: 'PHONE', network: null, processor_device_id: null, capture_device_id: 'd-5' });

  it('says tables are switched off, and asks for none, while Tables is off', async () => {
    const sent: SentOperation[] = [];
    mount({ sent, flags: FLOOR_FLAGS.filter((flag) => flag !== VENUE_SMART_FLAGS.TABLES), answers: { VenueSmartCamera: tablesCamera() } });
    expect(await screen.findByTestId('camera-zones-off')).toHaveTextContent('Tables are switched off');
    expect(sentAs(sent, 'VenueSmartZoneTables')).toHaveLength(0);
  });

  it('sends the owner to Tables when the venue has none yet', async () => {
    const host = mount({ answers: { VenueSmartCamera: tablesCamera(), VenueSmartZoneTables: zoneTables([]) } });
    const none = await screen.findByTestId('camera-zones-no-tables');
    expect(none).toHaveTextContent('Add your tables first');
    fireEvent.click(within(none).getByRole('button', { name: 'Tables' }));
    expect(host.onNavigate).toHaveBeenCalledWith({ to: 'tables' });
  });

  it('shows a failed tables read with Try again', async () => {
    let answer: ScriptedResult = serverError('INTERNAL', 'Tables are down');
    mount({ answers: { VenueSmartCamera: tablesCamera(), VenueSmartZoneTables: () => answer } });
    const alert = await screen.findByTestId('camera-zone-tables-error');
    expect(alert).toHaveTextContent('Tables are down');
    answer = zoneTables();
    fireEvent.click(within(alert).getByRole('button', { name: 'Try again' }));
    expect(await screen.findByTestId('camera-zones')).toBeInTheDocument();
  });
});
