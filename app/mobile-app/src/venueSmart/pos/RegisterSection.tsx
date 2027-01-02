import { useCallback, useState } from 'react';
import { MaterialIcons } from '@expo/vector-icons';
import { Text, YStack } from 'tamagui';

import { DuncitButton } from '@/components/DuncitButton';
import { PinnedActions } from '@/components/PinnedActions';
import { SurfaceCard } from '@/components/SurfaceCard';
import type { VsPosRegisterFragment } from '@/generated/graphql/graphql';
import { fireAndForget } from '@/utils/fire-and-forget';
import { useThemeColors } from '@/hooks/useThemeColors';
import { useTranslation } from '@/hooks/useTranslation';
import { IconDisc } from '@/studio/components/IconDisc';

import { PosStates } from './PosStates';
import { VsPosRegistersDocument } from './queries';
import { RegisterDialog } from './RegisterDialog';
import { SettingsRow } from './SettingsRow';
import { usePosLoad } from './usePosLoad';
import { usePosRequest } from './usePosRequest';

/** Which till is being added (null) or changed; undefined while none is. */
type Editing = VsPosRegisterFragment | null | undefined;

function registerState(t: (key: string) => string, register: VsPosRegisterFragment) {
  if (!register.active) return t('venueSmartPos.register.off');
  return register.open_shift_id
    ? t('venueSmartPos.register.shiftOpen')
    : t('venueSmartPos.register.ready');
}

/** The venue's tills: tap one to change it, or add one. */
export function RegisterSection({ venueId }: Readonly<{ venueId: string }>) {
  const { t } = useTranslation();
  const { onPrimary } = useThemeColors();
  const request = usePosRequest();
  const [editing, setEditing] = useState<Editing>(undefined);
  const fetcher = useCallback(
    async () => (await request(VsPosRegistersDocument, { venue_id: venueId })).venueRegisters,
    [request, venueId],
  );
  const registers = usePosLoad(fetcher, 'settingsRegisters');
  const saved = () => {
    setEditing(undefined);
    fireAndForget(registers.reload());
  };
  return (
    <YStack gap={8}>
      <PosStates load={registers} testID="pos-settings-registers">
        {(list) => (
          <YStack gap={8}>
            {list.length === 0 ? (
              <Text testID="pos-settings-no-register" fontSize={15} color="$muted">
                {t('venueSmartPos.register.none')}
              </Text>
            ) : (
              <SurfaceCard padding={0} overflow="hidden">
                {list.map((register, index) => (
                  <SettingsRow
                    key={register.id}
                    testID={`pos-settings-register-${register.id}`}
                    label={t('venueSmartPos.register.editLabel', {
                      vars: { name: register.name },
                    })}
                    onPress={() => setEditing(register)}
                    leading={<IconDisc name="point-of-sale" />}
                    title={register.name}
                    subtitle={register.location}
                    badge={registerState(t, register)}
                    dimmed={!register.active}
                    first={index === 0}
                  />
                ))}
              </SurfaceCard>
            )}
            <PinnedActions>
              <DuncitButton
                testID="pos-settings-add-register"
                label={t('venueSmartPos.register.add')}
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
        <RegisterDialog
          venueId={venueId}
          register={editing}
          onClose={() => setEditing(undefined)}
          onSaved={saved}
        />
      )}
    </YStack>
  );
}
