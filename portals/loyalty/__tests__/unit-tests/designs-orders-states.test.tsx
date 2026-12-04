/**
 * Gift Card Designs and Orders — the record-page states and blanks the main
 * suites do not reach: a design opened without an id, a failed read and its
 * retry, closing the stock dialog, a create answered without an id, and the
 * dashes an order shows for what it never recorded.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { GraphQLError } from 'graphql';
import { DesignEditorPage } from '../../src/pages/gift-cards/designs';
import { GiftCardOrderDetailPage } from '../../src/pages/gift-cards/orders';
import OrderFactsSection from '../../src/pages/gift-cards/orders/detail/OrderFactsSection';
import ShipmentSection from '../../src/pages/gift-cards/orders/detail/ShipmentSection';
import { notifySuccess } from './mocks/dialogs';
import { resetUserContext, userContextControls } from './mocks/user-context';
import { renderWithProviders } from '../testkit';
import {
  BACK,
  FRONT,
  createDesignMock,
  designCategoriesMock,
  designMock,
  makeDesign,
  makeOrder,
  orderAdminMock,
  orderCurrencyMock,
} from '../mocks/gift-card-order.mock';

vi.mock('@duncit/media-picker', () => ({
  MediaPickerField: ({ label, value, onChange }: any) => (
    <input aria-label={label} value={value} onChange={(e) => onChange(e.target.value)} />
  ),
}));

beforeEach(() => {
  resetUserContext();
  userContextControls.user = { roles: ['LOYALTY_MANAGER'] };
  vi.mocked(notifySuccess).mockClear();
});

const fact = (label: string) =>
  screen.getAllByTestId('info-row').find((row) => row.firstChild?.textContent === label) as HTMLElement;

const failedRead = (request: unknown) => ({ request, result: { errors: [new GraphQLError('read failed')] } });

describe('DesignEditorPage states', () => {
  it('opens the new-design form when the route carries no id', () => {
    renderWithProviders(<DesignEditorPage />, { mocks: [designCategoriesMock()], path: '/gift-cards/designs/add', entry: '/gift-cards/designs/add' });
    expect(screen.getByText('New gift card design')).toBeInTheDocument();
  });

  it('offers a retry when the design cannot be read, and shows it once it answers', async () => {
    const design = makeDesign({ id: 'des-7', name: 'Monsoon' });
    renderWithProviders(<DesignEditorPage />, {
      mocks: [designCategoriesMock(), failedRead(designMock(design).request), designMock(design)],
      path: '/gift-cards/designs/:id',
      entry: '/gift-cards/designs/des-7',
    });
    expect(await screen.findByText('This could not be loaded. Please try again.')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(await screen.findByRole('heading', { name: 'Monsoon' })).toBeInTheDocument();
  });

  it('closes the stock dialog on cancel without changing the stock', async () => {
    const design = makeDesign({ id: 'des-8', is_default: false, physical_stock: 12 });
    renderWithProviders(<DesignEditorPage />, {
      mocks: [designCategoriesMock(), designMock(design)],
      path: '/gift-cards/designs/:id',
      entry: '/gift-cards/designs/des-8',
    });
    fireEvent.click(await screen.findByTestId('design-adjust-stock'));
    const dialog = screen.getByTestId('stock-adjust-form').closest('[role="dialog"]') as HTMLElement;
    fireEvent.click(within(dialog).getByRole('button', { name: 'Cancel' }));
    await waitFor(() => expect(screen.queryByTestId('stock-adjust-form')).toBeNull());
    expect(notifySuccess).not.toHaveBeenCalled();
  });

  it('stays on the new-design form when the created design comes back without an id', async () => {
    const input = { name: 'Festive', category: '', front_image_url: FRONT, back_image_url: BACK, sort_order: 0 };
    renderWithProviders(<DesignEditorPage />, {
      mocks: [designCategoriesMock(), createDesignMock(input, makeDesign({ ...input, id: '', is_default: false }))],
      path: '/gift-cards/designs/:id',
      entry: '/gift-cards/designs/new',
    });
    fireEvent.change(screen.getByTestId('design-name').querySelector('input') as HTMLInputElement, {
      target: { value: 'Festive' },
    });
    fireEvent.change(screen.getByLabelText('Front of the card'), { target: { value: FRONT } });
    fireEvent.change(screen.getByLabelText('Back of the card'), { target: { value: BACK } });
    fireEvent.click(screen.getByTestId('design-save'));
    await waitFor(() => expect(notifySuccess).toHaveBeenCalledWith('Design added'));
    expect(screen.getByText('New gift card design')).toBeInTheDocument();
    expect(screen.queryByText('The design could not be saved. Please try again.')).not.toBeInTheDocument();
  });
});

describe('GiftCardOrderDetailPage states', () => {
  it('treats a missing id as a missing record', () => {
    renderWithProviders(<GiftCardOrderDetailPage />, { path: '/', entry: '/' });
    expect(screen.getByText('This record does not exist, or it was removed.')).toBeInTheDocument();
  });

  it('offers a retry when the order cannot be read, and shows it once it answers', async () => {
    const order = makeOrder();
    renderWithProviders(<GiftCardOrderDetailPage />, {
      mocks: [failedRead(orderAdminMock(order).request), orderAdminMock(order), orderCurrencyMock()],
      path: '/gift-cards/orders/:id',
      entry: '/gift-cards/orders/ord-1',
    });
    expect(await screen.findByText('This could not be loaded. Please try again.')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(await screen.findByRole('heading', { name: 'Order GC-ABCDEFGH23' })).toBeInTheDocument();
  });
});

describe('Order sections with blanks', () => {
  it('dashes the design and the recipient an order never named', () => {
    renderWithProviders(<OrderFactsSection order={makeOrder({ design_name: '', recipient_name: '', recipient_email: '' })} />);
    expect(fact('Design')).toHaveTextContent('—');
    expect(fact('For')).toHaveTextContent('—');
    expect(fact('Message')).toHaveTextContent('Happy birthday!');
  });

  it('dashes where a printed order goes when it has no address yet', () => {
    renderWithProviders(<ShipmentSection order={makeOrder({ shipping_address: null })} />);
    expect(fact('Deliver to')).toHaveTextContent('—');
    expect(fact('Address')).toHaveTextContent('—');
    expect(fact('Courier')).toHaveTextContent('—');
  });
});
