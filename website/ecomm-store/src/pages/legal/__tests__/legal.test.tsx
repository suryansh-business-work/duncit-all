// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { screen, waitFor, within } from '@testing-library/react';

import { openStore, setUpStoreApp, signInAs, type Answers } from '../../../__tests__/support/store-app';
import type { StoreComplaint, StoreLegalInfo, StoreOfficer } from '../../../graphql/legal';

setUpStoreApp();

const NO_OFFICER: StoreOfficer = { name: '', designation: '', email: '', phone: '', address: '' };
const BLANK: StoreLegalInfo = { legal_name: '', entity_type: '', registration_no: '', gstin: '', registered_address: '', business_address: '', support_email: '', support_phone: '', officer: NO_OFFICER, dark_pattern_audit: { audited_on: '', certified_by: '', current: false } };

const legalInfo = (over: Partial<StoreLegalInfo> = {}): Answers => {
  const info = { ...BLANK, ...over };
  return { EcommStoreLegalInfo: { storeLegalInfo: { ...info, officer: { ...info.officer, __typename: 'StoreGrievanceOfficer' }, dark_pattern_audit: { ...info.dark_pattern_audit, __typename: 'StoreDarkPatternAudit' }, __typename: 'StoreLegalInfo' } } };
};

const complaint = (over: Partial<StoreComplaint> = {}) => ({
  grievance_no: 'SGR-000007',
  subject: 'Torn food bag',
  status: 'RECEIVED',
  resolution: '',
  created_at: '2026-12-20T06:00:00.000Z',
  redress_due_at: '2027-01-17T06:00:00.000Z',
  __typename: 'StoreGrievanceTrack',
  ...over,
});

const section = async (id: string) => within(await screen.findByTestId(id));

describe('/legal', () => {
  it('names the business and the store’s officer, and leaves out what nobody filled in', async () => {
    await openStore('/legal', legalInfo({
      legal_name: 'Example Pet Supplies',
      registered_address: '1 Test Road',
      support_email: 'help@store.test',
      officer: { ...NO_OFFICER, name: 'Test Officer', phone: '+91 9000000001' },
    }));
    const business = await section('legal-business');
    expect(business.getAllByRole('term').map((el) => el.textContent)).toEqual(['Legal name', 'Registered address', 'Email']);
    expect(business.getByRole('link', { name: 'help@store.test' }).getAttribute('href')).toBe('mailto:help@store.test');
    const officer = await section('legal-officer');
    expect(officer.getAllByRole('definition').map((el) => el.textContent)).toEqual(['Test Officer', '+91 9000000001']);
    const helpline = await section('legal-helpline');
    expect(helpline.getByRole('link', { name: '1915' }).getAttribute('href')).toBe('tel:1915');
  });

  it('says plainly that the details are missing, and still leads to the complaint form and policies', async () => {
    const { user, at } = await openStore('/legal', legalInfo());
    expect((await section('legal-business')).getByText(/business details are being updated/)).toBeTruthy();
    expect((await section('legal-officer')).getByText(/officer’s details are being updated/)).toBeTruthy();
    expect((await section('legal-policies')).getAllByRole('link').map((a) => a.getAttribute('href'))).toEqual(['/pages/shipping', '/pages/returns', '/pages/terms']);
    await user.click((await section('legal-complain')).getByRole('link', { name: 'Raise a complaint' }));
    await screen.findByRole('heading', { level: 1, name: 'Complaints & disputes' });
    expect(at()).toBe('/grievance');
  });

  it('shows a current dark-pattern certificate on the page and points to it from the footer', async () => {
    await openStore('/legal', legalInfo({ dark_pattern_audit: { audited_on: '2027-01-01', certified_by: 'Test Person, Director', current: true } }));
    const certificate = await section('legal-audit');
    expect(certificate.getByText(/was audited for dark patterns on .*2027.*found free of them/)).toBeTruthy();
    expect(certificate.getByText('Certified by Test Person, Director')).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Dark-pattern self-audit certificate' }).getAttribute('href')).toBe('/legal');
  });

  it('shows no certificate once the audit is a year old', async () => {
    await openStore('/legal', legalInfo({ dark_pattern_audit: { audited_on: '2025-01-01', certified_by: 'Test Person', current: false } }));
    await section('legal-business');
    expect(screen.queryByTestId('legal-audit')).toBeNull();
    expect(screen.queryByRole('link', { name: 'Dark-pattern self-audit certificate' })).toBeNull();
  });

  it('keeps the complaint link when the details cannot load', async () => {
    await openStore('/legal', { EcommStoreLegalInfo: () => { throw new Error('Details are late'); } });
    expect(await screen.findByText('Details are late')).toBeTruthy();
    expect(screen.queryByTestId('legal-business')).toBeNull();
    expect((await section('legal-complain')).getByRole('link', { name: 'Raise a complaint' })).toBeTruthy();
  });
});

