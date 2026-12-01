import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { allFallbackEntries, createTranslator } from '@duncit/app-settings';
import type { CrmAudienceField } from '../types';
import { CrmAudienceForm, crmAudienceSchema, emptyCrmAudience, toDefinition, type CrmAudienceValues } from '.';

const { t } = createTranslator({ locale: 'en-IN', fallback: allFallbackEntries() });
const ALL: CrmAudienceField['lead_types'] = ['VENUE_LEAD', 'HOST_LEAD', 'CREATOR_LEAD', 'COMMUNITY_LEAD', 'ECOMM_LEAD'];
const FIELDS: CrmAudienceField[] = [
  { key: 'has_email', group: 'CONTACT', kind: 'BOOLEAN', ops: ['is_true', 'is_false'], lead_types: ALL, label: '', options: [] },
  { key: 'area', group: 'LOCATION', kind: 'TEXT', ops: ['contains', 'not_contains', 'set', 'not_set'], lead_types: ALL, label: '', options: [] },
];
const schema = crmAudienceSchema(t, new Map(FIELDS.map((field) => [field.key, field])));

const messages = (result: ReturnType<typeof schema.safeParse>) => (result.success ? '' : result.error.issues.map((issue) => issue.message).join(' '));

describe('crmAudienceSchema', () => {
  it('accepts every lead of one type', () => {
    expect(schema.safeParse(emptyCrmAudience()).success).toBe(true);
  });

  it('rejects an audience of no lead type', () => {
    expect(messages(schema.safeParse({ ...emptyCrmAudience(), lead_types: [] }))).toMatch(/lead type/i);
  });

  it('rejects a filter with nothing to look for', () => {
    const groups = [{ match: 'ALL', rules: [{ field: 'area', op: 'contains', value: ' ', values: [] }] }];
    expect(messages(schema.safeParse({ ...emptyCrmAudience(), groups }))).toBe('Type what to look for');
  });
});

describe('CrmAudienceForm', () => {
  function Harness({ onSubmit }: Readonly<{ onSubmit: (definition: unknown) => void }>) {
    const form = useForm<CrmAudienceValues>({ resolver: zodResolver(schema), defaultValues: emptyCrmAudience(), mode: 'onTouched' });
    return (
      <form onSubmit={form.handleSubmit((values) => onSubmit(toDefinition(values)))} noValidate>
        <CrmAudienceForm form={form} fields={FIELDS} />
        <button type="submit">Next</button>
      </form>
    );
  }
  const next = () => fireEvent.click(screen.getByRole('button', { name: 'Next' }));

  it('builds the definition the API takes', async () => {
    const onSubmit = vi.fn();
    render(<Harness onSubmit={onSubmit} />);
    fireEvent.click(screen.getByTestId('crm-lead-type-HOST_LEAD'));
    fireEvent.click(screen.getByRole('button', { name: 'Add group' }));
    fireEvent.mouseDown(screen.getByLabelText('Filter'));
    fireEvent.click(within(screen.getByRole('listbox')).getByRole('option', { name: 'Area' }));
    fireEvent.change(screen.getByLabelText('Value'), { target: { value: ' Baner ' } });
    fireEvent.change(screen.getByLabelText('Search'), { target: { value: ' cafe ' } });
    next();
    await waitFor(() =>
      expect(onSubmit).toHaveBeenCalledWith({
        lead_types: ['VENUE_LEAD', 'HOST_LEAD'],
        search: 'cafe',
        match: 'ALL',
        groups: [{ match: 'ALL', rules: [{ field: 'area', op: 'contains', value: 'Baner', values: [] }] }],
      }),
    );
  });

  it('holds an unfinished filter back, and says what it needs', async () => {
    const onSubmit = vi.fn();
    render(<Harness onSubmit={onSubmit} />);
    fireEvent.click(screen.getByRole('button', { name: 'Add group' }));
    next();
    expect(await screen.findByText('Pick a filter')).toBeInTheDocument();
    expect(onSubmit).not.toHaveBeenCalled();
  });
});
