import { memo } from 'react';
import { MaterialIcons } from '@expo/vector-icons';
import { Text, XStack, YStack, useTheme } from 'tamagui';

import { SURFACE } from '@/components/surface';
import { MOBILE } from '@/constants/design';
import { movePlace, moveScore } from '@/features/lead-move/moveColumns';
import type { LeadToMove } from '@/features/lead-move/useMoveLeads';
import { displayDay } from '@/features/leads-list/listColumns';
import { useTranslation } from '@/hooks/useTranslation';
import { haptics } from '@/services/haptics';

interface Props {
  row: LeadToMove;
  ticked: boolean;
  onToggle: (id: string) => void;
}

/** One lead to pick, as a tick box: who, where and how far along, whose and how good, and when it was added. */
function MoveLeadRowImpl({ row, ticked, onToggle }: Readonly<Props>) {
  const { t } = useTranslation();
  const theme = useTheme();
  const place = movePlace(row);
  const rounded = moveScore(row);
  const score = rounded ? `${t('crm.moveLeads.colScore')}: ${rounded}` : '';
  const added = displayDay(row.created_at);
  const toggle = () => {
    haptics.tap();
    onToggle(row.id);
  };
  return (
    <XStack
      role="checkbox"
      aria-checked={ticked}
      aria-label={row.name}
      onPress={toggle}
      alignItems="center"
      gap="$3"
      minHeight={MOBILE.touch}
      {...SURFACE}
      borderColor={ticked ? '$primary' : SURFACE.borderColor}
      pressStyle={{ backgroundColor: '$soft' }}
      testID={`move-lead-${row.id}`}
    >
      <MaterialIcons
        name={ticked ? 'check-box' : 'check-box-outline-blank'}
        size={MOBILE.icon}
        color={ticked ? theme.primary?.val : theme.muted?.val}
      />
      <YStack flex={1} gap="$0.5">
        <Text fontWeight="700" numberOfLines={1}>
          {row.name}
        </Text>
        <Text color="$muted" fontSize="$2">
          {[place, row.lead_status].filter(Boolean).join(' · ')}
        </Text>
        <Text color="$muted" fontSize="$2">
          {[row.assigned_to || t('crm.moveLeads.unassigned'), score].filter(Boolean).join(' · ')}
        </Text>
        {added ? (
          <Text color="$muted" fontSize="$2">
            {`${t('crm.moveLeads.colCreated')}: ${added}`}
          </Text>
        ) : null}
      </YStack>
    </XStack>
  );
}

/** Memoised: ticking one lead re-renders only its own card. */
export const MoveLeadRow = memo(MoveLeadRowImpl);
