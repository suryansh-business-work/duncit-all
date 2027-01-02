import { Children, isValidElement, useRef, useState, type ReactNode } from 'react';
import {
  Animated,
  type LayoutChangeEvent,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
  type ScrollView as RNScrollView,
} from 'react-native';
import { ScrollView, View } from 'tamagui';

import { useReduceMotion } from '@/hooks/useReduceMotion';
import { useThemeColors } from '@/hooks/useThemeColors';
import { useTranslation } from '@/hooks/useTranslation';

import { DepthItem } from './DepthItem';
import { ScrollArrow } from './ScrollArrow';

export interface ScrollRailProps {
  children: ReactNode;
  testID: string;
  gap?: number;
  paddingHorizontal?: number;
  paddingVertical?: number;
  /** Cross-axis alignment of the row; default 'stretch'. */
  alignItems?: 'stretch' | 'flex-start' | 'center' | 'flex-end';
  /** Every scroll of the row, after the arrows have updated (the clickstream's exposure). */
  onScrolled?: (event: NativeSyntheticEvent<NativeScrollEvent>) => void;
  /**
   * The left/right arrow buttons; default true. Turn them off for a row of
   * small chips, where an arrow would sit on top of a chip (the web twin's
   * `arrows` prop). The row still swipes.
   */
  arrows?: boolean;
  /** Entries shrink and fade a little outside the reading place; default false. */
  depth?: boolean;
}

const EDGE_TOLERANCE = 4;
const SCROLL_PAGE_RATIO = 0.85;

/**
 * Native twin of `@duncit/ui`'s `ScrollRail`: a sideways-scrolling row of
 * cards with left/right arrow buttons layered over its edges. Touch already
 * swipes the row; the arrows are an equal-parity control (CLAUDE.md rule 27)
 * that fade individually at whichever edge has nothing left to scroll to.
 */
export function ScrollRail({
  children,
  testID,
  gap = 12,
  paddingHorizontal = 0,
  paddingVertical = 0,
  alignItems = 'stretch',
  onScrolled,
  arrows = true,
  depth = false,
}: Readonly<ScrollRailProps>) {
  const { t } = useTranslation();
  const { surface, color } = useThemeColors();
  const reduceMotion = useReduceMotion();
  const moving = depth && !reduceMotion;
  const scrollX = useRef(new Animated.Value(0)).current;
  const scrollRef = useRef<RNScrollView>(null);
  const containerWidth = useRef(0);
  const contentWidth = useRef(0);
  const offsetX = useRef(0);
  const [overflows, setOverflows] = useState(false);
  const scrollable = arrows && overflows;
  const [canScrollLeft, setCanScrollLeft] = useState(false);
  const [canScrollRight, setCanScrollRight] = useState(false);

  const evaluate = () => {
    setOverflows(contentWidth.current > containerWidth.current + EDGE_TOLERANCE);
    setCanScrollLeft(offsetX.current > EDGE_TOLERANCE);
    setCanScrollRight(
      offsetX.current + containerWidth.current < contentWidth.current - EDGE_TOLERANCE,
    );
  };

  const handleLayout = (event: LayoutChangeEvent) => {
    containerWidth.current = event.nativeEvent.layout.width;
    evaluate();
  };

  const handleContentSizeChange = (width: number) => {
    contentWidth.current = width;
    evaluate();
  };

  const handleScroll = (event: NativeSyntheticEvent<NativeScrollEvent>) => {
    offsetX.current = event.nativeEvent.contentOffset.x;
    evaluate();
    onScrolled?.(event);
  };

  // The depth follows the finger on the native driver; the arrows still hear every scroll.
  const followDepth = Animated.event([{ nativeEvent: { contentOffset: { x: scrollX } } }], {
    useNativeDriver: true,
    listener: handleScroll,
  });
  const Row = moving ? Animated.ScrollView : ScrollView;
  const entries = moving
    ? Children.toArray(children)
        .filter(isValidElement)
        .map((child, index) => (
          <DepthItem
            key={child.key}
            testID={`${testID}-depth-${index}`}
            scrollX={scrollX}
            inset={paddingHorizontal}
          >
            {child}
          </DepthItem>
        ))
    : children;

  const scrollByPage = (direction: 1 | -1) => {
    const target = Math.max(
      0,
      offsetX.current + direction * containerWidth.current * SCROLL_PAGE_RATIO,
    );
    scrollRef.current?.scrollTo({ x: target, animated: true });
  };

  return (
    <View position="relative">
      <Row
        ref={scrollRef}
        horizontal
        showsHorizontalScrollIndicator={false}
        onLayout={handleLayout}
        onContentSizeChange={handleContentSizeChange}
        onScroll={moving ? followDepth : handleScroll}
        scrollEventThrottle={16}
        contentContainerStyle={{ gap, paddingHorizontal, paddingVertical, alignItems }}
        testID={testID}
      >
        {entries}
      </Row>
      {scrollable && (
        <ScrollArrow
          testID={`${testID}-scroll-prev`}
          direction="left"
          label={t('ui.scrollRail.previous')}
          visible={canScrollLeft}
          color={color}
          surface={surface}
          onPress={() => scrollByPage(-1)}
        />
      )}
      {scrollable && (
        <ScrollArrow
          testID={`${testID}-scroll-next`}
          direction="right"
          label={t('ui.scrollRail.next')}
          visible={canScrollRight}
          color={color}
          surface={surface}
          onPress={() => scrollByPage(1)}
        />
      )}
    </View>
  );
}
