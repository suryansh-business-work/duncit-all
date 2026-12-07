import { useEffect } from 'react';
import { DateTimePickerAndroid } from '@react-native-community/datetimepicker';
import { fireEvent, screen, waitFor } from '@testing-library/react-native';
import { useForm } from 'react-hook-form';
import { Text, YStack } from 'tamagui';

import { CONFIG_LISTS, type ConfigList, type EditorField } from '@/features/leads/editor/fields';
import { KIND_EDITORS } from '@/features/leads/editor/kinds';
import { leadDefaults, type LeadFormValues } from '@/features/leads/editor/values';
import type { LeadKind } from '@/features/leads/leadKinds';
import { FieldControl } from '@/forms/lead/fields/FieldControl';
import * as docs from '@/graphql/leadEditor';
import { CrmAppNearbyLocationsDocument } from '@/graphql/leadLists';
import { CrmAppCategoriesByParentDocument } from '@/graphql/servicesOffered';
import { gqlRequest } from '@/services/graphql.client';
import { renderWithTheme } from '@/test-utils';

jest.mock('@/services/graphql.client', () => ({ gqlRequest: jest.fn() }));

const request = gqlRequest as jest.Mock;
type Handler = (vars: Record<string, unknown>) => unknown;

const ANSWERS: [unknown, unknown][] = [
  [
    CrmAppCategoriesByParentDocument,
    {
      categories: [
        { id: 'cat2', name: 'Indoor', is_active: true, sort_order: 2 },
        { id: 'cat1', name: 'Outdoor', is_active: true, sort_order: 1 },
        { id: 'cat3', name: 'Retired', is_active: false, sort_order: 3 },
      ],
    },
  ],
  [
    docs.CrmAppSubCategoriesDocument,
    {
      categories: [
        { id: 'sub1', name: 'Turf', parent_id: 'cat1', is_active: true, sort_order: 1 },
        { id: 'sub2', name: 'Court', parent_id: 'cat2', is_active: true, sort_order: 1 },
        { id: 'sub3', name: 'Old', parent_id: 'cat1', is_active: false, sort_order: 2 },
      ],
    },
  ],
  [
    docs.CrmAppLeadServiceOptionsDocument,
    {
      crmServicesOffered: [
        { id: 's1', title: 'Coaching', category_id: 'cat1', sub_category_id: null },
        { id: 's2', title: 'Catering', category_id: null, sub_category_id: null },
        { id: 's3', title: 'Projector', category_id: 'cat2', sub_category_id: null },
      ],
    },
  ],
  [
    CrmAppNearbyLocationsDocument,
    {
      locations: [
        {
          id: 'l1',
          city: 'Pune',
          location_zones: [{ zone_name: 'Baner' }, { zone_name: 'Aundh' }],
        },
        { id: 'l2', city: 'Delhi', location_zones: [{ zone_name: 'Saket' }] },
      ],
    },
  ],
];

function serve(overrides: [unknown, Handler][] = []) {
  const handlers = new Map<unknown, Handler>([
    ...ANSWERS.map(([doc, answer]): [unknown, Handler] => [doc, () => answer]),
    ...overrides,
  ]);
  request.mockImplementation(async (doc: unknown, vars: Record<string, unknown>) => {
    const handler = handlers.get(doc);
    if (!handler) throw new Error('unexpected operation');
    return handler(vars);
  });
}

const callsTo = (doc: unknown) => request.mock.calls.filter(([d]) => d === doc);

const LISTS = {
  superCategories: [
    { value: 'sc1', label: 'Sports' },
    { value: 'sc2', label: 'Pets' },
  ],
  config: {
    ...(Object.fromEntries(CONFIG_LISTS.map((list) => [list, ['One', 'Two']])) as Record<
      ConfigList,
      string[]
    >),
    amenities: ['Parking', 'AC'],
  },
};

const fieldsOf = (kind: LeadKind, ...names: string[]): EditorField[] =>
  KIND_EDITORS[kind].sections
    .flatMap((section) => section.fields)
    .filter((field) => names.includes(field.name));

