import { addressesIn, venueNamed } from '../../strategicMap.address';

describe('addressesIn', () => {
  it.each([
    ['a pin followed by the clock', 'Game night!\n📍 Doolally Andheri, Bombay @godoolally 🕙 7 pm onwards', ['Doolally Andheri, Bombay']],
    ['a pin whose line opens with the date', '📍 7 Dec • Brekka ( Kisan Bazar, Gomti Nagar. Lucknow ) 🎟️ link in bio', ['Brekka, Kisan Bazar, Gomti Nagar, Lucknow']],
    ['a park with a calendar after it', '📍 Begum Hazrat Mahal Park, Lucknow 📅 Sunday', ['Begum Hazrat Mahal Park, Lucknow']],
    ['a written label', 'Venue: The Little House, Yari Road | Sat 5:30 pm', ['The Little House, Yari Road']],
    ['a label whose address is on the next line', 'Address:\nShop 4, Hill Road, Bandra', ['Shop 4, Hill Road, Bandra']],
    ['two posts in one text', '📍 Cat Cafe Studio, Versova\n📌 Mukti Manch, Andheri #play', ['Cat Cafe Studio, Versova', 'Mukti Manch, Andheri']],
  ])('reads %s', (_what, text, expected) => {
    expect(addressesIn(text)).toEqual(expected);
  });

  it.each([
    ['no marker at all', 'See you at Doolally Andheri this Sunday'],
    ['a marker with only a date', '📍 12th January 2026, Friday 6:30 pm'],
    ['a marker with nothing after it', 'Where:'],
    ['a marker with only a link', '📍 https://maps.app.goo.gl/abc @someone'],
    ['a word too short to be an address', '📍 Goa'],
  ])('finds none in %s', (_what, text) => {
    expect(addressesIn(text)).toEqual([]);
  });

  it('drops the stray dots, colons, semicolons and dashes at either end of each part', () => {
    expect(addressesIn('📍 : - Hill Road ; , Bandra - ')).toEqual(['Hill Road, Bandra']);
    expect(addressesIn('📍 ;;; - . Hill Road –– , – Bandra :: ')).toEqual(['Hill Road, Bandra']);
  });

  it('names an address once however often it is posted, and cuts an endless one', () => {
    expect(addressesIn('📍 Hill Road, Bandra\n📍 Hill Road, Bandra')).toEqual(['Hill Road, Bandra']);
    expect(addressesIn(`📍 ${'Long Street '.repeat(40)}`)[0]).toHaveLength(160);
  });
});

describe('venueNamed', () => {
  const venue = (name: string, area: string, city = 'Mumbai') => ({ name, area, city });
  const doolally = venue('Doolally Taproom - Andheri', 'Andheri West');
  const bandra = venue('Doolally Taproom - Bandra', 'Bandra West');

  it('finds the venue whose own name and area the address carries', () => {
    expect(venueNamed('Doolally Andheri, Bombay', [bandra, doolally])).toBe(doolally);
  });

  it('prefers the fuller name over a shorter one that also fits', () => {
    const chain = venue('Doolally', 'Andheri West');
    expect(venueNamed('Doolally Andheri, Bombay', [chain, doolally])).toBe(doolally);
  });

  it('names nobody when two venues fit equally well', () => {
    expect(venueNamed('Doolally Andheri, Bombay', [doolally, venue('Doolally Cafe Andheri', 'Andheri East')])).toBeNull();
  });

  it('names nobody when the place disagrees, the name is too short, or is only a kind of place', () => {
    expect(venueNamed('Doolally Andheri', [venue('Doolally Andheri', 'Koramangala', 'Bengaluru')])).toBeNull();
    expect(venueNamed('Ox, Andheri West', [venue('Ox', 'Andheri West')])).toBeNull();
    expect(venueNamed('The Cafe, Andheri West', [venue('The Cafe', 'Andheri West')])).toBeNull();
    expect(venueNamed('Somewhere else', [])).toBeNull();
  });
});
