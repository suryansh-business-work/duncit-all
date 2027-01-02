import type { ComponentProps } from 'react';
import MenuSection from '../MenuSection';
import LoyaltyArt from './LoyaltyArt';
import LoyaltyCaption from './LoyaltyCaption';
import LoyaltyShine from './LoyaltyShine';
import { useLoyaltyTeaser } from './useLoyaltyTeaser';

/**
 * The Loyalty card: closed, it draws the eye with what there is to earn — the
 * referral coins and the cheapest gift card — until it has been opened once.
 * Native twin: Sidebar/loyalty/LoyaltySidebarSection.
 */
export default function LoyaltyMenuSection({
  items,
  ...section
}: Readonly<ComponentProps<typeof MenuSection> & { items: readonly string[] }>) {
  const { line, moving, rest } = useLoyaltyTeaser(items);
  const teaser = line
    ? {
        art: <LoyaltyArt face={line.face} moving={moving} />,
        caption: <LoyaltyCaption line={line} moving={moving} />,
        shine: moving ? <LoyaltyShine face={line.face} /> : null,
      }
    : null;

  return <MenuSection {...section} teaser={teaser} onOpen={rest} />;
}