let values: () => LeadFormValues = () => leadDefaults('VENUE_LEAD');

/** The named fields of a kind, in a form whose values a test can read. */
function Fields({
  kind,
  names,
  initial,
}: Readonly<{ kind: LeadKind; names: string[]; initial?: Partial<LeadFormValues> }>) {
  const { control, setValue, getValues } = useForm<LeadFormValues>({
    defaultValues: { ...leadDefaults(kind), ...initial } as LeadFormValues,
  });
  useEffect(() => {
    values = () => getValues();
  }, [getValues]);
  return (
    <YStack>
      <Text>form</Text>
      {fieldsOf(kind, ...names).map((field) => (
        <FieldControl
          key={field.name}
          kind={kind}
          control={control}
          setValue={setValue}
          lists={LISTS}
          field={field}
        />
      ))}
    </YStack>
  );
}

const show = (kind: LeadKind, names: string[], initial: Record<string, unknown> = {}) =>
  renderWithTheme(<Fields kind={kind} names={names} initial={initial} />);

beforeEach(() => {
  jest.clearAllMocks();
  serve();
});

describe('super category, category and sub-category', () => {
  const names = ['super_category_id', 'category_ids'];

  it('asks for a super category first, then offers its active categories by place', async () => {
    show('VENUE_LEAD', names);
    expect(screen.getByText(/Which super category is this venue/)).toBeOnTheScreen();
    expect(screen.queryByText('Category')).toBeNull();
    fireEvent.press(screen.getByTestId('lead-super_category_id-sc1'));
    expect(await screen.findByTestId('lead-category_ids-cat1')).toBeOnTheScreen();
    expect(screen.queryByTestId('lead-category_ids-cat3')).toBeNull();
    expect(callsTo(CrmAppCategoriesByParentDocument)[0][1]).toEqual({
      level: 'CATEGORY',
      parent_id: 'sc1',
    });
    // No sub-categories are read or shown until a category is picked.
    expect(screen.queryByText('Sub Category')).toBeNull();
    expect(callsTo(docs.CrmAppSubCategoriesDocument)).toHaveLength(0);
  });

  it('offers the sub-categories of the picked categories, and drops one whose category is taken out', async () => {
    show('VENUE_LEAD', names, { super_category_id: 'sc1' });
    fireEvent.press(await screen.findByTestId('lead-category_ids-cat1'));
    fireEvent.press(await screen.findByTestId('lead-sub_category_ids-sub1'));
    expect(screen.queryByTestId('lead-sub_category_ids-sub2')).toBeNull();
    expect(screen.queryByTestId('lead-sub_category_ids-sub3')).toBeNull();
    expect(values()).toMatchObject({ category_ids: ['cat1'], sub_category_ids: ['sub1'] });

    fireEvent.press(screen.getByTestId('lead-category_ids-cat2'));
    expect(values().sub_category_ids).toEqual(['sub1']);
    fireEvent.press(screen.getByTestId('lead-category_ids-cat1'));
    await waitFor(() => expect(values().sub_category_ids).toEqual([]));
    expect(values().category_ids).toEqual(['cat2']);
  });

  it('opens a saved lead without dropping what it holds, a retired sub-category included', async () => {
    show('VENUE_LEAD', names, {
      super_category_id: 'sc1',
      category_ids: ['cat1', 'cat3'],
      sub_category_ids: ['sub1', 'sub3', 'gone'],
    });
    expect(await screen.findByTestId('lead-sub_category_ids-sub1')).toBeOnTheScreen();
    expect(values()).toMatchObject({
      category_ids: ['cat1', 'cat3'],
      sub_category_ids: ['sub1', 'sub3', 'gone'],
    });
  });

  it('clears the categories of another super category, and keeps them for the same one', async () => {
    show('VENUE_LEAD', names, {
      super_category_id: 'sc1',
      category_ids: ['cat1'],
      sub_category_ids: ['sub1'],
    });
    await screen.findByTestId('lead-sub_category_ids-sub1');
    fireEvent.press(screen.getByTestId('lead-super_category_id-sc1'));
    expect(values().category_ids).toEqual(['cat1']);
    fireEvent.press(screen.getByTestId('lead-super_category_id-sc2'));
    await waitFor(() =>
      expect(values()).toMatchObject({
        super_category_id: 'sc2',
        category_ids: [],
        sub_category_ids: [],
      }),
    );
  });

  it('says the categories could not be read, and reads them again', async () => {
    serve([
      [
        CrmAppCategoriesByParentDocument,
        () => {
          throw new Error('offline');
        },
      ],
    ]);
    show('VENUE_LEAD', names, { super_category_id: 'sc1' });
    expect(await screen.findByText('offline')).toBeOnTheScreen();
    serve();
    fireEvent.press(screen.getByTestId('lead-category_ids-failed-retry'));
    expect(await screen.findByTestId('lead-category_ids-cat1')).toBeOnTheScreen();
  });
});

