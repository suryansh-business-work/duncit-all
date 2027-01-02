import { describe, expect, it } from 'vitest';
import { hostVenueFixDefaults, hostVenueFixInput, makeHostVenueFixSchema } from '../src/schemas/host-venue-fix';

const stored = {
  name: 'Chai Courtyard',
  address: '7 Vibhuti Khand',
  landmark: 'By the mall',
  google_place_id: null,
  image_urls: ['https://img/a.jpg', 'https://img/b.jpg'],
};
const schema = makeHostVenueFixSchema((key) => `t:${key}`);

describe('correcting a rejected external venue', () => {
  it('opens on what the pod holds', () => {
    expect(hostVenueFixDefaults(stored)).toEqual({
      own_venue_name: 'Chai Courtyard',
      own_venue_address: '7 Vibhuti Khand',
      own_venue_landmark: 'By the mall',
      own_venue_place_id: '',
      own_venue_images: 'https://img/a.jpg\nhttps://img/b.jpg',
    });
    expect(hostVenueFixDefaults({ ...stored, google_place_id: 'gp1' }).own_venue_place_id).toBe('gp1');
  });

  it('names every field the server would refuse, in the reader’s language', () => {
    const parsed = schema.safeParse({ ...hostVenueFixDefaults(stored), own_venue_name: '', own_venue_address: '' });
    expect(parsed.error?.issues.map((issue) => [issue.path[0], issue.message])).toEqual([
      ['own_venue_name', 't:mweb.createPod.ownVenue.validation.name'],
      ['own_venue_address', 't:mweb.createPod.ownVenue.validation.address'],
    ]);
    expect(schema.safeParse(hostVenueFixDefaults(stored)).success).toBe(true);
  });

  it('needs no typed address once a Google place is linked', () => {
    const values = { ...hostVenueFixDefaults(stored), own_venue_address: '', own_venue_place_id: 'gp1' };
    expect(schema.safeParse(values).success).toBe(true);
    expect(hostVenueFixInput(values)).toEqual({
      name: 'Chai Courtyard',
      address: '',
      landmark: 'By the mall',
      google_place_id: 'gp1',
      image_urls: ['https://img/a.jpg', 'https://img/b.jpg'],
    });
  });
});
