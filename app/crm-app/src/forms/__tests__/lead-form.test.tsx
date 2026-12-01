import { useState } from 'react';
import { fireEvent, screen, waitFor, within } from '@testing-library/react-native';
import { useForm } from 'react-hook-form';

import { ChoiceField, type ChoiceOption } from '@/components/ChoiceField';
import { CONFIG_LISTS, type ConfigList } from '@/features/leads/editor/fields';
import { KIND_EDITORS } from '@/features/leads/editor/kinds';
import { leadDefaults, leadToForm, type LeadFormValues } from '@/features/leads/editor/values';
import { LEAD_KINDS, type LeadKind } from '@/features/leads/leadKinds';
import { LeadForm, type LeadEditorLists, type LeadFormProps } from '@/forms/lead';
import { followUpOn } from '@/forms/lead/FollowUpField';
import { renderWithTheme } from '@/test-utils';

jest.mock('@/services/graphql.client', () => ({
  gqlRequest: jest.fn(async () => ({
    crmLeadDuplicates: [],
    crmAssignableUsers: [],
    crmServicesOffered: [],
    crmDynamicFields: [],
    categories: [],
    locations: [],
  })),
}));

const opt = (...values: string[]): ChoiceOption[] =>
  values.map((value) => ({ value, label: value }));

const LISTS: LeadEditorLists = {
  superCategories: [{ value: 'c1', label: 'Sports' }],
  config: {
    ...(Object.fromEntries(CONFIG_LISTS.map((list) => [list, ['One', 'Two']])) as Record<
      ConfigList,
      string[]
    >),
    venue_types: ['Cafe', 'Turf', 'Other'],
    venue_lead_statuses: ['New', 'Contacted'],
    priorities: ['Low', 'Medium', 'High'],
  },
};

const filledVenue = (): LeadFormValues => ({
  ...leadDefaults('VENUE_LEAD'),
  super_category_id: 'c1',
  venue_name: 'Smash Arena',
  venue_types: ['Turf'],
  city: 'Pune',
  full_address: '12 MG Road, Pune',
});

const saver = () => jest.fn(async (_values: LeadFormValues) => undefined);

function renderForm(over: Partial<LeadFormProps> = {}) {
  const props: LeadFormProps = {
    kind: 'VENUE_LEAD',
    leadId: null,
    initial: filledVenue(),
    lists: LISTS,
    onSubmit: saver(),
    onSubmitAndContinue: saver(),
    notice: null,
    onCloseNotice: jest.fn(),
    onOpenLead: jest.fn(),
    ...over,
  };
  renderWithTheme(<LeadForm {...props} />);
  return props;
}

const open = (section: string) => fireEvent.press(screen.getByTestId(`lead-section-${section}`));

