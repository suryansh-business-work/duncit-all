import { describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import LegalDetailsForm from '../src/LegalDetailsForm';
import {
  makeComplaintAnswerSchema,
  makeLegalDetailsSchema,
  missingLegalDetails,
  toLegalDetailsValues,
} from '../src/schemas';

const t = (key: string, options?: { vars?: Record<string, string | number> }) =>
  options?.vars ? `${key} ${Object.values(options.vars).join('|')}` : key;

const entity = {
  legal_name: 'Sample Entity',
  entity_type: '',
  registration_no: '',
  gstin: '',
  registered_address: '1 Test Road',
  business_address: '',
  support_email: 'help@sample.test',
  support_phone: '+91 98765 43210',
};
const messages = (kind: 'entity' | 'officer', values: object) => {
  const result = makeLegalDetailsSchema(t, kind).safeParse(values);
  return result.success ? [] : result.error.issues.map((issue) => [issue.path.join('.'), issue.message]);
};

describe('the published legal details rules', () => {
  it('accepts a business with no GST registration', () => {
    expect(messages('entity', entity)).toEqual([]);
    expect(messages('entity', { ...entity, gstin: '27aaaaa0000a1z5' })).toEqual([]);
  });

  it.each([
    ['legal_name', '', 'shell.legalDetails.required'],
    ['registered_address', ' ', 'shell.legalDetails.required'],
    ['gstin', '123', 'shell.legalDetails.gstinInvalid'],
    ['support_email', 'nope', 'shell.legalDetails.emailInvalid'],
    ['support_phone', '12', 'shell.legalDetails.phoneInvalid'],
    ['legal_name', 'x'.repeat(201), 'shell.legalDetails.tooLong 200'],
  ])('refuses %s = "%s"', (field, value, message) => {
    expect(messages('entity', { ...entity, [field]: value })).toEqual([[field, message]]);
  });

  it("checks the officer's own email and phone the same way", () => {
    expect(messages('officer', { name: 'Priya', designation: '', email: 'x', phone: 'y', address: '' })).toEqual([
      ['email', 'shell.legalDetails.emailInvalid'],
      ['phone', 'shell.legalDetails.phoneInvalid'],
    ]);
  });

  it('names what is still unpublished', () => {
    expect(missingLegalDetails('officer', null)).toEqual(['name', 'email', 'phone']);
    expect(missingLegalDetails('entity', entity)).toEqual([]);
    expect(toLegalDetailsValues('officer', { name: 'Priya', __typename: 'X' })).toEqual({ name: 'Priya', designation: '', email: '', phone: '', address: '' });
  });

  it('needs a reason to close a complaint, and only to close it', () => {
    const schema = makeComplaintAnswerSchema(t);
    expect(schema.safeParse({ status: 'IN_REVIEW', resolution: '' }).success).toBe(true);
    expect(schema.safeParse({ status: 'RESOLVED', resolution: 'Refunded.' }).success).toBe(true);
    for (const status of ['RESOLVED', 'REJECTED']) {
      expect(schema.safeParse({ status, resolution: ' ' }).error?.issues[0]).toMatchObject({ path: ['resolution'], message: 'shell.legalDetails.reasonRequired' });
    }
  });
});

describe('LegalDetailsForm', () => {
  it('says what customers cannot see yet, and saves only once something changed', async () => {
    const onSubmit = vi.fn(async () => undefined);
    render(<LegalDetailsForm kind="officer" t={t} saved={null} saving={false} onSubmit={onSubmit} />);
    expect(screen.getByRole('alert').textContent).toContain('shell.legalDetails.field.name, shell.legalDetails.field.email');
    const save = screen.getByRole('button', { name: 'shell.common.save' });
    expect(save).toHaveProperty('disabled', true);

    await userEvent.type(screen.getByLabelText(/field\.name/), 'Priya');
    await userEvent.click(save);
    expect((await screen.findAllByText('shell.legalDetails.required')).length).toBe(2);
    expect(onSubmit).not.toHaveBeenCalled();

    await userEvent.type(screen.getByLabelText(/field\.email/), 'p@sample.test');
    await userEvent.type(screen.getByLabelText(/field\.phone/), '9876543210');
    await userEvent.click(save);
    await waitFor(() => expect(onSubmit).toHaveBeenCalled());
    expect(onSubmit.mock.calls[0][0]).toEqual({ name: 'Priya', designation: '', email: 'p@sample.test', phone: '9876543210', address: '' });
  });

  it('shows the published details and when they changed', () => {
    render(<LegalDetailsForm kind="entity" t={t} saved={entity} saving={false} updatedAt="1 Jan" onSubmit={async () => undefined} />);
    expect(screen.queryByRole('alert')).toBeNull();
    expect(screen.getByDisplayValue('Sample Entity')).toBeTruthy();
    expect(screen.getByText('shell.legalDetails.gstinHint')).toBeTruthy();
    expect(screen.getByText('shell.legalDetails.updated 1 Jan')).toBeTruthy();
  });
});
