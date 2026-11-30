import { useForm, type UseFormReturn } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { describe, expect, it } from 'vitest';
import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { allFallbackEntries, createTranslator } from '@duncit/app-settings';
import { renderWithProviders } from '../testkit';
import { CRM_FIELDS, WA_FIELDS, crmFieldMap } from '../mocks';
import { CrmAudienceForm, MAX_GROUPS, MAX_RULES, MAX_SEARCH, crmAudienceSchema, emptyCrmAudience, emptyRule, type CrmAudienceValues } from '../../src/pages/crm-audience-page/crm-audience-form';

/** The builder itself: lead types, groups, the filters in them and how they join. */

const { t } = createTranslator({ locale: 'en-IN', fallback: allFallbackEntries() });
const formRef: { current: UseFormReturn<CrmAudienceValues> | null } = { current: null };
const FIELDS = [...CRM_FIELDS, ...WA_FIELDS];

function Harness({ start }: Readonly<{ start: Partial<CrmAudienceValues> }>) {
  const form = useForm<CrmAudienceValues>({
    resolver: zodResolver(crmAudienceSchema(t, crmFieldMap(FIELDS))),
    defaultValues: { ...emptyCrmAudience(), ...start },
    mode: 'onTouched',
  });
  formRef.current = form;
  return <CrmAudienceForm form={form} fields={FIELDS} />;
}
const show = (start: Partial<CrmAudienceValues> = {}) => renderWithProviders(<Harness start={start} />);
const values = () => formRef.current?.getValues();
/** What the page's Next does. */
const validate = () => act(async () => { await formRef.current?.handleSubmit(() => undefined)(); });

const pickFilter = (name: string, within_ = screen as Pick<typeof screen, 'getAllByLabelText'>) => {
  const inputs = within_.getAllByLabelText('Filter');
  fireEvent.mouseDown(inputs[inputs.length - 1]);
  fireEvent.click(within(screen.getByRole('listbox')).getByRole('option', { name }));
};
const rule = (field: string, op: string, value = '', list: string[] = []) => ({ field, op, value, values: list });

describe('lead types', () => {
  it('are toggled, kept in one order, and need at least one', async () => {
    show();
    const chip = (type: string) => screen.getByTestId(`crm-lead-type-${type}`);
    expect(chip('VENUE_LEAD')).toHaveAttribute('aria-pressed', 'true');
    expect(chip('HOST_LEAD')).toHaveAttribute('aria-pressed', 'false');

    fireEvent.click(chip('ECOMM_LEAD'));
    fireEvent.click(chip('HOST_LEAD'));
    expect(values()?.lead_types).toEqual(['VENUE_LEAD', 'HOST_LEAD', 'ECOMM_LEAD']);

    for (const type of ['VENUE_LEAD', 'HOST_LEAD', 'ECOMM_LEAD']) fireEvent.click(chip(type));
    expect(values()?.lead_types).toEqual([]);
    await validate();
    expect(screen.getByText('Pick at least one lead type')).toBeInTheDocument();
  });
});

describe('the search', () => {
  it('is kept as it is typed, and says what it looks in', () => {
    show();
    const search = screen.getByLabelText('Search');
    expect(screen.getByText(/in their name, a contact’s name, city, area, handle or website\. Emails and numbers are not searched\.$/)).toBeInTheDocument();
    fireEvent.change(search, { target: { value: 'Baner cafe' } });
    expect(values()?.search).toBe('Baner cafe');
  });

  it('too long to keep is refused where it was typed', async () => {
    show({ search: 'x'.repeat(MAX_SEARCH + 1) });
    await validate();
    expect(await screen.findByText('Keep the search under 200 characters')).toBeInTheDocument();
    expect(screen.getByLabelText('Search')).toHaveAttribute('aria-invalid', 'true');
    fireEvent.change(screen.getByLabelText('Search'), { target: { value: 'x'.repeat(MAX_SEARCH) } });
    await waitFor(() => expect(screen.queryByText('Keep the search under 200 characters')).not.toBeInTheDocument());
  });
});

