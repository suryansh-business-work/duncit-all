import { MULTIPLE_PLACES, UNATTRIBUTED, attribute, inviteCodeOf, type PlaceBook } from '../../acquisition.places';

const club = (name: string, slug: string, locality: string, city: string, group = '', community = 'CityCommunity') => ({
  name,
  slug,
  locality,
  city,
  group,
  community,
});

const book: PlaceBook = {
  clubs: [
    club('Cricket Champs RNE', 'champs-rne', 'Raj Nagar Extension', 'Ghaziabad', 'RneGroup'),
    club('Cricket Champs RDC', 'champs-rdc', 'Raj Nagar', 'Ghaziabad', 'RdcGroup'),
    club('Cricket Champs Indirapuram', 'champs-indirapuram', 'Indirapuram', 'Ghaziabad', 'IndGroup'),
    club('Cricket Champs Noida', 'champs-noida', 'Sector 62', 'Noida', 'NoidaGroup', 'NoidaCommunity'),
    club('Cricket Champs Lucknow', 'champs-lucknow', '', 'Lucknow', 'LkoGroup', 'LkoCommunity'),
  ],
  links: new Map([
    ['JWM09bXS', { code: 'JWM09bXS', label: 'Ad - WhatsApp group join', destination_url: 'https://chat.whatsapp.com/RneGroup', source: 'INSTAGRAM', medium: 'PAID_SOCIAL', click_count: 3 }],
  ]),
};

it('reads the place from a tracked link that leads to a club’s own group', () => {
  expect(attribute(book, ['https://duncit.com/JWM09bXS'], ['Boost'])).toMatchObject({
    location: 'Raj Nagar Extension, Ghaziabad',
    location_basis: 'LINK',
    group_acquisition: true,
    evidence: ['LINKS_TO_WHATSAPP_GROUP', 'NAME_SAYS_GROUP_JOIN'],
    tracking_links: ['JWM09bXS'],
  });
});

it('reads it from a club page, which is not by itself recruiting for a group', () => {
  expect(attribute(book, ['https://mweb.duncit.com/club/champs-indirapuram/pod/p1'], ['Sunday match'])).toMatchObject({
    location: 'Indirapuram, Ghaziabad',
    location_basis: 'LINK',
    group_acquisition: false,
    evidence: [],
  });
});

it('keeps only the city when the links of one ad point at several of its localities', () => {
  expect(attribute(book, ['https://chat.whatsapp.com/CityCommunity'], [])).toMatchObject({ location: 'Ghaziabad', location_basis: 'LINK' });
});

it('says several places when they are in different cities', () => {
  expect(attribute(book, ['https://chat.whatsapp.com/RneGroup', 'https://chat.whatsapp.com/NoidaGroup'], [])).toMatchObject({
    location: MULTIPLE_PLACES,
    location_basis: 'MULTIPLE',
  });
});

it('falls back to names, reading the longest locality before the one inside it', () => {
  expect(attribute(book, [], ['Raj Nagar Extension join group'])).toMatchObject({
    location: 'Raj Nagar Extension, Ghaziabad',
    location_basis: 'NAME',
    group_acquisition: true,
    evidence: ['NAME_SAYS_GROUP_JOIN'],
  });
  expect(attribute(book, [], ['Raj Nagar evening'])).toMatchObject({ location: 'Raj Nagar, Ghaziabad' });
  expect(attribute(book, [], ['Lucknow cricket'])).toMatchObject({ location: 'Lucknow', location_basis: 'NAME' });
});

it('leaves a place it cannot tell unsaid', () => {
  expect(attribute(book, ['not a url', 'https://example.com/club/champs-rne', 'https://duncit.com/a/b'], ['Weekend fun'])).toMatchObject({
    location: UNATTRIBUTED,
    location_basis: 'NONE',
    group_acquisition: false,
    tracking_links: [],
  });
});

it('reads an invite code only off a WhatsApp group address', () => {
  expect(inviteCodeOf(' https://chat.whatsapp.com/AbC123 ')).toBe('AbC123');
  expect(inviteCodeOf('https://chat.whatsapp.com/')).toBe('');
  expect(inviteCodeOf('https://wa.me/919999999999')).toBe('');
  expect(inviteCodeOf('')).toBe('');
});

it('looks for a topic in names, link labels, addresses and the linked club’s name', () => {
  const { searched } = attribute(book, ['https://chat.whatsapp.com/RneGroup'], ['Evening ad']);
  expect(searched).toContain('cricket champs rne');
  expect(searched).toContain('evening ad');
});
