import { axesOf, optionValuesOf, optionsOf, photosOf, variantFacetValues } from '../../store.options';

const v = (option_label: string, images: string[] = []) => ({ option_label, images });

describe('what a product’s versions differ by', () => {
  const coats = [v('Red / S', ['red.jpg']), v('Red / M'), v('Blue / S'), v('Blue / M', ['blue.jpg'])];

  it('splits colour and size into two rows, each value once', () => {
    expect(optionsOf('Colour / Size', coats)).toEqual([
      { name: 'Colour', values: ['Red', 'Blue'] },
      { name: 'Size', values: ['S', 'M'] },
    ]);
    expect(optionValuesOf(axesOf('Colour / Size', coats), 'Blue / M')).toEqual([{ name: 'Colour', value: 'Blue' }, { name: 'Size', value: 'M' }]);
  });

  it('keeps one row when a label does not have both parts, or nothing is named', () => {
    expect(optionsOf('Colour / Size', [v('Red / S'), v('Plain')])).toEqual([{ name: 'Colour / Size', values: ['Red / S', 'Plain'] }]);
    expect(optionsOf('Size', [v('1 / 2 kg')])).toEqual([{ name: 'Size', values: ['1 / 2 kg'] }]);
    expect(optionsOf('Colour / ', [v('Red / S')])).toEqual([{ name: 'Colour / ', values: ['Red / S'] }]);
    expect(optionsOf('Size', [])).toEqual([]);
    expect(axesOf(undefined as never, [v('S')])).toEqual([undefined]);
  });

  it('shows one size’s photos for the same colour in every size, and never another colour’s', () => {
    expect(photosOf('Colour / Size', coats, coats[1])).toEqual(['red.jpg']);
    expect(photosOf('Colour / Size', coats, coats[2])).toEqual(['blue.jpg']);
    expect(photosOf('Colour / Size', coats, coats[0])).toEqual(['red.jpg']);
    expect(photosOf('Size', [v('S', ['s.jpg']), v('M')], v('M'))).toEqual([]);
    expect(photosOf('Color', [v('Red'), v('Blue', ['b.jpg'])], v('Red'))).toEqual([]);
    expect(photosOf('Size', [], { option_label: 'S', images: undefined as never })).toEqual([]);
    expect(photosOf('Colour', [{ option_label: 'Red', images: undefined as never }], v('Red'))).toEqual([]);
  });

  it('offers colours and sizes to filter by, but not pack weights', () => {
    expect(variantFacetValues('colour', 'Colour / Size', coats)).toEqual([{ label: 'Red', slug: 'red' }, { label: 'Blue', slug: 'blue' }]);
    expect(variantFacetValues('size', 'Size', [v('S'), v('3 kg'), v('Small (350 ml)'), v('')])).toEqual([{ label: 'S', slug: 's' }]);
    expect(variantFacetValues('size', 'Pack size', [v('100 g')])).toEqual([]);
  });
});