describe('/grievance: raising a complaint', () => {
  const submitted = { storeSubmitGrievance: complaint() };

  it('takes a guest’s complaint with the human check, about the order in the link', async () => {
    const { user, asked } = await openStore('/grievance?order=EC-42', { ...legalInfo(), EcommStoreSubmitComplaint: submitted });
    const form = await section('complaint-form');
    expect(screen.queryByTestId('my-complaints')).toBeNull();
    await user.click(form.getByRole('button', { name: 'Send complaint' }));
    expect(await form.findByText('Tell us what happened')).toBeTruthy();
    expect(form.getByText('Type the code shown in the picture')).toBeTruthy();
    expect(asked('EcommStoreSubmitComplaint')).toHaveLength(0);

    await user.click(form.getByRole('combobox'));
    await user.click(await screen.findByRole('option', { name: 'Damaged or wrong item' }));
    await user.type(form.getByRole('textbox', { name: /Your name/ }), 'Asha Rao');
    await user.type(form.getByRole('textbox', { name: /^Email/ }), 'asha@example.com');
    await user.type(form.getByRole('textbox', { name: /^Phone/ }), '+91 90000 00000');
    await user.type(form.getByRole('textbox', { name: /^Subject/ }), 'Torn food bag');
    await user.type(form.getByRole('textbox', { name: /What happened/ }), 'The bag was open.');
    await user.type(form.getAllByRole('textbox').at(-1) as HTMLElement, 'AB12C');
    await user.click(form.getByRole('button', { name: 'Send complaint' }));

    expect((await screen.findByTestId('complaint-sent')).textContent).toBe('We have your complaint. Its number is SGR-000007. We are emailing a copy to asha@example.com.');
    expect(asked('EcommStoreSubmitComplaint')[0]).toMatchObject({
      input: { category: 'DAMAGED_OR_WRONG', order_no: 'EC-42', name: 'Asha Rao', email: 'asha@example.com', phone: '9000000000', subject: 'Torn food bag', description: 'The bag was open.', captcha_answer: 'AB12C' },
    });
  });

  it('gives a guest a fresh code and the reason when it is refused', async () => {
    const { user } = await openStore('/grievance', { ...legalInfo(), EcommStoreSubmitComplaint: () => { throw new Error('That code is wrong'); } });
    const form = await section('complaint-form');
    await user.type(form.getByRole('textbox', { name: /Your name/ }), 'Asha Rao');
    await user.type(form.getByRole('textbox', { name: /^Email/ }), 'asha@example.com');
    await user.type(form.getByRole('textbox', { name: /^Phone/ }), '9000000000');
    await user.type(form.getByRole('textbox', { name: /^Subject/ }), 'Late');
    await user.type(form.getByRole('textbox', { name: /What happened/ }), 'Not here yet.');
    await user.type(form.getAllByRole('textbox').at(-1) as HTMLElement, 'WRONG');
    await user.click(form.getByRole('button', { name: 'Send complaint' }));
    expect(await form.findByText('That code is wrong')).toBeTruthy();
    expect((form.getByRole('textbox', { name: /^Subject/ }) as HTMLInputElement).value).toBe('Late');
  });

  it('trusts a signed-in shopper: details filled in, no code, and the list is refreshed', async () => {
    let raised = false;
    const { user, asked } = await openStore('/grievance', {
      ...legalInfo(),
      ...signInAs({ full_name: null }),
      EcommStoreMyComplaints: () => ({ storeMyGrievances: raised ? [complaint()] : [] }),
      EcommStoreSubmitComplaint: () => { raised = true; return submitted; },
    });
    const mine = await section('my-complaints');
    expect(await mine.findByText('You have not raised a complaint.')).toBeTruthy();
    const form = await section('complaint-form');
    await waitFor(() => expect((form.getByRole('textbox', { name: /Your name/ }) as HTMLInputElement).value).toBe('Aarav Sharma'));
    await user.type(form.getByRole('textbox', { name: /^Subject/ }), 'Torn food bag');
    await user.type(form.getByRole('textbox', { name: /What happened/ }), 'The bag was open.');
    await user.click(form.getByRole('button', { name: 'Send complaint' }));
    expect(await screen.findByTestId('complaint-sent')).toBeTruthy();
    expect(asked('EcommStoreSubmitComplaint')[0]).toEqual({
      input: { category: 'DELIVERY', order_no: null, name: 'Aarav Sharma', email: 'aarav@example.com', phone: '9000000000', subject: 'Torn food bag', description: 'The bag was open.' },
    });
    expect(await mine.findByText('Torn food bag')).toBeTruthy();
  });

  it('shows a signed-in shopper why a complaint could not be sent', async () => {
    const { user } = await openStore('/grievance', {
      ...legalInfo(),
      ...signInAs({ email: null, phone_number: null }),
      EcommStoreMyComplaints: { storeMyGrievances: [] },
      EcommStoreSubmitComplaint: () => { throw new Error('Try again later'); },
    });
    await screen.findByTestId('my-complaints');
    const form = await section('complaint-form');
    await user.type(form.getByRole('textbox', { name: /^Email/ }), 'asha@example.com');
    await user.type(form.getByRole('textbox', { name: /^Phone/ }), '9000000000');
    await user.type(form.getByRole('textbox', { name: /^Subject/ }), 'Late');
    await user.type(form.getByRole('textbox', { name: /What happened/ }), 'Not here yet.');
    await user.click(form.getByRole('button', { name: 'Send complaint' }));
    expect(await form.findByText('Try again later')).toBeTruthy();
  });
});

