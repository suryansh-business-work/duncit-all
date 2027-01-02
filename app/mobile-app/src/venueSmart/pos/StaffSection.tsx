import { useCallback, useState } from 'react';
import { MaterialIcons } from '@expo/vector-icons';
import { Text, YStack } from 'tamagui';

import { DuncitButton } from '@/components/DuncitButton';
import { PinnedActions } from '@/components/PinnedActions';
import { SurfaceCard } from '@/components/SurfaceCard';
import type { VsPosStaffMemberFragment } from '@/generated/graphql/graphql';
import { fireAndForget } from '@/utils/fire-and-forget';
import { useThemeColors } from '@/hooks/useThemeColors';
import { useTranslation } from '@/hooks/useTranslation';

import { PinDialog } from './PinDialog';
import { PosStates } from './PosStates';
import { VsPosStaffDocument } from './queries';
import { SettingsRow } from './SettingsRow';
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

/** A person's first letter on the soft disc, in place of a picture. */
function Initial({ name }: Readonly<{ name: string }>) {
  return (
    <YStack
      width={40}
      height={40}
      borderRadius={999}
      backgroundColor="$soft"
      alignItems="center"
      justifyContent="center"
    >
      <Text fontSize={16} fontWeight="700" color="$accent" aria-hidden>
        {name.charAt(0).toUpperCase()}
      </Text>
    </YStack>
  );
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
    <YStack gap={8}>
      <Text fontSize={13} color="$muted">
        {t('venueSmartPos.staff.hint')}
      </Text>
      <PosStates load={staff} testID="pos-settings-staff">
        {(people) => (
          <YStack gap={8}>
            {people.length === 0 ? null : (
              <SurfaceCard padding={0} overflow="hidden">
                {people.map((person, index) => (
                  <SettingsRow
                    key={person.id}
                    testID={`pos-settings-staff-${person.id}`}
                    label={t('venueSmartPos.staff.editLabel', { vars: { name: person.name } })}
                    onPress={() => setEditing(person)}
                    leading={<Initial name={person.name} />}
                    title={person.name}
                    subtitle={t(`venueSmartPos.role.${person.role}`)}
                    badge={pinState(t, person)}
                    dimmed={!person.active}
                    first={index === 0}
                  />
                ))}
              </SurfaceCard>
            )}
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
