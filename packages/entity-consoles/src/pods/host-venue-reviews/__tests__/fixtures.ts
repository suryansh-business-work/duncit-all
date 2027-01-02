import type { HostVenueGooglePlace, HostVenueReview, HostVenueReviewRow } from '../queries';

export const POD_ID = '66a0000000000000000000f1';

export const makeRow = (over: Partial<HostVenueReviewRow> = {}) => ({
  __typename: 'HostVenueReviewRow',
  id: POD_ID,
  pod_code: 'POD-000412',
  pod_title: 'Sunday board games',
  host_name: 'Ananya Iyer',
  venue_name: 'The Terrace Room',
  venue_address: '14 Vipul Khand, Gomti Nagar',
  city_name: 'Lucknow',
  pod_date_time: '2027-02-14T12:30:00.000Z',
  submitted_at: '2027-01-02T09:00:00.000Z',
  review_status: 'PENDING',
  ai_confidence: 82,
  google_status: 'FOUND',
  ...over,
});

export const makePlace = (over: Partial<HostVenueGooglePlace> = {}) => ({
  __typename: 'HostVenueGooglePlace',
  place_id: 'ChIJ_terrace',
  name: 'The Terrace Room Cafe',
  address: '14, Vipul Khand 2, Lucknow',
  maps_url: 'https://maps.google.com/?cid=1',
  is_business: true,
  business_status: 'OPERATIONAL',
  photos: [
    {
      __typename: 'HostVenuePlacePhoto',
      url: 'https://photos.example.test/1.jpg',
      author_name: 'R. Verma',
      author_url: 'https://maps.example.test/author',
    },
  ],
  ...over,
});

export const makeReview = (over: Partial<HostVenueReview> = {}, row: Partial<HostVenueReviewRow> = {}) => ({
  __typename: 'HostVenueReview',
  row: makeRow(row),
  landmark: 'Opposite the city library',
  google_place_id: 'ChIJ_terrace',
  image_urls: ['https://cdn.example.test/terrace.jpg'],
  maps_url: 'https://www.google.com/maps/search/?api=1&query=terrace',
  commission_pct: 18,
  ai_summary: 'Two independent listings mention the cafe at this address.',
  ai_checked_at: '2027-01-02T09:01:00.000Z',
  google_checked_at: '2027-01-02T09:01:00.000Z',
  rejection_reason: '',
  rounds: [],
  decided_at: null,
  decided_by_name: '',
  google_place: makePlace(),
  ...over,
});