describe('services offered', () => {
  it('waits for the super category', () => {
    show('VENUE_LEAD', ['services_offered']);
    expect(screen.getByTestId('lead-services_offered-waiting')).toHaveTextContent(
      'Pick a super category first; the services list loads from it.',
    );
    expect(callsTo(docs.CrmAppLeadServiceOptionsDocument)).toHaveLength(0);
  });

  it('offers the catalogue of the kind, narrowed to the picked categories', async () => {
    show('CREATOR_LEAD', ['services_offered'], {
      super_category_id: 'sc1',
      category_ids: ['cat1'],
    });
    expect(await screen.findByTestId('lead-services_offered-option-Coaching')).toBeOnTheScreen();
    expect(screen.getByTestId('lead-services_offered-option-Catering')).toBeOnTheScreen();
    expect(screen.queryByTestId('lead-services_offered-option-Projector')).toBeNull();
    expect(callsTo(docs.CrmAppLeadServiceOptionsDocument)[0][1]).toEqual({
      filter: { super_category_id: 'sc1', is_active: true, applies_to_creator: true },
    });
  });

  it('takes a typed service, keeps each description with its service, and drops one with it', async () => {
    show('VENUE_LEAD', ['services_offered'], {
      super_category_id: 'sc1',
      services_offered: [{ service: 'Other', custom_name: 'Live band', description: 'Fridays' }],
    });
    fireEvent.press(await screen.findByTestId('lead-services_offered-option-Catering'));
    fireEvent.changeText(screen.getByTestId('lead-services_offered-input'), 'Photo booth');
    fireEvent.press(screen.getByTestId('lead-services_offered-add'));
    fireEvent.changeText(screen.getByTestId('lead-service-1-description'), 'Veg and Jain');
    fireEvent.changeText(screen.getByTestId('lead-service-2-description'), 'Props included');

    // Taking out the first leaves the others with their own words.
    fireEvent.press(screen.getByTestId('lead-services_offered-picked-Live band'));
    expect(screen.getByTestId('lead-service-0-description').props.value).toBe('Veg and Jain');
    expect(screen.getByTestId('lead-service-1-description').props.value).toBe('Props included');
    expect(values().services_offered).toEqual([
      { service: 'Catering', custom_name: '', description: 'Veg and Jain' },
      { service: 'Photo booth', custom_name: '', description: 'Props included' },
    ]);
  });

  it('says when the category has no catalogue services', async () => {
    serve([[docs.CrmAppLeadServiceOptionsDocument, () => ({ crmServicesOffered: [] })]]);
    show('HOST_LEAD', ['services_offered'], { super_category_id: 'sc1' });
    expect(await screen.findByText(/No catalogue services for this category/)).toBeOnTheScreen();
  });

  it('keeps typing possible when the catalogue could not be read', async () => {
    serve([
      [
        docs.CrmAppLeadServiceOptionsDocument,
        () => {
          throw new Error('offline');
        },
      ],
    ]);
    show('HOST_LEAD', ['services_offered'], { super_category_id: 'sc1' });
    expect(await screen.findByText('offline')).toBeOnTheScreen();
    fireEvent.changeText(screen.getByTestId('lead-services_offered-input'), 'DJ');
    fireEvent.press(screen.getByTestId('lead-services_offered-add'));
    expect(values().services_offered).toEqual([
      { service: 'DJ', custom_name: '', description: '' },
    ]);
  });
});

