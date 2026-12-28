import { blankRegisterVenueValues, registerVenueSchema, SECTION_FIELDS, toStep1Input, type RegisterVenueValues } from '@duncit/venue-registration';
import { defineDemo, defineDemos } from '../types';

export default defineDemos('venue-registration', [
  defineDemo<RegisterVenueValues>({
    id: 'validate',
    title: 'A venue application, and what each section still lacks',
    note: 'Clear a field and its section is named. The type, the spaces and the food are not asked here: they have their own Venue Options pages.',
    mock: {
      ...blankRegisterVenueValues,
      venue_name: 'Court Yard Badminton',
      description: 'Four synthetic courts with changing rooms and parking.',
      cover_image_url: 'https://ik.imagekit.io/duncit/venues/court-yard.jpg',
      address_line1: '12, 80 Feet Road',
      location_id: 'loc-bengaluru',
      state: 'Karnataka',
      state_code: 'KA',
      city: 'Bengaluru',
      locality: 'Indiranagar',
      postal_code: '560038',
    },
    compute: (mock) => {
      const checked = registerVenueSchema().safeParse(mock);
      const issues = checked.error?.issues ?? [];
      const broken = new Set(issues.map((issue) => String(issue.path[0])));
      return {
        'Can be submitted': checked.success,
        'Sections that are not complete': Object.entries(SECTION_FIELDS)
          .filter(([, fields]) => fields.some((field) => broken.has(field)))
          .map(([section]) => section),
        Errors: issues.map((issue) => `${issue.path.join('.')} — ${issue.message}`),
        'What the first save sends': toStep1Input(mock),
      };
    },
  }),
]);