describe('WhatsApp leads', () => {
  const offered = () => {
    const input = screen.getByLabelText('Values');
    fireEvent.mouseDown(input);
    const names = within(screen.getByRole('listbox')).getAllByRole('option').map((option) => option.textContent);
    fireEvent.keyDown(input, { key: 'Escape' });
    return names;
  };

  it('can be drawn from, after the CRM’s own', () => {
    show();
    const chip = screen.getByTestId('crm-lead-type-WA_USER_LEAD');
    expect(chip).toHaveTextContent('WhatsApp leads');
    fireEvent.click(chip);
    expect(values()?.lead_types).toEqual(['VENUE_LEAD', 'WA_USER_LEAD']);
  });

  it('bring their own stages to the status, named apart from the CRM’s', () => {
    show({ groups: [{ match: 'ALL', rules: [rule('lead_status', 'in')] }] });
    expect(offered()).toEqual(['New']);
    fireEvent.click(screen.getByTestId('crm-lead-type-WA_USER_LEAD'));
    expect(offered()).toEqual(['New', 'New (WhatsApp lead)', 'Not interested (WhatsApp lead)']);
    fireEvent.click(screen.getByTestId('crm-lead-type-VENUE_LEAD'));
    expect(offered()).toEqual(['New (WhatsApp lead)', 'Not interested (WhatsApp lead)']);
    fireEvent.click(screen.getByTestId('crm-lead-type-WA_USER_LEAD'));
    fireEvent.click(screen.getByTestId('crm-lead-type-HOST_LEAD'));
    expect(offered()).toEqual(['New', 'Qualified']);
  });

  it('have filters of their own, which leave the other types alone', () => {
    show({ groups: [{ match: 'ALL', rules: [rule('wa_stage', 'in')] }] });
    expect(screen.getByText('Only narrows WhatsApp leads. Other lead types are not affected.')).toBeInTheDocument();
    // Offered all the same: the type can still be added.
    expect(offered()).toEqual(['Replied']);
    fireEvent.click(screen.getByTestId('crm-lead-type-WA_USER_LEAD'));
    fireEvent.click(screen.getByTestId('crm-lead-type-VENUE_LEAD'));
    expect(screen.queryByText(/^Only narrows/)).not.toBeInTheDocument();
  });

  it('are left alone by a filter they have nothing for, and it says so', () => {
    show({ lead_types: ['VENUE_LEAD', 'WA_USER_LEAD'], groups: [{ match: 'ALL', rules: [rule('has_email', 'is_true')] }] });
    expect(screen.getByText('Only narrows Venue leads, Host leads, Ecomm leads, Creator leads, Community leads. Other lead types are not affected.')).toBeInTheDocument();
  });
});

describe('groups', () => {
  it('none means every lead of those types, and says so', () => {
    show();
    expect(screen.getByText('No filters: every lead of the types you picked is in the list.')).toBeInTheDocument();
    expect(screen.queryByText('A lead has to match')).not.toBeInTheDocument();
  });

  it('are added with a filter waiting, and removed', () => {
    show();
    fireEvent.click(screen.getByRole('button', { name: 'Add group' }));
    expect(screen.getByRole('group', { name: 'Group 1' })).toBeInTheDocument();
    expect(screen.queryByText(/^No filters/)).not.toBeInTheDocument();
    expect(values()?.groups).toEqual([{ match: 'ALL', rules: [emptyRule()] }]);
    fireEvent.click(screen.getByRole('button', { name: 'Remove group 1' }));
    expect(values()?.groups).toEqual([]);
  });

  it('are asked how they join once there are two', () => {
    show({ groups: [{ match: 'ALL', rules: [rule('has_email', 'is_true')] }] });
    expect(screen.queryByText('A lead has to match')).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Add group' }));
    expect(screen.getByText('A lead has to match')).toBeInTheDocument();
    fireEvent.mouseDown(screen.getByRole('combobox', { name: 'A lead has to match' }));
    fireEvent.click(screen.getByRole('option', { name: 'any of them' }));
    expect(values()?.match).toBe('ANY');
    // Each group joins its own filters its own way.
    expect(values()?.groups.map((group) => group.match)).toEqual(['ALL', 'ALL']);
  });

  it('stop at ten', () => {
    show({ groups: Array.from({ length: MAX_GROUPS }, () => ({ match: 'ALL' as const, rules: [rule('has_email', 'is_true')] })) });
    expect(screen.getByRole('button', { name: 'Add group' })).toBeDisabled();
  });

  it('saved with more than ten are refused out loud', async () => {
    show({ groups: Array.from({ length: MAX_GROUPS + 1 }, () => ({ match: 'ALL' as const, rules: [rule('has_email', 'is_true')] })) });
    await validate();
    expect(await screen.findByText('Use at most 10 groups')).toBeInTheDocument();
  });
});