describe('other social links', () => {
  it('adds and removes rows, and stops at the shared limit', () => {
    show('HOST_LEAD', ['social_links']);
    expect(screen.getByText('No other social links yet.')).toBeOnTheScreen();
    fireEvent.press(screen.getByTestId('lead-social-add'));
    fireEvent.changeText(screen.getByTestId('lead-social-0-name'), 'YouTube');
    fireEvent.changeText(screen.getByTestId('lead-social-0-url'), 'https://youtube.com/@x');
    expect(values().social_links).toEqual([{ name: 'YouTube', url: 'https://youtube.com/@x' }]);
    expect(screen.getByTestId('lead-social-0-name').props.maxLength).toBe(60);
    fireEvent.press(screen.getByTestId('lead-social-0-remove'));
    expect(values().social_links).toEqual([]);
  });

  it('offers no 21st row', () => {
    show('HOST_LEAD', ['social_links'], {
      social_links: Array.from({ length: 20 }, (_, i) => ({ name: `S${i}`, url: 'https://x.in' })),
    });
    expect(screen.getByTestId('lead-social-add')).toBeDisabled();
  });
});

describe('location', () => {
  it('offers only admin cities and the city’s areas, and clears the area with the city', async () => {
    show('VENUE_LEAD', ['city']);
    expect(screen.getByLabelText('Area / Locality: Pick a city first')).toBeDisabled();
    fireEvent.press(screen.getByTestId('lead-city'));
    fireEvent.press(await screen.findByTestId('lead-city-Pune'));
    fireEvent.press(screen.getByTestId('lead-area'));
    expect(screen.queryByTestId('lead-area-Saket')).toBeNull();
    fireEvent.press(screen.getByTestId('lead-area-Baner'));
    expect(values()).toMatchObject({ city: 'Pune', area: 'Baner' });

    // The same city again keeps the area; another one clears it.
    fireEvent.press(screen.getByTestId('lead-city'));
    fireEvent.press(screen.getByTestId('lead-city-Pune'));
    expect(values().area).toBe('Baner');
    fireEvent.press(screen.getByTestId('lead-city'));
    fireEvent.press(screen.getByTestId('lead-city-Delhi'));
    expect(values()).toMatchObject({ city: 'Delhi', area: '' });
  });

  it('shows a city that left the list and the areas of one written in another case', async () => {
    const { unmount } = show('HOST_LEAD', ['city'], { city: 'Atlantis', area: 'Reef' });
    expect(screen.getByLabelText('City: Atlantis')).toBeOnTheScreen();
    expect(values()).toMatchObject({ city: 'Atlantis', area: 'Reef' });
    unmount();
    show('HOST_LEAD', ['city'], { city: 'pune' });
    await waitFor(() => expect(callsTo(CrmAppNearbyLocationsDocument).length).toBeGreaterThan(1));
    fireEvent.press(screen.getByTestId('lead-area'));
    expect(await screen.findByTestId('lead-area-Aundh')).toBeOnTheScreen();
  });

  it('clears the city, and says when the list could not be read', async () => {
    serve([
      [
        CrmAppNearbyLocationsDocument,
        () => {
          throw new Error('offline');
        },
      ],
    ]);
    show('HOST_LEAD', ['city'], { city: 'Pune', area: 'Baner' });
    expect(await screen.findByTestId('lead-places')).toBeOnTheScreen();
    fireEvent.press(screen.getByTestId('lead-city'));
    fireEvent.press(screen.getByTestId('lead-city-none'));
    expect(values()).toMatchObject({ city: '', area: '' });
    serve();
    fireEvent.press(screen.getByTestId('lead-places-retry'));
    await waitFor(() => expect(screen.queryByTestId('lead-places')).toBeNull());
  });
});

