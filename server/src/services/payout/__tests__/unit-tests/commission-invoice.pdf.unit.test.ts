import { capturePdfText } from '@test/pdf-text';
import { generateCommissionInvoicePdf, type CommissionInvoiceData } from '../../commission-invoice.pdf';

const data = (over: Partial<CommissionInvoiceData['invoice']> = {}): CommissionInvoiceData => ({
  invoice: {
    invoice_no: 'DUN/2627/000007',
    issued_at: new Date('2027-01-02T06:00:00Z'),
    supplier: { name: 'Duncit Private Limited', address: 'Mumbai', gstin: '27AAAAA0000A1Z5' },
    recipient: { name: 'Acme Toys LLP', address: 'Pune', gstin: '' },
    sac: '998599',
    gst_pct: 18,
    place_of_supply: '27',
    total_amount: 118,
    taxable_amount: 100,
    gst_amount: 18,
    gst_on_top_amount: 0,
    ...over,
  },
  pod_title: 'Dog Park Pod',
  release_id: 'rel_1',
  currency_symbol: '$',
});

const textsOf = async (input: CommissionInvoiceData) =>
  (await capturePdfText(() => generateCommissionInvoicePdf(input))).map((entry) => entry.text);

describe('generateCommissionInvoicePdf', () => {
  it('prints the recorded amounts, the parties and what was billed', async () => {
    const texts = await textsOf(data());

    expect(texts).toEqual(
      expect.arrayContaining([
        'TAX INVOICE',
        'DUN/2627/000007',
        '998599',
        'Maharashtra (27)',
        '$100.00',
        '$9.00',
        '$118.00',
      ])
    );
    expect(texts.some((text) => text.includes('State: Maharashtra (27)'))).toBe(true);
    expect(texts.some((text) => text.includes('Dog Park Pod · Payout rel_1'))).toBe(true);
    expect(texts.some((text) => text.startsWith('All amounts are in'))).toBe(false);
  });

  it('leaves the state and place of supply blank when neither can be read', async () => {
    const texts = await textsOf(data({ supplier: { name: 'Duncit', address: '', gstin: '' }, place_of_supply: '' }));

    expect(texts.some((text) => text.startsWith('State:'))).toBe(false);
    expect(texts.some((text) => text.includes('Maharashtra'))).toBe(false);
    expect(texts.some((text) => text.includes('Email:'))).toBe(false);
  });
});
