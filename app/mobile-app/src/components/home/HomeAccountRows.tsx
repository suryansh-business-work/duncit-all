import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';

import { Reveal } from '@/animations/Reveal';
import { VerifyEmailBanner } from '@/components/home/VerifyEmailBanner';
import { StatusRail } from '@/components/status/StatusRail';
import { useMe } from '@/hooks/useMe';
import type { RootStackParamList } from '@/navigation/types';

/**
 * Home's rows about the member: the stories rail (theirs first) and, while
 * their email is unverified, the banner that opens Profile to verify it.
 */
export function HomeAccountRows() {
  const me = useMe().data?.me;
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const userName = me?.first_name ?? me?.full_name ?? 'You';
  return (
    <>
      <Reveal index={0}>
        <StatusRail userName={userName} userPhoto={me?.profile_photo} />
      </Reveal>
      <VerifyEmailBanner
        email={me?.email}
        verified={!!me?.is_email_verified}
        onPress={() => navigation.navigate('Profile', { verifyEmail: true })}
      />
    </>
  );
}
