import { screen } from '@testing-library/react-native';
import { Text } from 'react-native';

import { CategoryMark } from '@/components/CategoryMark';
import { ImagePill } from '@/components/home/PodCardParts';
import { VibeCategoryTab, VibeChipMark } from '@/components/home/VibeCategoryTab';
import { SupportTopics } from '@/components/support/SupportTopics';
import { renderWithProviders } from '@/utils/test-utils';

jest.mock('@/hooks/useThemeColors', () => ({
  useThemeColors: () => ({ accent: '#aa0000', muted: '#777777', onPrimary: '#ffffff' }),
}));

const LINE = 'https://ik.test/categories/line_icons/games.png';
const PHOTO = 'https://ik.test/categories/games.png';

const tintOf = (testID: string) => screen.getByTestId(testID).props.tintColor;

describe('line icons follow the theme', () => {
  it.each([
    [false, '#aa0000'],
    [true, '#ffffff'],
  ])('paints a category tile’s line icon (selected: %s)', (selected, colour) => {
    renderWithProviders(
      <VibeCategoryTab
        testID="tile"
        label="Games"
        icon={LINE}
        selected={selected}
        onPress={jest.fn()}
      />,
    );
    expect(tintOf('tile-image')).toBe(colour);
  });

  it('paints a chip’s and a search tile’s line icon, and leaves a photo alone', () => {
    renderWithProviders(
      <>
        <VibeChipMark testID="chip" icon={LINE} selected={false} />
        <CategoryMark testID="mark" icon={LINE} size={22} tint="#123456" />
        <VibeCategoryTab
          testID="photo"
          label="Games"
          icon={PHOTO}
          selected={false}
          onPress={jest.fn()}
        />
        <CategoryMark testID="plain" icon={PHOTO} size={22} tint="#123456" />
        <Text>done</Text>
      </>,
    );
    expect(tintOf('chip-image')).toBe('#aa0000');
    expect(tintOf('mark-image')).toBe('#123456');
    expect(tintOf('photo-image')).toBeUndefined();
    expect(tintOf('plain-image')).toBeUndefined();
  });

  it.each([
    [LINE, '#aa0000'],
    [PHOTO, undefined],
  ])('tints the pill on a photo for %s', (icon, colour) => {
    const view = renderWithProviders(<ImagePill label="Games" icon={icon} maxWidth={200} />);
    const image = view.UNSAFE_root.findAll((node) => node.props.source?.uri === icon)[0];
    expect(image?.props.tintColor).toBe(colour);
  });

  it.each([
    [LINE, '#aa0000'],
    [PHOTO, undefined],
  ])('tints a help topic’s icon for %s', (icon, colour) => {
    const groups = [{ super_category: { id: 's1', name: 'Pets', icon }, faqs: [] }];
    const view = renderWithProviders(
      <SupportTopics groups={groups as never} onOpenTopic={jest.fn()} />,
    );
    const image = view.UNSAFE_root.findAll((node) => node.props.source?.uri === icon)[0];
    expect(image?.props.tintColor).toBe(colour);
  });
});
