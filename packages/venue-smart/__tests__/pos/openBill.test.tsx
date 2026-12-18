import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, fireEvent, screen, waitFor } from '@testing-library/react';
import { deskServer, mountDesk } from './deskServer';
import { order, sentAs } from './posFixtures';

afterEach(() => {
  cleanup();
});

describe('The counter opened on a bill (a table’s View order)', () => {
  it('puts that bill on the desk without ringing anything up, and New bill leaves it', async () => {
    const server = deskServer(order());
    mountDesk(server, { openBillId: 'o-9' });
    expect(await screen.findByTestId('pos-bill')).toBeTruthy();
    expect(sentAs(server.sent, 'WebPosOrder')[0]).toEqual({ id: 'o-9' });
    expect(sentAs(server.sent, 'WebPosCreateOrder')).toHaveLength(0);
    fireEvent.click(screen.getByTestId('pos-new-bill-button'));
    await waitFor(() => expect(screen.queryByTestId('pos-bill')).toBeNull());
  });

  it('starts on an empty desk when the host names no bill', async () => {
    const server = deskServer(order());
    mountDesk(server, { openBillId: null });
    await screen.findByTestId('pos-dish-d-chai');
    expect(screen.queryByTestId('pos-bill')).toBeNull();
    expect(sentAs(server.sent, 'WebPosOrder')).toHaveLength(0);
  });
});
