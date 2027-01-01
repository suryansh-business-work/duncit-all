import { invoiceSuppliers } from '../../payment.invoice';

/** A pet-store invoice names each seller beside the store, as their product pages stated them at checkout. */
describe('invoiceSuppliers for a pet-store order', () => {
  const order = (sellers: unknown[], channel = 'PET_STORE') => ({
    metadata: { store: { channel }, product_lines: sellers.map((seller) => ({ seller })) },
  });

  it('names each seller once, with the rest of what was stated as the address', () => {
    const stated = ['Paws Traders, 12 Vibhuti Khand, Lucknow', ' Tail Co\nHazratganj\n Lucknow ', 'Paws Traders, 12 Vibhuti Khand, Lucknow'];
    expect(invoiceSuppliers(order(stated))).toEqual([
      { label: 'Sold by', name: 'Paws Traders', detail: '12 Vibhuti Khand, Lucknow' },
      { label: 'Sold by', name: 'Tail Co', detail: 'Hazratganj, Lucknow' },
    ]);
  });

  it('names nobody for lines that state no seller', () => {
    expect(invoiceSuppliers(order(['', '  ', ' , , ', undefined, 42]))).toEqual([]);
    expect(invoiceSuppliers({ metadata: { store: { channel: 'PET_STORE' } } })).toEqual([]);
  });

  it('keeps the hosts and brands of a pod booking ahead of any seller', () => {
    const booking_terms = { host_names: ['Asha', 'Ravi'], suppliers: [{ brand_name: 'Drools', legal_name: '', address: 'Lucknow', gstin: '' }] };
    expect(invoiceSuppliers({ metadata: { booking_terms } })).toEqual([
      { label: 'Hosted by', name: 'Asha, Ravi', detail: '' },
      { label: 'Products supplied by', name: 'Drools', detail: 'Lucknow' },
    ]);
  });

  it('leaves a payment from outside the store alone', () => {
    expect(invoiceSuppliers(order(['Paws Traders'], 'POD_SHOP'))).toEqual([]);
    expect(invoiceSuppliers({ metadata: undefined as never })).toEqual([]);
  });
});