describe('choices, tags, switches and numbers', () => {
  it('shows a picked value that left the list, can clear a choice, and needs none for a status', () => {
    show('VENUE_LEAD', ['space_type', 'lead_status', 'amenities'], {
      space_type: 'Rooftop only',
      amenities: ['Parking', 'Helipad'],
    });
    expect(screen.getByTestId('lead-space_type-Rooftop only')).toBeOnTheScreen();
    fireEvent.press(screen.getByTestId('lead-space_type-none'));
    expect(values().space_type).toBe('');
    expect(screen.queryByTestId('lead-lead_status-none')).toBeNull();
    fireEvent.press(screen.getByTestId('lead-amenities-Helipad'));
    fireEvent.press(screen.getByTestId('lead-amenities-AC'));
    expect(values().amenities).toEqual(['Parking', 'AC']);
  });

  it('greys out the stages before the saved status, so a lead only moves forward', () => {
    show('HOST_LEAD', ['lead_status', 'priority'], { lead_status: 'Two', priority: 'Two' });
    expect(screen.getByTestId('lead-lead_status-One')).toHaveProp('aria-disabled', true);
    fireEvent.press(screen.getByTestId('lead-lead_status-One'));
    expect(values().lead_status).toBe('Two');
    // Other choices are never limited this way.
    expect(screen.getByTestId('lead-priority-One')).toHaveProp('aria-disabled', false);
    fireEvent.press(screen.getByTestId('lead-priority-One'));
    expect(values().priority).toBe('One');
  });

  it('leaves every stage open on a new lead', () => {
    show('HOST_LEAD', ['lead_status'], { lead_status: '' });
    expect(screen.getByTestId('lead-lead_status-One')).toHaveProp('aria-disabled', false);
    expect(screen.getByTestId('lead-lead_status-Two')).toHaveProp('aria-disabled', false);
  });

  it('switches yes/no fields and keeps typed tags', () => {
    show('HOST_LEAD', ['need_venue', 'tags']);
    fireEvent.press(screen.getByTestId('lead-need_venue'));
    expect(values().need_venue).toBe(true);
    fireEvent.changeText(screen.getByTestId('lead-tags-input'), 'VIP');
    fireEvent(screen.getByTestId('lead-tags-input'), 'blur');
    expect(values().tags).toEqual(['VIP']);
  });

  it('opens the number pad for counts and charges, the decimal pad for a rate', () => {
    show('VENUE_LEAD', ['expected_charges', 'capacity_min', 'website']);
    expect(screen.getByTestId('lead-expected_charges').props.keyboardType).toBe('number-pad');
    expect(screen.getByTestId('lead-capacity_min').props.keyboardType).toBe('number-pad');
    expect(screen.getByTestId('lead-website').props.keyboardType).toBe('url');
    screen.unmount();
    show('CREATOR_LEAD', ['engagement_rate']);
    expect(screen.getByTestId('lead-engagement_rate').props.keyboardType).toBe('decimal-pad');
    fireEvent.changeText(screen.getByTestId('lead-engagement_rate'), '4.5');
    expect(values().engagement_rate).toBe('4.5');
  });
});

describe('dates', () => {
  const pickDay = (day: Date) =>
    (DateTimePickerAndroid.open as jest.Mock).mockImplementationOnce(({ onChange }) =>
      onChange({ type: 'set' }, day),
    );

  it('takes any day as the follow-up, with the usual ones a tap away', async () => {
    show('HOST_LEAD', ['next_follow_up_date']);
    expect(screen.getByText('No follow-up set')).toBeOnTheScreen();
    pickDay(new Date(2027, 1, 17, 15, 30));
    fireEvent.press(screen.getByTestId('lead-next_follow_up_date'));
    await waitFor(() =>
      expect(values().next_follow_up_date).toBe(new Date(2027, 1, 17).toISOString()),
    );
    fireEvent.press(screen.getByTestId('follow-up-3'));
    const inThree = new Date();
    inThree.setDate(inThree.getDate() + 3);
    inThree.setHours(0, 0, 0, 0);
    expect(values().next_follow_up_date).toBe(inThree.toISOString());
    fireEvent.press(screen.getByTestId('lead-next_follow_up_date-clear'));
    expect(values().next_follow_up_date).toBeNull();
  });

  it('sets and clears the preferred event date', async () => {
    show('HOST_LEAD', ['preferred_event_date']);
    expect(screen.queryByTestId('lead-preferred_event_date-clear')).toBeNull();
    pickDay(new Date(2027, 0, 2));
    fireEvent.press(screen.getByTestId('lead-preferred_event_date'));
    await waitFor(() =>
      expect(values().preferred_event_date).toBe(new Date(2027, 0, 2).toISOString()),
    );
    fireEvent.press(screen.getByTestId('lead-preferred_event_date-clear'));
    expect(values().preferred_event_date).toBeNull();
  });
});

