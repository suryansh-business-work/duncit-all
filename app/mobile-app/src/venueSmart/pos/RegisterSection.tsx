import { useCallback, useState } from 'react';
import { Text, XStack, YStack } from 'tamagui';

import { DuncitButton } from '@/components/DuncitButton';
import { SurfaceCard } from '@/components/SurfaceCard';
import type { VsPosRegisterFragment } from '@/generated/graphql/graphql';
import { fireAndForget } from '@/utils/fire-and-forget';
import { useTranslation } from '@/hooks/useTranslation';

import { SectionTitle } from './PosBits';
import { PosStates } from './PosStates';
import { VsPosRegistersDocument } from './queries';
import { RegisterDialog } from './RegisterDialog';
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
    <YStack gap={10}>
      <SectionTitle>{t('venueSmartPos.register.heading')}</SectionTitle>
      <PosStates load={registers} testID="pos-settings-registers">
        {(list) => (
          <YStack gap={10}>
            {list.length === 0 ? (
              <Text testID="pos-settings-no-register" fontSize={15} color="$muted">
                {t('venueSmartPos.register.none')}
              </Text>
            ) : null}
            {list.map((register) => (
              <SurfaceCard
                key={register.id}
                testID={`pos-settings-register-${register.id}`}
                role="button"
                aria-label={t('venueSmartPos.register.editLabel', {
                  vars: { name: register.name },
                })}
                tabIndex={0}
                onPress={() => setEditing(register)}
                opacity={register.active ? 1 : 0.6}
              >
                <XStack justifyContent="space-between" alignItems="center" gap={10}>
                  <YStack flex={1}>
                    <Text fontSize={16} fontWeight="700" color="$color">
                      {register.name}
                    </Text>
                    {register.location ? (
                      <Text fontSize={13} color="$muted">
                        {register.location}
                      </Text>
                    ) : null}
                  </YStack>
                  <Text fontSize={13} fontWeight="600" color="$muted">
                    {registerState(t, register)}
                  </Text>
                </XStack>
              </SurfaceCard>
            ))}
            <DuncitButton
              testID="pos-settings-add-register"
              label={t('venueSmartPos.register.add')}
              variant="outline"
              fullWidth
              onPress={() => setEditing(null)}
            />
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
