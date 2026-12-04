import type { ReactNode } from 'react';
import { Text, XStack } from 'tamagui';

import { SurfaceCard } from '@/components/SurfaceCard';

interface Props {
  /** The glyph beside the title, in the brand colour — MUI SectionCard's `icon`. */
  icon: ReactNode;
  title: string;
  testID: string;
  children: ReactNode;
}

/** One card of the club WhatsApp screen: an icon, a heading, then its content — the twin of `SectionCard` in the MUI panel. */
export function WhatsappSection({ icon, title, testID, children }: Readonly<Props>) {
  return (
    <SurfaceCard gap={14} testID={testID}>
      <XStack alignItems="center" gap={8}>
        {icon}
        <Text role="heading" aria-level={2} flex={1} fontSize={16} fontWeight="700" color="$color">
          {title}
        </Text>
      </XStack>
      {children}
    </SurfaceCard>
  );
}

/** A heading inside a card ("Groups", "What to announce"), with its muted hint under it. */
export function WhatsappSubheading({ title, hint }: Readonly<{ title: string; hint?: string }>) {
  return (
    <>
      <Text role="heading" aria-level={3} fontSize={14} fontWeight="700" color="$color">
        {title}
      </Text>
      {hint ? (
        <Text fontSize={13} color="$muted">
          {hint}
        </Text>
      ) : null}
    </>
  );
}
