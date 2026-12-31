import { XStack } from 'tamagui';

import { HeaderLocationRow } from './HeaderLocationRow';

interface Props {
  minimal: boolean;
  onOpenLocation: () => void;
}

/**
 * Row one's left side: the location pill, with the whole width to itself. A
 * studio header keeps it — a host/venue/club account still browses a city — and
 * the studio itself is named in the menu. The survey header (`minimal`) has no
 * city to browse yet and shows nothing. mWeb twin: HeaderLeading.
 */
export function HeaderLeading({ minimal, onOpenLocation }: Readonly<Props>) {
  if (minimal) return <XStack flex={1} />;
  return (
    <XStack alignItems="center" flex={1} minWidth={0}>
      <HeaderLocationRow onOpen={onOpenLocation} />
    </XStack>
  );
}
