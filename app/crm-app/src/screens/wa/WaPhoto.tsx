import { Image } from 'react-native';

import { LeadAvatar } from '@/components/LeadAvatar';
import { CrmAppWaProfilePictureDocument } from '@/graphql/waOps';
import { useGqlQuery } from '@/hooks/useGqlQuery';
import { useTranslation } from '@/hooks/useTranslation';

const SIZE = 64;

/** The picture WhatsApp shows now, read live; the initials when there is none. */
export function WaPhoto({ phone, name }: Readonly<{ phone: string; name: string }>) {
  const { t } = useTranslation();
  const { data } = useGqlQuery(CrmAppWaProfilePictureDocument, { phone }, { skip: !phone });
  if (!data?.waProfilePicture) return <LeadAvatar name={name.replace('+', '')} size={SIZE} />;
  return (
    <Image
      source={{ uri: data.waProfilePicture }}
      style={{ width: SIZE, height: SIZE, borderRadius: SIZE / 2 }}
      accessibilityLabel={t('crmWaGen.person.photo', { vars: { name } })}
      testID="wa-photo"
    />
  );
}
