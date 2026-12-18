/** The counter's menu: dish photos, and adding a dish by its scanned barcode. */
import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, fireEvent, screen, waitFor } from '@testing-library/react';
import { chai, coffee, m, order, q, register, serverError, soldOut } from './posFixtures';
import { deskServer, inputsOf, mountDesk, tapDish } from './deskServer';

afterEach(cleanup);

const scanning = () => {
  const { settings } = register() as { settings: Record<string, unknown> };
  return { WebPosRegisters: q({ venueRegisters: [register({ settings: { ...settings, barcode_scanner: true } })] }) };
};
const dishes = [
  { ...chai, barcode: '012345678905', image_url: 'https://img.test/chai.jpg' },
  { ...coffee, barcode: 'COFFEE-1' },
  { ...soldOut, barcode: 'SAMOSA-1' },
  { ...chai, id: 'd-water', name: 'Water', barcode: 'WATER-1', available: false },
];

/** A hardware scanner: types the code into the field and presses Enter. */
const scan = async (code: string) => {
  const box = (await screen.findByLabelText('Scan or type a barcode')) as HTMLInputElement;
  fireEvent.change(box, { target: { value: code } });
  fireEvent.submit(screen.getByTestId('barcode-form'));
  await waitFor(() => expect(box.value).toBe(''));
};
const said = (text: string) => waitFor(() => expect(screen.getByTestId('pos-scan-result').textContent).toBe(text));

describe('Dish photos', () => {
  it('shows the photo, and the plain mark when there is none or it does not load', async () => {
    mountDesk(deskServer(), { dishes });
    const photo = await screen.findByTestId('pos-dish-d-chai-photo');
    expect(photo.getAttribute('src')).toBe('https://img.test/chai.jpg');
    expect(photo.getAttribute('alt')).toBe('');
    expect(screen.queryByTestId('pos-dish-d-coffee-photo')).toBeNull();
    expect(screen.getByTestId('pos-dish-d-coffee').querySelector('svg')).toBeTruthy();
    fireEvent.error(photo);
    expect(screen.queryByTestId('pos-dish-d-chai-photo')).toBeNull();
    expect(screen.getByTestId('pos-dish-d-chai').querySelector('svg')).toBeTruthy();
  });
});

describe('Scanning a barcode', () => {
  it('is offered only on a register whose scanner is on', async () => {
    mountDesk(deskServer(), { dishes });
    await screen.findByTestId('pos-menu');
    expect(screen.queryByTestId('pos-scan')).toBeNull();
  });

  it('adds the dish with that barcode and says so, however the scanner spells a UPC', async () => {
    const server = deskServer();
    mountDesk(server, { dishes, extra: scanning() });
    await scan('0012345678905');
    await said('Masala chai added.');
    expect(inputsOf(server, 'WebPosCreateOrder')[0].lines).toEqual([{ dish_id: 'd-chai', qty: 1 }]);
  });

  it('keeps a second pack scanned while the first is saving, and puts both on one bill', async () => {
    const server = deskServer();
    let finish: (value: Record<string, unknown>) => void = () => undefined;
    const slow = new Promise<Record<string, unknown>>((resolve) => {
      finish = resolve;
    });
    mountDesk(server, { dishes, extra: { ...scanning(), WebPosCreateOrder: () => slow } });
    await scan('012345678905');
    await scan('012345678905');
    expect(inputsOf(server, 'WebPosUpdateLines')).toHaveLength(0);
    finish(m({ createVenuePosOrder: order() }));
    await waitFor(() => expect(inputsOf(server, 'WebPosUpdateLines')).toHaveLength(1));
    expect(server.sent.filter((op) => op.name === 'WebPosCreateOrder')).toHaveLength(1);
    expect(inputsOf(server, 'WebPosUpdateLines')[0]).toMatchObject({ order_id: 'o-1', lines: [{ line_id: 'l-1' }, { dish_id: 'd-chai', qty: 1 }] });
  });

  it('opens the choices of a dish that has them, as a tap does', async () => {
    const server = deskServer();
    mountDesk(server, { dishes, extra: scanning() });
    await scan('coffee-1');
    expect(await screen.findByText('Choose for Cold coffee')).toBeTruthy();
    expect(screen.getByTestId('pos-scan-result').textContent).toBe('');
    expect(inputsOf(server, 'WebPosCreateOrder')).toHaveLength(0);
  });

  it('says when no dish has the code, or the dish is sold out or switched off', async () => {
    const server = deskServer();
    mountDesk(server, { dishes, extra: scanning() });
    await scan('999');
    await said('No dish has the barcode 999. Add it in your food menu.');
    await scan('SAMOSA-1');
    await said('Samosa is sold out.');
    await scan('WATER-1');
    await said('Water is sold out.');
    expect(inputsOf(server, 'WebPosCreateOrder')).toHaveLength(0);
  });

  it('never says added when the server refused the dish', async () => {
    mountDesk(deskServer(), { dishes, extra: { ...scanning(), WebPosCreateOrder: serverError('INTERNAL', 'Try later') } });
    await scan('012345678905');
    expect(await screen.findByText('Try later')).toBeTruthy();
    expect(screen.getByTestId('pos-scan-result').textContent).toBe('');
    await tapDish('d-chai');
  });
});
