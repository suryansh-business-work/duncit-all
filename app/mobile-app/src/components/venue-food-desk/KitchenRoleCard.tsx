import { Text, XStack } from 'tamagui';
import {
  kitchenLastSignInText,
  venueKitchenRoleHint,
  venueKitchenRoleLabel,
  type VenueKitchenLogin,
} from '@duncit/utils';

import { DuncitButton } from '@/components/DuncitButton';
import { SurfaceCard } from '@/components/SurfaceCard';
import { useDateFormat } from '@/hooks/useDateFormat';
import { useTranslation } from '@/hooks/useTranslation';

interface Props {
  login: VenueKitchenLogin;
  /** The role's screen link on the Partners console. */
  link: string;
  onCopy: (login: VenueKitchenLogin, link: string) => void;
  onOpen: (link: string) => void;
  onSetLogin: (login: VenueKitchenLogin) => void;
  onRemove: (login: VenueKitchenLogin) => void;
}

/** One role of the Order screens card: what its screen does, its link, and its login. */
export function KitchenRoleCard({
  login,
  link,
  onCopy,
  onOpen,
  onSetLogin,
  onRemove,
}: Readonly<Props>) {
  const { t } = useTranslation();
  const fmt = useDateFormat();
  const role = venueKitchenRoleLabel(t, login.role);
  const id = `kitchen-role-${login.role.toLowerCase()}`;
  const named = { vars: { role } };
  const status = kitchenLastSignInText(t, login, (iso) => fmt.formatDateTime(iso));

  return (
    <SurfaceCard testID={id} gap={8}>
      <Text fontSize={16} fontWeight="800" color="$color" role="heading">
        {role}
      </Text>
      <Text fontSize={12.5} color="$muted">
        {venueKitchenRoleHint(t, login.role)}
      </Text>
      <Text testID={`${id}-status`} fontSize={12.5} color="$color">
        {login.configured
          ? `${t('venueFoodOwner.kitchen.signsInAs', { vars: { email: login.email } })} · ${status}`
          : status}
      </Text>
      <Text
        testID={`${id}-link`}
        fontSize={12}
        color="$primary"
        selectable
        numberOfLines={2}
        accessibilityLabel={t('venueFoodOwner.kitchen.linkLabel', named)}
      >
        {link}
      </Text>
      <XStack gap={8} flexWrap="wrap">
        <DuncitButton
          testID={`${id}-copy`}
          label={t('venueFoodOwner.kitchen.copy')}
          accessibilityLabel={t('venueFoodOwner.kitchen.copyNamed', named)}
          size="sm"
          onPress={() => onCopy(login, link)}
        />
        <DuncitButton
          testID={`${id}-open`}
          label={t('venueFoodOwner.kitchen.open')}
          accessibilityLabel={t('venueFoodOwner.kitchen.openNamed', named)}
          size="sm"
          variant="outline"
          onPress={() => onOpen(link)}
        />
        <DuncitButton
          testID={`${id}-set`}
          label={t(
            login.configured
              ? 'venueFoodOwner.kitchen.changeLogin'
              : 'venueFoodOwner.kitchen.setLogin',
          )}
          accessibilityLabel={t(
            login.configured
              ? 'venueFoodOwner.kitchen.changeLoginNamed'
              : 'venueFoodOwner.kitchen.setLoginNamed',
            named,
          )}
          size="sm"
          variant="outline"
          onPress={() => onSetLogin(login)}
        />
        {login.configured ? (
          <DuncitButton
            testID={`${id}-remove`}
            label={t('venueFoodOwner.kitchen.removeLogin')}
            accessibilityLabel={t('venueFoodOwner.kitchen.removeNamed', named)}
            size="sm"
            variant="ghost"
            tone="danger"
            onPress={() => onRemove(login)}
          />
        ) : null}
      </XStack>
    </SurfaceCard>
  );
}