describe('/grievance: following a complaint', () => {
  it('lists a shopper’s own: a date while it is open, the answer once it is closed', async () => {
    await openStore('/grievance', {
      ...legalInfo(),
      ...signInAs(),
      EcommStoreMyComplaints: { storeMyGrievances: [complaint(), complaint({ grievance_no: 'SGR-000003', status: 'RESOLVED', resolution: 'We refunded the bag.' })] },
    });
    const open = await section('complaint-SGR-000007');
    expect(open.getByText('Received')).toBeTruthy();
    expect(open.getByText('We will answer by 17 Jan 2027.')).toBeTruthy();
    const closed = await section('complaint-SGR-000003');
    expect(closed.getByText('Resolved')).toBeTruthy();
    expect(closed.getByText('We refunded the bag.')).toBeTruthy();
    expect(closed.queryByText(/We will answer by/)).toBeNull();
  });

  it('says so when the list, or the officer, cannot load', async () => {
    await openStore('/grievance', {
      ...signInAs(),
      EcommStoreLegalInfo: () => { throw new Error('Details are late'); },
      EcommStoreMyComplaints: () => { throw new Error('Complaints are late'); },
    });
    expect(await screen.findByText('Complaints are late')).toBeTruthy();
    expect(await screen.findByText('Details are late')).toBeTruthy();
  });

  it('finds one by its number and email, and says when the pair does not match', async () => {
    const { user, asked } = await openStore('/grievance', {
      ...legalInfo(),
      EcommStoreTrackComplaint: ({ grievance_no: no }: Record<string, unknown>) => {
        if (no === 'SGR-9') throw new Error('Too many tries');
        return { storeTrackGrievance: no === 'SGR-000007' ? complaint({ status: 'IN_REVIEW' }) : null };
      },
    });
    const track = await section('track-complaint');
    const number = track.getByRole('textbox', { name: /Complaint number/ });
    const find = track.getByRole('button', { name: 'Find complaint' });
    await user.click(find);
    expect(await track.findByText('Enter the complaint number')).toBeTruthy();
    await user.type(track.getByRole('textbox', { name: /^Email/ }), 'asha@example.com');
    await user.type(number, 'SGR-000007');
    await user.click(find);
    expect(await track.findByText('Being looked into')).toBeTruthy();
    expect(asked('EcommStoreTrackComplaint')[0]).toEqual({ grievance_no: 'SGR-000007', email: 'asha@example.com' });
    await user.clear(number);
    await user.type(number, 'SGR-1');
    await user.click(find);
    expect(await track.findByText('No complaint matches that number and email.')).toBeTruthy();
    expect(track.queryByText('Being looked into')).toBeNull();
    await user.clear(number);
    await user.type(number, 'SGR-9');
    await user.click(find);
    expect(await track.findByText('Too many tries')).toBeTruthy();
  });
});
