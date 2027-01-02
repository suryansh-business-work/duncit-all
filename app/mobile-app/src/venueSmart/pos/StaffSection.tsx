import { useCallback, useState } from 'react';
import { MaterialIcons } from '@expo/vector-icons';
import { Text, XStack, YStack } from 'tamagui';

import { DuncitButton } from '@/components/DuncitButton';
import { PinnedActions } from '@/components/PinnedActions';
import { SurfaceCard } from '@/components/SurfaceCard';
import type { VsPosStaffMemberFragment } from '@/generated/graphql/graphql';
import { fireAndForget } from '@/utils/fire-and-forget';
import { useThemeColors } from '@/hooks/useThemeColors';
import { useTranslation } from '@/hooks/useTranslation';

import { PinDialog } from './PinDialog';
import { SectionTitle } from './PosBits';
import { PosStates } from './PosStates';
import { VsPosStaffDocument } from './queries';
import { StaffDialog } from './StaffDialog';
import { usePosLoad } from './usePosLoad';
import { usePosRequest } from './usePosRequest';

type Person = VsPosStaffMemberFragment;

/** "PIN set", "No PIN yet", "Locked" or "Switched off". */
function pinState(t: (key: string) => string, person: Person) {
  if (!person.active) return t('venueSmartPos.staff.off');
  if (person.pin_locked_until) return t('venueSmartPos.staff.locked');
  return t(person.pin_set ? 'venueSmartPos.staff.pinSet' : 'venueSmartPos.staff.noPin');
}

/** The counter and kitchen people: tap one to change them, set a PIN, or add someone. */
export function StaffSection({ venueId }: Readonly<{ venueId: string }>) {
  const { t } = useTranslation();
  const { onPrimary } = useThemeColors();
  const request = usePosRequest();
  const [editing, setEditing] = useState<Person | null | undefined>(undefined);
  const [pinFor, setPinFor] = useState<Person | null>(null);
  const fetcher = useCallback(
    async () => (await request(VsPosStaffDocument, { venue_id: venueId })).venueStaffMembers,
    [request, venueId],
  );
  const staff = usePosLoad(fetcher, 'settingsStaff');
  const saved = () => {
    setEditing(undefined);
    setPinFor(null);
    fireAndForget(staff.reload());
  };
  return (
    <YStack gap={10}>
      <SectionTitle>{t('venueSmartPos.staff.heading')}</SectionTitle>
      <Text fontSize={13} color="$muted">
        {t('venueSmartPos.staff.hint')}
      </Text>
      <PosStates load={staff} testID="pos-settings-staff">
        {(people) => (
          <YStack gap={10}>
            {people.map((person) => (
              <SurfaceCard
                key={person.id}
                testID={`pos-settings-staff-${person.id}`}
                role="button"
                aria-label={t('venueSmartPos.staff.editLabel', { vars: { name: person.name } })}
                tabIndex={0}
                onPress={() => setEditing(person)}
                opacity={person.active ? 1 : 0.6}
              >
                <XStack justifyContent="space-between" alignItems="center" gap={10}>
                  <YStack flex={1}>
                    <Text fontSize={16} fontWeight="700" color="$color">
                      {person.name}
                    </Text>
                    <Text fontSize={13} color="$muted">
                      {t(`venueSmartPos.role.${person.role}`)}
                    </Text>
                  </YStack>
                  <Text fontSize={13} fontWeight="600" color="$muted">
                    {pinState(t, person)}
                  </Text>
                </XStack>
              </SurfaceCard>
            ))}
            <PinnedActions>
              <DuncitButton
                testID="pos-settings-add-staff"
                label={t('venueSmartPos.staff.add')}
                icon={<MaterialIcons name="add" size={20} color={onPrimary} />}
                size="lg"
                fullWidth
                onPress={() => setEditing(null)}
              />
            </PinnedActions>
          </YStack>
        )}
      </PosStates>
      {editing === undefined ? null : (
        <StaffDialog
          venueId={venueId}
          person={editing}
          onClose={() => setEditing(undefined)}
          onSaved={saved}
          onSetPin={(person) => {
            setEditing(undefined);
            setPinFor(person);
          }}
        />
      )}
      {pinFor ? (
        <PinDialog
          venueId={venueId}
          person={pinFor}
          onClose={() => setPinFor(null)}
          onSaved={saved}
        />
      ) : null}
    </YStack>
  );
}
