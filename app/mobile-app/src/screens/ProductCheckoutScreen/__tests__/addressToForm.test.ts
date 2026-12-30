import { addressToForm, type CheckoutAddress } from '../addressToForm';

const picked = (over: Partial<CheckoutAddress> = {}) =>
  ({
    name: 'Ravi Kumar',
    phone: '9000000000',
    line1: '12 MG Road',
    line2: '',
    landmark: '',
    city: 'Pune',
    state: 'Maharashtra',
    pincode: '411001',
    country: 'India',
    ...over,
  }) as CheckoutAddress;

describe('addressToForm', () => {
  it('gives the courier the number saved on the picked address', () => {
    expect(addressToForm(picked(), { delivery_phone: '9111111111' }).delivery_phone).toBe(
      '9000000000',
    );
  });

  it('keeps the number already on the form when the address holds none', () => {
    const form = addressToForm(picked({ phone: '', name: '' }), {
      delivery_phone: '9111111111',
      full_name: 'Riya Sharma',
    });
    expect(form.delivery_phone).toBe('9111111111');
    expect(form.full_name).toBe('Riya Sharma');
  });
});
