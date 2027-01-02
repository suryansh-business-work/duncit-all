import { useState } from 'react';
import { Text } from 'tamagui';
import { typography } from '@duncit/auth-tokens';

import { useTranslation } from '@/hooks/useTranslation';

/** Names shown before "+ N more". */
const FIRST_NAMES = 4;

/** Who is booked in: the first few names, then everyone when asked. */
export function LiveGuestNames({ names = [] }: Readonly<{ names?: string[] }>) {
  const { t } = useTranslation();
  const [all, setAll] = useState(false);
  const shown = all ? names : names.slice(0, FIRST_NAMES);
  const hidden = names.length - shown.length;
  return (
    <Text fontSize={typography.size.hint} color="$muted">
      <Text testID="live-guest-names" fontSize={typography.size.hint} color="$muted">
        {names.length === 0 ? t('mweb.liveRoles.noGuests') : shown.join(', ')}
      </Text>
      {hidden > 0 ? ' ' : null}
      {hidden > 0 ? (
        <Text
          testID="live-guests-more"
          role="button"
          tabIndex={0}
          onPress={() => setAll(true)}
          fontSize={typography.size.hint}
          fontWeight="700"
          color="$primary"
        >
          {/* Never broken across two lines. */}
          {t('mweb.liveRoles.moreGuests', { vars: { count: hidden } }).replaceAll(' ', '\u00a0')}
        </Text>
      ) : null}
    </Text>
  );
}
