import { useMemo } from 'react';
import { useNavigation, type NavigationProp } from '@react-navigation/native';

import type { LeadKind } from '@/features/leads/leadKinds';
import type { LeadListRow as Row } from '@/features/leads-list/listKinds';
import type { AppStackParamList } from '@/navigation/types';

/** Kinds whose catalogue the portal's "Manage services" button opens. */
const WITH_SERVICES: ReadonlySet<LeadKind> = new Set(['VENUE_LEAD', 'HOST_LEAD', 'ECOMM_LEAD']);

/** Everywhere a kind's listing leads to. One object per kind, so the memoised cards keep their handlers. */
export function useLeadListNavigation(kind: LeadKind) {
  const navigation = useNavigation<NavigationProp<AppStackParamList>>();
  return useMemo(
    () => ({
      navigation,
      open: (row: Row) => navigation.navigate('LeadDetail', { kind, id: row.id }),
      openQuality: (row: Row) =>
        navigation.navigate('LeadDetail', { kind, id: row.id, tab: 'quality' }),
      call: (row: Row, to: string) =>
        navigation.navigate('Call', {
          kind,
          id: row.id,
          to,
          leadName: row.name,
          contactName: row.name,
        }),
      edit: (row: Row) => navigation.navigate('LeadEditor', { kind, id: row.id }),
      logNote: (row: Row) => navigation.navigate('AddNote', { kind, id: row.id, name: row.name }),
      followUp: (row: Row) =>
        navigation.navigate('AddReminder', { kind, id: row.id, name: row.name }),
      create: () => navigation.navigate('LeadEditor', { kind }),
      services: WITH_SERVICES.has(kind) ? () => navigation.navigate('ServicesOffered') : undefined,
    }),
    [navigation, kind],
  );
}
