import { useEffect, useState } from 'react';
import { MaterialIcons } from '@expo/vector-icons';
import { Text, XStack, YStack } from 'tamagui';
import { PRESS_STYLE, TOUCH_TARGET } from '@duncit/buttons-native';
import { logs } from '@duncit/logs';
import {
  ATTENDEE_NAME_DISPLAYS,
  ATTENDEE_NAME_LABEL_KEY,
  attendeeNameDisplayOf,
  type AttendeeNameDisplayChoice,
} from '@duncit/utils';

import { SurfaceCard } from '@/components/SurfaceCard';
import { AttendeeNameDisplay } from '@/generated/graphql/graphql';
import { MyAttendeeNameDisplayDocument, SetMyAttendeeNameDisplayDocument } from '@/graphql/privacy';
import { useThemeColors } from '@/hooks/useThemeColors';
import { useTranslation } from '@/hooks/useTranslation';
import { graphqlRequest } from '@/services/graphql.client';
import { fireAndForget } from '@/utils/fire-and-forget';
import { IconDisc } from './IconDisc';

const TO_SERVER: Readonly<Record<AttendeeNameDisplayChoice, AttendeeNameDisplay>> = {
  FIRST_NAME: AttendeeNameDisplay.FirstName,
  FULL_NAME: AttendeeNameDisplay.FullName,
  ANONYMOUS: AttendeeNameDisplay.Anonymous,
};

/**
 * How you are named when a club posts who is coming to a pod in its WhatsApp
 * group: first name (the default), full name, or not at all. Twin of mWeb's
 * pages/account-page/AttendeeNameCard (rule 27): same three choices, same copy.
 */
export function AttendeeNameCard() {
  const { t } = useTranslation();
  const { color, primary } = useThemeColors();
  const [current, setCurrent] = useState<AttendeeNameDisplayChoice>('FIRST_NAME');
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const title = t('mweb.account.attendeeName.title');

  // Both calls are the signed-in person's own setting: without `auth` the client
  // sends no token and the server can only answer "Not authenticated".
  useEffect(() => {
    graphqlRequest(MyAttendeeNameDisplayDocument, undefined, { auth: true })
      .then((data) => setCurrent(attendeeNameDisplayOf(data.myAttendeeNameDisplay)))
      .catch((error: unknown) => logs.mobileApp.error('AttendeeNameCard', 'load', { error }));
  }, []);

  const choose = async (choice: AttendeeNameDisplayChoice) => {
    if (busy || choice === current) return;
    const before = current;
    setBusy(true);
    setFailed(false);
    setCurrent(choice);
    try {
      await graphqlRequest(
        SetMyAttendeeNameDisplayDocument,
        { display: TO_SERVER[choice] },
        { auth: true },
      );
    } catch (error) {
      setCurrent(before);
      setFailed(true);
      logs.mobileApp.error('AttendeeNameCard', 'save', { error });
    } finally {
      setBusy(false);
    }
  };

  return (
    <SurfaceCard testID="attendee-name-card" gap={8}>
      <XStack alignItems="center" gap={16}>
        <IconDisc icon="badge" />
        <YStack flex={1}>
          <Text fontSize={15} fontWeight="500" color="$color">
            {title}
          </Text>
          <Text fontSize={14} color="$muted">
            {t('mweb.account.attendeeName.hint')}
          </Text>
        </YStack>
      </XStack>
      <YStack role="radiogroup" aria-label={title}>
        {ATTENDEE_NAME_DISPLAYS.map((choice) => {
          const checked = current === choice;
          const text = t(ATTENDEE_NAME_LABEL_KEY[choice]);
          return (
            <XStack
              key={choice}
              testID={`attendee-name-${choice}`}
              role="radio"
              aria-checked={checked}
              aria-label={text}
              aria-disabled={busy}
              tabIndex={0}
              onPress={() => fireAndForget(choose(choice))}
              alignItems="center"
              gap={10}
              minHeight={TOUCH_TARGET}
              paddingVertical={8}
              pressStyle={PRESS_STYLE.row}
            >
              <MaterialIcons
                name={checked ? 'radio-button-checked' : 'radio-button-unchecked'}
                size={20}
                color={checked ? primary : color}
              />
              <Text flex={1} fontSize={14} color="$color">
                {text}
              </Text>
            </XStack>
          );
        })}
      </YStack>
      {failed ? (
        <Text role="alert" fontSize={12} color="$danger">
          {t('mweb.account.attendeeName.saveFailed')}
        </Text>
      ) : null}
    </SurfaceCard>
  );
}
