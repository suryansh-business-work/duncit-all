import { describe, expect, it } from 'vitest';
import verificationDemos from '../src/demos/verification';

/** The verification demos the Tech portal's Package Documentation runs: what the KYC one says for its mock and for an edited one. */

type Answer = Record<string, unknown>;
const demos = verificationDemos.demos as unknown as { id: string; mock: unknown; compute: (mock: unknown) => Answer }[];
const kyc = demos.find((demo) => demo.id === 'kyc');
if (!kyc) throw new Error('the kyc demo is missing');
const baseMock = kyc.mock as { bank: Record<string, string>; row: Record<string, unknown> };

describe('verification demos — kyc', () => {
  it('accepts the sample numbers and shows what each form sends', () => {
    const answer = kyc.compute(kyc.mock);
    expect(answer.Aadhaar).toBe('accepted');
    expect(answer['Aadhaar sent as']).toBe('499118665246');
    expect(answer.PAN).toBe('accepted');
    expect(answer['PAN sent as']).toBe('ABCDE1234F');
    expect(answer.Bank).toBe('accepted');
    expect(answer['Sent to submitBankVerification']).toEqual({
      payout_method: 'IMPS',
      account_holder_name: 'Asha Rao',
      account_number: '123456789012',
      ifsc_code: 'HDFC0001234',
    });
    expect(answer['Account on file']).toBe('IMPS · ••••9012 · HDFC0001234');
    expect(answer['Note under the chip']).toBe('Confirmed by your bank.');
    expect(answer['Daily checks used up']).toBe(false);
  });

  it('names each refusal by field when the numbers are wrong', () => {
    const answer = kyc.compute({
      ...baseMock,
      aadhaar: '2341 2341 2345',
      pan: 'ABCD',
      bank: { ...baseMock.bank, payout_method: 'UPI', upi_id: '' },
    });
    expect(answer.Aadhaar).toEqual(['value: Enter the 12-digit Aadhaar number exactly as printed on the card']);
    expect(answer.PAN).toEqual(['value: Enter the 10-character PAN, such as ABCDE1234F']);
    expect(answer.Bank).toEqual(['upi_id: Enter your UPI ID']);
  });

  it('has no note for a failed row and stops once the daily checks are used up', () => {
    const answer = kyc.compute({ ...baseMock, row: { ...baseMock.row, status: 'REJECTED', bank_attempts_left: 0 } });
    expect(answer['Note under the chip']).toBeNull();
    expect(answer['Daily checks used up']).toBe(true);
  });
});

describe('verification demos — roster', () => {
  const roster = demos.find((demo) => demo.id === 'roster');
  if (!roster) throw new Error('the roster demo is missing');
  const mock = roster.mock as { items: Record<string, unknown>[]; options: Record<string, boolean> };

  it('sends the PAN to review while no vendor checks it, and verifies it at once when one does', () => {
    expect(roster.compute(mock)['PAN card asks for']).toBe('Submit for review');
    expect(roster.compute({ ...mock, options: { ...mock.options, pan_auto_check: true } })['PAN card asks for']).toBe('Verify PAN');
  });

  it('prints the vendor note only on a row a vendor looked at', () => {
    const items = mock.items.map((item) =>
      item.type === 'PAN' ? { ...item, status: 'PENDING', vendor_check: { state: 'MISMATCH', registered_name: 'A RAO' } } : item,
    );
    const rows = roster.compute({ ...mock, items })['Row state'] as { type: string; vendorNote: string | null }[];
    expect(rows.find((row) => row.type === 'PAN')?.vendorNote).toBe('The official record has a different name. Our team will review it.');
    expect(rows.find((row) => row.type === 'IDENTITY')?.vendorNote).toBeNull();
  });
});