describe('filters', () => {
  it('start on the first comparison the field has, and forget a value when it changes', () => {
    show({ groups: [{ match: 'ALL', rules: [emptyRule()] }] });
    expect(screen.queryByLabelText('Comparison')).not.toBeInTheDocument();
    pickFilter('Area');
    expect(values()?.groups[0].rules[0]).toEqual(rule('area', 'contains'));
    fireEvent.change(screen.getByLabelText('Value'), { target: { value: 'Baner' } });
    expect(values()?.groups[0].rules[0].value).toBe('Baner');

    fireEvent.mouseDown(screen.getByRole('combobox', { name: 'Comparison' }));
    fireEvent.click(screen.getByRole('option', { name: 'is set' }));
    expect(values()?.groups[0].rules[0]).toEqual(rule('area', 'set'));
    expect(screen.queryByLabelText('Value')).not.toBeInTheDocument();
  });

  it('collect several values, and a custom field by its own name', () => {
    show({ groups: [{ match: 'ALL', rules: [emptyRule()] }] });
    pickFilter('Tier');
    fireEvent.mouseDown(screen.getByLabelText('Values'));
    fireEvent.click(screen.getByRole('option', { name: 'Gold' }));
    expect(values()?.groups[0].rules[0]).toEqual(rule('custom:tier', 'in', '', ['gold']));
  });

  it('can be cleared back to nothing', () => {
    show({ groups: [{ match: 'ALL', rules: [rule('area', 'contains', 'Baner')] }] });
    fireEvent.click(screen.getByTitle('Clear'));
    expect(values()?.groups[0].rules[0]).toEqual(emptyRule());
  });

  it('are joined by the word the group is matched by', () => {
    show({ groups: [{ match: 'ALL', rules: [rule('has_email', 'is_true')] }] });
    const group = within(screen.getByRole('group', { name: 'Group 1' }));
    fireEvent.click(group.getByRole('button', { name: 'Add filter' }));
    expect(group.getByText('and')).toBeInTheDocument();
    fireEvent.mouseDown(group.getByRole('combobox', { name: 'In this group, match' }));
    fireEvent.click(screen.getByRole('option', { name: 'any of them' }));
    expect(group.getByText('or')).toBeInTheDocument();
    fireEvent.click(group.getByRole('button', { name: 'Remove filter 2' }));
    expect(values()?.groups[0].rules).toEqual([rule('has_email', 'is_true')]);
  });

  it('stop at twenty in a group', async () => {
    const rules = Array.from({ length: MAX_RULES }, () => rule('has_email', 'is_true'));
    show({ groups: [{ match: 'ALL', rules }] });
    expect(screen.getByRole('button', { name: 'Add filter' })).toBeDisabled();
  });

  it('saved with more than twenty are refused out loud', async () => {
    const rules = Array.from({ length: MAX_RULES + 1 }, () => rule('has_email', 'is_true'));
    show({ groups: [{ match: 'ALL', rules }] });
    await validate();
    expect(await screen.findByText('Use at most 20 filters in a group')).toBeInTheDocument();
  });

  it('say what is missing beside the part that is', async () => {
    show({ groups: [{ match: 'ALL', rules: [emptyRule(), rule('area', 'contains'), rule('has_email', 'is_true')] }] });
    await validate();
    expect(await screen.findByText('Pick a filter')).toBeInTheDocument();
    expect(screen.getByText('Type what to look for')).toBeInTheDocument();
    expect(screen.getByLabelText('Value')).toHaveAttribute('aria-invalid', 'true');
    fireEvent.change(screen.getByLabelText('Value'), { target: { value: 'Baner' } });
    await waitFor(() => expect(screen.queryByText('Type what to look for')).not.toBeInTheDocument());
  });

  it('say when they leave some of the picked lead types alone', () => {
    show({ groups: [{ match: 'ALL', rules: [rule('capacity_min', 'gte', '50'), rule('has_email', 'is_true')] }] });
    const note = 'Only narrows Venue leads. Other lead types are not affected.';
    expect(screen.queryByText(note)).not.toBeInTheDocument();
    fireEvent.click(screen.getByTestId('crm-lead-type-HOST_LEAD'));
    expect(screen.getAllByText(note)).toHaveLength(1);
    fireEvent.click(screen.getByTestId('crm-lead-type-HOST_LEAD'));
    expect(screen.queryByText(note)).not.toBeInTheDocument();
  });

  it('are offered under the section they belong to', () => {
    show({ groups: [{ match: 'ALL', rules: [emptyRule()] }] });
    fireEvent.mouseDown(screen.getByLabelText('Filter'));
    const list = within(screen.getByRole('listbox'));
    for (const section of ['Contact', 'Location', 'Quality score', 'Dates', 'Activity', 'Venue leads only', 'Custom fields']) {
      expect(list.getAllByText(section).length).toBeGreaterThan(0);
    }
  });
});
