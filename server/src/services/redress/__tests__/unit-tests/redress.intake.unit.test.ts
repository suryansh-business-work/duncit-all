import { cappedText, cleanComplaint, cleanOfficer, requiredEmail, requiredPhone, requiredText, trimmed } from '../../redress.intake';
import { acknowledgeDueAt, redressDueAt } from '../../redress.clock';
import { cleanLegalEntity, legalEntityOut } from '../../legalEntity';

const complaint = {
  name: ' Aarav ',
  email: ' Aarav@Example.test ',
  phone: '+91 98765 43210',
  subject: 'Late parcel',
  description: 'It never came.',
};

const entity = {
  legal_name: 'Sample Pets',
  registered_address: '1 Test Road, Lucknow',
  support_email: 'HELP@sample.test',
  support_phone: '9876543210',
};

describe('complaint intake', () => {
  it('trims what was typed and lower-cases the email', () => {
    expect(cleanComplaint(complaint)).toEqual({
      name: 'Aarav',
      email: 'aarav@example.test',
      phone: '+91 98765 43210',
      subject: 'Late parcel',
      description: 'It never came.',
    });
    expect(trimmed(42)).toBe('');
  });

  it.each([
    ['name', '', 'Name is required'],
    ['subject', ' ', 'Subject is required'],
    ['description', '', 'Please describe your grievance'],
    ['email', '', 'Email is required'],
    ['email', 'not-an-email', 'Enter a valid email address'],
    ['phone', '', 'Phone is required'],
    ['subject', 'x'.repeat(201), 'Subject is too long'],
    ['description', 'x'.repeat(5001), 'Description is too long'],
  ])('refuses a bad %s and names it', (field, value, message) => {
    expect(() => cleanComplaint({ ...complaint, [field]: value })).toThrow(message);
  });

  it.each(['123456', '1234567890123456', 'call me on 98765'])('refuses the phone number %s', (phone) => {
    expect(() => requiredPhone(phone)).toThrow('Enter a valid phone number');
  });

  it('refuses an over-long email before matching it', () => {
    expect(() => requiredEmail(`${'a'.repeat(250)}@b.test`)).toThrow('Email is too long');
  });

  it('answers BAD_USER_INPUT, so the form shows it', () => {
    expect.assertions(1);
    try {
      requiredText('Name', undefined, 10);
    } catch (error) {
      expect((error as { extensions: { code: string } }).extensions.code).toBe('BAD_USER_INPUT');
    }
  });

  it('lets an optional field be blank but not too long', () => {
    expect(cappedText('Address', undefined, 5)).toBe('');
    expect(() => cappedText('Address', '123456', 5)).toThrow('Address is too long');
  });

  it('never publishes a half-filled officer', () => {
    expect(() => cleanOfficer({ name: 'Priya' })).toThrow('Email is required');
    expect(cleanOfficer({ name: 'Priya', email: 'p@x.test', phone: '9876543210' })).toMatchObject({ designation: '', address: '' });
  });
});

describe('the legal clock', () => {
  it('allows 48 hours to acknowledge and the desk limit to decide', () => {
    const at = new Date('2027-01-01T10:00:00Z');
    expect(acknowledgeDueAt(at).toISOString()).toBe('2027-01-03T10:00:00.000Z');
    expect(redressDueAt(at, 28).toISOString()).toBe('2027-01-29T10:00:00.000Z');
  });
});

describe('published business details', () => {
  it('keeps optional details blank instead of guessing them', () => {
    expect(cleanLegalEntity(entity)).toEqual({
      legal_name: 'Sample Pets',
      entity_type: '',
      registration_no: '',
      gstin: '',
      registered_address: '1 Test Road, Lucknow',
      business_address: '',
      support_email: 'help@sample.test',
      support_phone: '9876543210',
    });
  });

  it('refuses a GSTIN that is not one, and a missing legal name or address', () => {
    expect(() => cleanLegalEntity({ ...entity, gstin: 'ABC123' })).toThrow('Enter a valid 15-character GSTIN');
    expect(() => cleanLegalEntity({ ...entity, legal_name: '' })).toThrow('Legal name is required');
    expect(() => cleanLegalEntity({ ...entity, registered_address: '' })).toThrow('Registered address is required');
  });

  it('reads blank until something is saved', () => {
    expect(legalEntityOut(null)).toEqual({
      legal_name: '',
      entity_type: '',
      registration_no: '',
      gstin: '',
      registered_address: '',
      business_address: '',
      support_email: '',
      support_phone: '',
      updated_at: null,
    });
  });
});
