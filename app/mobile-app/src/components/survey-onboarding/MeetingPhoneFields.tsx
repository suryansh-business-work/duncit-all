import { Input, Text, XStack } from 'tamagui';

import { useTranslation } from '@/hooks/useTranslation';
import { CALM_FIELD } from './calmField';

interface Props {
  ext: string;
  phone: string;
  /** The profile holds the number: it is shown, not typed. */
  locked: boolean;
  onExtChange: (value: string) => void;
  onPhoneChange: (value: string) => void;
}

/**
 * The number the team calls about the meeting. Taken from the profile when it
 * holds one; an account without a phone types it here, so a missing profile
 * number never stops a booking. Split out of MeetingPhase to keep that file
 * within the 200-line rule.
 */
export function MeetingPhoneFields({
  ext,
  phone,
  locked,
  onExtChange,
  onPhoneChange,
}: Readonly<Props>) {
  const { t } = useTranslation();

  return (
    <>
      <Text fontSize={14} fontWeight="600" color="$color">
        {t('mweb.common.phone')} *
      </Text>
      <XStack gap={8}>
        <Input
          testID="meeting-ext"
          aria-label={t('mweb.surveyOnboarding.countryCode')}
          value={ext}
          onChangeText={onExtChange}
          keyboardType="phone-pad"
          {...CALM_FIELD}
          disabled={locked}
          opacity={locked ? 0.6 : 1}
          width={84}
        />
        <Input
          testID="meeting-phone"
          aria-label={t('mweb.common.phone')}
          value={phone}
          onChangeText={onPhoneChange}
          keyboardType="phone-pad"
          autoComplete="tel"
          textContentType="telephoneNumber"
          {...CALM_FIELD}
          disabled={locked}
          opacity={locked ? 0.6 : 1}
          flex={1}
        />
      </XStack>
      {locked ? (
        <Text fontSize={12} color="$muted">
          {t('mweb.surveyGate.fromYourProfile')}
        </Text>
      ) : null}
    </>
  );
}