describe('LeadForm sections', () => {
  const titles: Record<LeadKind, string[]> = {
    VENUE_LEAD: [
      '1. Venue Details',
      '2. Location',
      '3. Contacts',
      '4. Event Suitability',
      '5. Availability',
      '6. Commercial',
      '7. Amenities',
      '8. Media',
      '9. Website',
      '10. Social',
      '11. Services Offered',
      '12. Linked Host Leads',
      '13. Logo & Tags',
      '14. Custom Fields',
      '15. Internal Lead Tracking',
    ],
    HOST_LEAD: [
      '1. Basic Details',
      '2. Contact Details',
      '3. Event Preferences',
      '4. Budget & Revenue',
      '5. Timeline',
      '6. Social',
      '7. Reach',
      '8. Website',
      '9. Services Offered',
      '10. Photo & Tags',
      '11. Custom Fields',
      '12. Internal Tracking',
    ],
    ECOMM_LEAD: [
      '1. Basic Details',
      '2. Contact Details',
      '3. Products & Catalogue',
      '4. Tax & Online Presence',
      '5. Services Offered',
      '6. Photo, Tags & Custom Fields',
      '7. Internal Tracking',
    ],
    CREATOR_LEAD: [
      '1. Profile',
      '2. Contact Details',
      '3. Reach & Collaboration',
      'Website',
      'Social',
      'Services offered',
      '5. Photo, Tags & Custom Fields',
      '6. Internal Tracking',
    ],
    COMMUNITY_LEAD: [
      '1. Profile',
      '2. Contact Details',
      '3. Size & Meetups',
      'Website',
      'Social',
      'Services offered',
      '5. Photo, Tags & Custom Fields',
      '6. Internal Tracking',
    ],
  };

  it.each(LEAD_KINDS)('%s shows the portal’s sections in its order, the first one open', (kind) => {
    renderForm({ kind, initial: leadDefaults(kind) });
    const headers = KIND_EDITORS[kind].sections.map((s) =>
      screen.getByTestId(`lead-section-${s.id}`),
    );
    expect(headers.map((h) => h.props['aria-label'] ?? h.props.accessibilityLabel)).toEqual(
      titles[kind],
    );
    expect(screen.getByTestId(`lead-${KIND_EDITORS[kind].nameField}`)).toBeOnTheScreen();
    expect(screen.queryByTestId('lead-priority-High')).toBeNull();
  });

  it.each(LEAD_KINDS)('%s draws every field of every section', (kind) => {
    renderForm({ kind, initial: leadDefaults(kind) });
    for (const section of KIND_EDITORS[kind].sections.slice(1)) open(section.id);
    for (const name of ['contact-0-email', 'lead-social_links', 'lead-website', 'lead-tags'])
      expect(screen.getByTestId(name)).toBeOnTheScreen();
    for (const section of KIND_EDITORS[kind].sections)
      for (const field of section.fields)
        if (
          ['text', 'multiline', 'link', 'int', 'float', 'toggle'].includes(field.type) &&
          !field.onlyWith
        )
          expect(screen.getByTestId(`lead-${field.name}`)).toBeOnTheScreen();
  });

  it('closes an open card and opens it again with what was typed', () => {
    renderForm();
    fireEvent.changeText(screen.getByTestId('lead-venue_name'), 'New name');
    open('details');
    expect(screen.queryByTestId('lead-venue_name')).toBeNull();
    open('details');
    expect(screen.getByDisplayValue('New name')).toBeOnTheScreen();
  });

  it('expands and collapses every card of a venue, as the portal’s form does', () => {
    renderForm();
    fireEvent.press(screen.getByTestId('lead-expand-all'));
    expect(screen.getByTestId('lead-priority-High')).toBeOnTheScreen();
    expect(screen.getByTestId('lead-landmark')).toBeOnTheScreen();
    fireEvent.press(screen.getByTestId('lead-collapse-all'));
    expect(screen.queryByTestId('lead-priority-High')).toBeNull();
    expect(screen.queryByTestId('lead-venue_name')).toBeNull();
  });

  it('offers Expand all only where the portal does', () => {
    renderForm({ kind: 'HOST_LEAD', initial: leadDefaults('HOST_LEAD') });
    expect(screen.queryByTestId('lead-expand-all')).toBeNull();
  });
});

