import { memo } from 'react';
import { MaterialIcons } from '@expo/vector-icons';
import { Text, XStack, YStack, useTheme } from 'tamagui';

import { SURFACE } from '@/components/surface';
import { MOBILE } from '@/constants/design';
import type { LeadToMove } from '@/features/lead-move/useMoveLeads';
import { useTranslation } from '@/hooks/useTranslation';
import { haptics } from '@/services/haptics';

interface Props {
  row: LeadToMove;
  ticked: boolean;
  onToggle: (id: string) => void;
}

/** One lead to pick, as a tick box: who, where and how far along, then whose and how good. */
function MoveLeadRowImpl({ row, ticked, onToggle }: Readonly<Props>) {
  const { t } = useTranslation();
  const theme = useTheme();
  const place = [row.area, row.city].filter(Boolean).join(', ');
  const score =
    typeof row.quality_score === 'number'
      ? `${t('crm.moveLeads.colScore')}: ${Math.round(row.quality_score)}`
      : '';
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
      </YStack>
    </XStack>
  );
}

/** Memoised: ticking one lead re-renders only its own card. */
export const MoveLeadRow = memo(MoveLeadRowImpl);
