import { memo } from 'react';
import { MaterialIcons } from '@expo/vector-icons';
import { isLowQualityLead } from '@duncit/forms/schemas';
import { Text, XStack, YStack, useTheme } from 'tamagui';

import { LeadAvatar } from '@/components/LeadAvatar';
import { IconButton } from '@/components/mobile/IconButton';
import { SURFACE } from '@/components/surface';
import { ToneChip } from '@/components/ToneChip';
import { MOBILE } from '@/constants/design';
import type { LeadFact } from '@/features/leads-list/cardFacts';
import type { LeadListRow as Row } from '@/features/leads-list/listKinds';
import { useTranslation } from '@/hooks/useTranslation';
import type { EmailStatuses } from '@/screens/lead/tabs/contacts/useEmailStatuses';
import { haptics } from '@/services/haptics';
import { LeadListRowDistance, LeadListRowFacts } from './LeadListRowFacts';
import { LeadListRowMatched } from './LeadListRowMatched';
import { LeadListRowQuality } from './LeadListRowQuality';

interface Props {
  row: Row;
  /** Which facts the card shows (Show on cards). */
  facts: ReadonlySet<LeadFact>;
  statuses: EmailStatuses;
  /** Leads are being selected: a tap ticks the card instead of opening the lead. */
  selecting: boolean;
  ticked: boolean;
  onOpen: (row: Row) => void;
  /** Rings the primary contact's mobile on the CRM call line. */
  onCall: (row: Row, number: string) => void;
  /** Opens the row's actions sheet (Edit, Delete…); a long press on the card does too. */
  onMore: (row: Row) => void;
  /** The score's breakdown. */
  onQuality: (row: Row) => void;
  onToggle: (id: string) => void;
}

/** The duplicate lead's mark, in words a screen reader hears too. */
function DuplicateMark() {
  const { t } = useTranslation();
  const theme = useTheme();
  return (
    <XStack
      aria-label={`${t('crm.duplicates.rowLabel')}: ${t('crm.duplicates.rowHint')}`}
      alignItems="center"
      gap="$1"
    >
      <MaterialIcons name="content-copy" size={14} color={theme.danger?.val} />
      <ToneChip label={t('crm.duplicates.rowLabel')} tone="error" testID="lead-duplicate-chip" />
    </XStack>
  );
}

/** Who the lead is and how to reach them; a tick box and no buttons while leads are being selected. */
function RowHead({
  row,
  selecting,
  ticked,
  onCall,
  onMore,
}: Readonly<Pick<Props, 'row' | 'selecting' | 'ticked' | 'onCall' | 'onMore'>>) {
  const { t } = useTranslation();
  const theme = useTheme();
  const mobile = row.contacts[0]?.mobile_number ?? '';
  return (
    <XStack gap="$3" alignItems="center">
      {selecting ? (
        <XStack
          width={MOBILE.touch}
          height={MOBILE.touch}
          alignItems="center"
          justifyContent="center"
        >
          <MaterialIcons
            name={ticked ? 'check-box' : 'check-box-outline-blank'}
            size={MOBILE.icon}
            color={ticked ? theme.primary?.val : theme.muted?.val}
          />
        </XStack>
      ) : (
        <LeadAvatar name={row.name} size={MOBILE.avatar} />
      )}
      <YStack flex={1} gap="$0.5">
        <Text fontWeight="700" numberOfLines={1}>
          {row.name}
        </Text>
        <Text color="$muted" fontSize="$2">
          {mobile || t('crmApp.common.dash')}
        </Text>
      </YStack>
      {mobile && !selecting ? (
        <IconButton
          icon={{ name: 'phone' }}
          variant="filled"
          label={t('crm.leadDetail.callNumber', { vars: { number: mobile } })}
          onPress={() => onCall(row, mobile)}
          testID={`lead-list-call-${row.id}`}
        />
      ) : null}
      {selecting ? null : (
        <IconButton
          icon={{ name: 'more-vert' }}
          label={t('crmApp.mobile.moreActionsFor', { vars: { name: row.name } })}
          onPress={() => onMore(row)}
          testID={`lead-list-more-${row.id}`}
        />
      )}
    </XStack>
  );
}

/**
 * One lead on a kind's listing — the portal table's row as a mobile card:
 * who and how to reach them first, status and score next, the facts the person
 * chose under it. Call sits at the thumb's side; Edit and Delete live in the ⋯
 * sheet so a stray tap cannot delete. A lead scoring below 50 has a red card
 * (as the portal's red row); a missing phone never does.
 */
function LeadListRowImpl(props: Readonly<Props>) {
  const { row, facts, statuses, selecting, ticked, onOpen, onMore, onQuality, onToggle } = props;
  const duplicate = Boolean(row.is_duplicate);
  const low = isLowQualityLead(row.quality?.score);
  const edge = low ? '$danger' : SURFACE.borderColor;
  const toggle = () => {
    haptics.tap();
    onToggle(row.id);
  };
  const more = () => {
    haptics.heavy();
    onMore(row);
  };
  return (
    <YStack
      {...SURFACE}
      gap="$2"
      borderColor={ticked ? '$primary' : edge}
      backgroundColor={low ? '$dangerSoft' : SURFACE.backgroundColor}
      role={selecting ? 'checkbox' : 'button'}
      aria-checked={selecting ? ticked : undefined}
      aria-label={row.name}
      onPress={selecting ? toggle : () => onOpen(row)}
      onLongPress={selecting ? undefined : more}
      pressStyle={{ backgroundColor: low ? '$dangerSoft' : '$soft' }}
      testID={`lead-list-row-${row.id}`}
    >
      <RowHead
        row={row}
        selecting={selecting}
        ticked={ticked}
        onCall={props.onCall}
        onMore={onMore}
      />
      {duplicate ? <DuplicateMark /> : null}
      <LeadListRowDistance row={row} facts={facts} />
      <LeadListRowQuality row={row} facts={facts} onQuality={selecting ? undefined : onQuality} />
      <LeadListRowFacts row={row} facts={facts} statuses={statuses} />
      <LeadListRowMatched matched={row.matched_user ?? null} facts={facts} />
    </YStack>
  );
}

/** Memoised: paging in more leads re-renders only the new cards. */
export const LeadListRow = memo(LeadListRowImpl);