describe('LeadForm validation', () => {
  it('lists every failing field by name, opens its card and counts its errors', async () => {
    const { onSubmit } = renderForm({
      initial: { ...leadDefaults('VENUE_LEAD'), lead_status: '' },
    });
    expect(screen.queryByTestId('lead-form-invalid')).toBeNull();
    fireEvent.press(screen.getByTestId('lead-save'));

    const summary = await screen.findByTestId('lead-form-invalid');
    const fixes = within(summary);
    expect(fixes.getByText('6 fields have validation errors')).toBeOnTheScreen();
    expect(fixes.getByTestId('lead-issue-venue_name')).toHaveTextContent(
      'Venue Name: Venue name is required',
    );
    expect(fixes.getByTestId('lead-issue-city')).toHaveTextContent('City: City is required');
    expect(fixes.getByTestId('lead-issue-lead_status')).toHaveTextContent(
      'Lead Status: Lead status is required',
    );
    // A closed card with an error opens by itself, its header saying how many.
    expect(screen.getByTestId('lead-full_address')).toBeOnTheScreen();
    expect(screen.getByTestId('lead-section-details-errors')).toHaveTextContent('3 errors');
    expect(screen.getByTestId('lead-section-tracking-errors')).toHaveTextContent('1 error');
    expect(screen.getByLabelText('2. Location, 2 errors')).toBeOnTheScreen();
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it('keeps both saves off until what was listed is fixed, then saves', async () => {
    const { onSubmit } = renderForm({ initial: { ...filledVenue(), venue_name: '' } });
    fireEvent.press(screen.getByTestId('lead-save'));
    expect(await screen.findByTestId('lead-issue-venue_name')).toBeOnTheScreen();
    expect(screen.getByTestId('lead-save')).toBeDisabled();
    expect(screen.getByTestId('lead-save-continue')).toBeDisabled();

    fireEvent.changeText(screen.getByTestId('lead-venue_name'), 'Smash Arena');
    await waitFor(() => expect(screen.getByTestId('lead-save')).toBeEnabled());
    expect(screen.queryByTestId('lead-form-invalid')).toBeNull();
    fireEvent.press(screen.getByTestId('lead-save'));
    await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
  });

  it('checks a field as it is typed, as the portal does', async () => {
    renderForm();
    fireEvent.changeText(screen.getByTestId('lead-venue_name'), 'A');
    expect(await screen.findByText('Venue name is too short')).toBeOnTheScreen();
  });

  it('asks for the other venue type only once Other is picked, and lists it by name', async () => {
    const { onSubmit } = renderForm();
    expect(screen.queryByTestId('lead-venue_type_other')).toBeNull();
    fireEvent.press(screen.getByTestId('lead-venue_types-Other'));
    expect(screen.getByTestId('lead-venue_type_other')).toBeOnTheScreen();
    fireEvent.press(screen.getByTestId('lead-save'));
    expect(await screen.findByTestId('lead-issue-venue_type_other')).toHaveTextContent(
      'Other venue type — please specify: Please specify the "Other" venue type',
    );
    expect(onSubmit).not.toHaveBeenCalled();

    fireEvent.changeText(screen.getByTestId('lead-venue_type_other'), 'Rooftop');
    fireEvent.press(screen.getByTestId('lead-venue_types-Turf'));
    await waitFor(() => expect(screen.getByTestId('lead-save')).toBeEnabled());
    fireEvent.press(screen.getByTestId('lead-save'));
    await waitFor(() => expect(onSubmit).toHaveBeenCalled());
    expect((onSubmit as jest.Mock).mock.calls[0]?.[0]).toEqual(
      expect.objectContaining({ venue_types: ['Other'], venue_type_other: 'Rooftop' }),
    );
  });

  it('refuses an Instagram link and a social link that are not web addresses (the portal’s venue rule)', async () => {
    renderForm({
      initial: {
        ...filledVenue(),
        instagram_link: '@smash',
        social_links: [{ name: 'YouTube', url: '' }],
      },
    });
    fireEvent.press(screen.getByTestId('lead-save'));
    expect(await screen.findByTestId('lead-issue-instagram_link')).toHaveTextContent(
      'Instagram: Enter a full link starting with https://',
    );
    expect(screen.getByTestId('lead-issue-social_links[0].url')).toHaveTextContent(
      'Social links 1: Link: Add the link for this name',
    );
  });
});

/** The screen's part in Save and continue: it keeps the form and says so. */
function Continuing({ save }: Readonly<{ save: (values: LeadFormValues) => Promise<void> }>) {
  const [notice, setNotice] = useState<string | null>(null);
  const [id, setId] = useState<string | null>(null);
  return (
    <LeadForm
      kind="VENUE_LEAD"
      leadId={id}
      initial={{ ...filledVenue(), venue_name: '' }}
      lists={LISTS}
      onSubmit={save}
      onSubmitAndContinue={async (values) => {
        await save(values);
        setId('v9');
        setNotice('Lead created');
      }}
      notice={notice}
      onCloseNotice={() => setNotice(null)}
      onOpenLead={jest.fn()}
    />
  );
}

describe('LeadForm saving', () => {
  it('saves and stays, clearing old errors, and becomes an edit', async () => {
    const save = saver();
    renderWithTheme(<Continuing save={save} />);
    expect(screen.getByText('Create & Continue')).toBeOnTheScreen();
    fireEvent.press(screen.getByTestId('lead-save-continue'));
    expect(await screen.findByTestId('lead-issue-venue_name')).toBeOnTheScreen();

    fireEvent.changeText(screen.getByTestId('lead-venue_name'), 'Smash Arena');
    await waitFor(() => expect(screen.getByTestId('lead-save-continue')).toBeEnabled());
    fireEvent.press(screen.getByTestId('lead-save-continue'));
    expect(await screen.findByTestId('lead-saved-notice')).toHaveTextContent(/Lead created/);
    expect(save).toHaveBeenCalledTimes(1);
    // Still on the form, with what was typed, now editing the lead it made.
    expect(screen.getByDisplayValue('Smash Arena')).toBeOnTheScreen();
    expect(screen.getByText('Update & Continue')).toBeOnTheScreen();
    expect(screen.getByText('Save changes')).toBeOnTheScreen();
    expect(screen.queryByTestId('lead-section-details-errors')).toBeNull();

    fireEvent.press(screen.getByTestId('lead-saved-notice-close'));
    expect(screen.queryByTestId('lead-saved-notice')).toBeNull();
  });

  it('keeps every value and shows the server’s refusal', async () => {
    const onSubmit = jest.fn(async () => {
      throw new Error('This phone number already belongs to another lead');
    });
    renderForm({ onSubmit });
    fireEvent.press(screen.getByTestId('lead-save'));
    expect(await screen.findByTestId('lead-save-error')).toHaveTextContent(
      'This phone number already belongs to another lead',
    );
    expect(screen.getByDisplayValue('Smash Arena')).toBeOnTheScreen();
    expect(screen.getByTestId('lead-save')).toBeEnabled();
  });

  it('runs one save at a time', async () => {
    let finish: () => void = () => undefined;
    const onSubmit = jest.fn(
      () =>
        new Promise<void>((done) => {
          finish = done;
        }),
    );
    renderForm({ onSubmit });
    fireEvent.press(screen.getByTestId('lead-save'));
    await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
    expect(screen.getByTestId('lead-save')).toBeDisabled();
    expect(screen.getByTestId('lead-save-continue')).toBeDisabled();
    finish();
    await waitFor(() => expect(screen.getByTestId('lead-save')).toBeEnabled());
  });
});

describe('LeadForm contacts and tracking', () => {
  it('adds and removes contacts, and never the primary one', async () => {
    const { onSubmit } = renderForm();
    open('contacts');
    expect(screen.queryByTestId('contact-remove-0')).toBeNull();
    fireEvent.press(screen.getByTestId('contact-add'));
    expect(screen.getByText('Contact 2')).toBeOnTheScreen();
    // With two contacts the primary one still cannot be taken out.
    expect(screen.queryByTestId('contact-remove-0')).toBeNull();
    fireEvent.changeText(screen.getByTestId('contact-0-name'), 'Mira');
    fireEvent.changeText(screen.getByTestId('contact-1-name'), 'Ravi');
    fireEvent.press(screen.getByTestId('contact-remove-1'));
    expect(screen.queryByText('Contact 2')).toBeNull();
    fireEvent.press(screen.getByTestId('lead-save'));
    await waitFor(() => expect(onSubmit).toHaveBeenCalled());
    expect((onSubmit as jest.Mock).mock.calls[0]?.[0]).toEqual(
      expect.objectContaining({ contacts: [expect.objectContaining({ name: 'Mira' })] }),
    );
  });

  it('refuses the same phone on two contacts of one lead, naming the contact', async () => {
    renderForm();
    open('contacts');
    fireEvent.press(screen.getByTestId('contact-add'));
    fireEvent.changeText(screen.getByTestId('contact-0-mobile'), '9811000001');
    fireEvent.changeText(screen.getByTestId('contact-1-mobile'), '+91 98110 00001');
    fireEvent.press(screen.getByTestId('lead-save'));
    expect(await screen.findByTestId('lead-issue-contacts[1].mobile_number')).toHaveTextContent(
      'Contact 2: Mobile Number: This number is already on another contact of this lead',
    );
  });

  it('unassigns the lead and clears the follow-up', async () => {
    const initial = leadToForm('VENUE_LEAD', {
      ...filledVenue(),
      assigned_user_id: 'u1',
      assigned_to: 'Asha',
      next_follow_up_date: '2026-12-01T00:00:00.000Z',
    });
    const { onSubmit } = renderForm({ leadId: 'v1', initial });
    open('tracking');
    fireEvent.press(screen.getByTestId('lead-assignee'));
    fireEvent.press(screen.getByTestId('lead-assignee-none'));
    fireEvent.press(screen.getByTestId('lead-next_follow_up_date-clear'));
    expect(screen.getByText('No follow-up set')).toBeOnTheScreen();
    fireEvent.press(screen.getByTestId('lead-save'));
    await waitFor(() => expect(onSubmit).toHaveBeenCalled());
    expect((onSubmit as jest.Mock).mock.calls[0]?.[0]).toEqual(
      expect.objectContaining({ assigned_user_id: '', assigned_to: '', next_follow_up_date: null }),
    );
  });
});

describe('followUpOn', () => {
  it('is the start of the day that many days ahead', () => {
    const on = new Date(followUpOn(3, new Date(2026, 10, 25, 18, 45)));
    expect([on.getFullYear(), on.getMonth(), on.getDate(), on.getHours(), on.getMinutes()]).toEqual(
      [2026, 10, 28, 0, 0],
    );
  });
});

function Picker({ options }: Readonly<{ options: ChoiceOption[] }>) {
  const { control } = useForm<{ pick: string }>({ defaultValues: { pick: '' } });
  return (
    <ChoiceField
      control={control}
      name="pick"
      label="Pick"
      options={options}
      searchLabel="Search"
      hint="Pick one"
      required
      testID="pick"
    />
  );
}

describe('ChoiceField', () => {
  it('filters a long list as you type, and shows no search box for a short one', () => {
    const many = opt(...Array.from({ length: 14 }, (_, i) => `City ${i + 1}`));
    const { unmount } = renderWithTheme(<Picker options={many} />);
    fireEvent.changeText(screen.getByTestId('pick-search'), 'city 1');
    expect(screen.getByTestId('pick-City 10')).toBeOnTheScreen();
    expect(screen.queryByTestId('pick-City 2')).toBeNull();
    unmount();
    renderWithTheme(<Picker options={opt('A', 'B')} />);
    expect(screen.queryByTestId('pick-search')).toBeNull();
  });

  it('marks a required choice and says its hint', () => {
    renderWithTheme(<Picker options={opt('A')} />);
    expect(screen.getByText('Pick *')).toBeOnTheScreen();
    expect(screen.getByText('Pick one')).toBeOnTheScreen();
  });
});
