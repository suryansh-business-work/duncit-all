import { distinctContacts } from '../../strategic.completion';

const contact = (phone: string, email: string, name = 'Meera') => ({ name, role: 'Host', phone, email, whatsapp: '', whatsapp_verified: false });

describe('distinctContacts', () => {
  it('drops the account row that repeats the onboarding form in other words', () => {
    const given = contact('98111 00001', 'Meera@Clay.in');
    expect(distinctContacts([given, contact('+919811100001', 'meera@clay.in ', 'Meera Rao')])).toEqual([given]);
  });

  it('keeps a row that adds a new phone or email, and drops an empty one', () => {
    const rows = [contact('9811100001', ''), contact('9811100001', 'meera@clay.in'), contact('', ''), contact('9811100002', 'meera@clay.in')];
    expect(distinctContacts(rows)).toEqual([rows[0], rows[1], rows[3]]);
  });
});