describe('linked host leads', () => {
  const page = (rows: unknown[], total = rows.length) => ({ hostLeadsTable: { rows, total } });

  it('finds hosts on the server, links them and takes one out', async () => {
    serve([
      [
        docs.CrmAppHostLeadPickDocument,
        () =>
          page([
            {
              id: 'h1',
              host_name: 'Run Club',
              host_type: 'Community',
              city: 'Pune',
              lead_status: 'New',
            },
            { id: 'h2', host_name: 'Yoga Co', host_type: null, city: null, lead_status: 'New' },
          ]),
      ],
    ]);
    show('VENUE_LEAD', ['linked_host_ids'], {
      linked_host_ids: ['h9'],
      linked_hosts: [{ id: 'h9', host_name: 'Chess Night' }],
    });
    expect(screen.getByText('Chess Night')).toBeOnTheScreen();
    expect(callsTo(docs.CrmAppHostLeadPickDocument)).toHaveLength(0);
    fireEvent.press(screen.getByTestId('lead-linked-pick'));
    fireEvent.press(await screen.findByLabelText('Run Club · Community · Pune · New'));
    expect(values().linked_host_ids).toEqual(['h9', 'h1']);
    expect(screen.getByTestId('lead-host-h1')).toBeChecked();

    fireEvent.changeText(screen.getByTestId('lead-host-search'), 'yoga');
    await waitFor(() =>
      expect(callsTo(docs.CrmAppHostLeadPickDocument).at(-1)?.[1]).toEqual({
        query: { search: 'yoga', page: 1, page_size: 25 },
      }),
    );
    fireEvent.press(screen.getByTestId('lead-linked-sheet-close'));
    fireEvent.press(screen.getByTestId('lead-linked-h9-remove'));
    expect(values().linked_host_ids).toEqual(['h1']);
  });

  it('reads the next page, and says when nothing matches', async () => {
    serve([
      [
        docs.CrmAppHostLeadPickDocument,
        ({ query }) =>
          (query as { page: number }).page === 1
            ? page([{ id: 'h1', host_name: 'Run Club' }], 2)
            : page([{ id: 'h2', host_name: 'Yoga Co' }], 2),
      ],
    ]);
    const { unmount } = show('VENUE_LEAD', ['linked_host_ids']);
    fireEvent.press(screen.getByTestId('lead-linked-pick'));
    fireEvent.press(await screen.findByTestId('lead-host-more'));
    expect(await screen.findByTestId('lead-host-h2')).toBeOnTheScreen();
    expect(screen.queryByTestId('lead-host-more')).toBeNull();
    unmount();

    serve([[docs.CrmAppHostLeadPickDocument, () => page([])]]);
    show('VENUE_LEAD', ['linked_host_ids']);
    fireEvent.press(screen.getByTestId('lead-linked-pick'));
    expect(await screen.findByText('No host leads match.')).toBeOnTheScreen();
  });
});

describe('a field with no options of its own', () => {
  it('says nothing about an unpicked super category’s categories', () => {
    show('ECOMM_LEAD', ['category_ids']);
    expect(screen.getByText('form')).toBeOnTheScreen();
    expect(screen.queryByTestId('lead-category_ids')).toBeNull();
    expect(request).not.toHaveBeenCalled();
  });
});
