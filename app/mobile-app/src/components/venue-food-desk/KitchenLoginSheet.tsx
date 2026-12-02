import { useMemo, useState } from 'react';
import { useForm } from 'react-hook-form';
import { Text, YStack } from 'tamagui';
import { venueKitchenRoleLabel, type VenueKitchenLogin } from '@duncit/utils';
import {
  kitchenLoginDefaults,
  makeKitchenLoginSchema,
  type KitchenLoginValues,
} from '@duncit/forms/schemas';

import { DuncitButton } from '@/components/DuncitButton';
import { DuncitDialog } from '@/components/DuncitDialog';
import { ConfirmFooter } from '@/components/DuncitDialog/ConfirmFooter';
import { FormTextField } from '@/components/FormTextField';
import { useTranslation } from '@/hooks/useTranslation';
import { setKitchenLogin } from '@/services/venue-kitchen';
import { toErrorMessage } from '@/utils/errors';
import { formResolver } from '@/utils/form-resolver';

interface Props {
  venueId: string;
  /** The role whose login is being set; null closes the sheet. */
  login: VenueKitchenLogin | null;
  onClose: () => void;
  /** The server's copy of the saved login, and the line saying the role's screens were signed out. */
  onSaved: (login: VenueKitchenLogin, message: string) => void;
}

function LoginForm({
  venueId,
  login,
  onClose,
  onSaved,
}: Readonly<Props & { login: VenueKitchenLogin }>) {
  const { t } = useTranslation();
  const role = venueKitchenRoleLabel(t, login.role);
  const [busy, setBusy] = useState(false);
  const [show, setShow] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const schema = useMemo(() => makeKitchenLoginSchema(t), [t]);
  const { control, handleSubmit } = useForm<KitchenLoginValues, unknown, KitchenLoginValues>({
    resolver: formResolver<KitchenLoginValues>(schema),
    defaultValues: { ...kitchenLoginDefaults, email: login.email },
  });

  const submit = handleSubmit(async (values) => {
    setBusy(true);
    setError(null);
    try {
      const saved = await setKitchenLogin({
        venue_id: venueId,
        role: login.role,
        email: values.email,
        password: values.new_password,
      });
      onSaved(saved, t('venueFoodOwner.kitchen.saved', { vars: { role } }));
    } catch (e) {
      // The refusal stays in the sheet with what was typed.
      setError(toErrorMessage(e));
    } finally {
      setBusy(false);
    }
  });

  const footer = (
    <ConfirmFooter
      cancelLabel={t('venueFoodOwner.common.cancel')}
      confirmLabel={t('venueFoodOwner.kitchen.save')}
      busy={busy}
      destructive={false}
      cancelTestID="kitchen-login-cancel"
      confirmTestID="kitchen-login-save"
      onCancel={onClose}
      onConfirm={() => {
        submit().catch((e: unknown) => setError(toErrorMessage(e)));
      }}
    />
  );

  return (
    <DuncitDialog
      open
      onClose={busy ? () => undefined : onClose}
      testID="kitchen-login"
      title={t('venueFoodOwner.kitchen.dialogTitle', { vars: { role } })}
      closeLabel={t('venueFoodOwner.common.cancel')}
      variant="center"
      dismissOnBackdrop={false}
      showCloseButton={!busy}
      footer={footer}
    >
      <YStack gap={12}>
        <Text fontSize={13.5} color="$muted">
          {t('venueFoodOwner.kitchen.dialogIntro', { vars: { role } })}
        </Text>
        <FormTextField
          control={control}
          name="email"
          label={t('venueFoodOwner.kitchen.email')}
          hint={t('venueFoodOwner.kitchen.emailHint')}
          keyboardType="email-address"
          autoCapitalize="none"
          autoComplete="off"
          required
        />
        <FormTextField
          control={control}
          name="new_password"
          label={t('venueFoodOwner.kitchen.password')}
          hint={t('venueFoodOwner.kitchen.passwordHint')}
          secureTextEntry={!show}
          autoCapitalize="none"
          autoComplete="new-password"
          required
          labelAction={
            <DuncitButton
              testID="kitchen-login-toggle-password"
              label={
                show
                  ? t('venueFoodOwner.board.hidePassword')
                  : t('venueFoodOwner.board.showPassword')
              }
              size="sm"
              variant="ghost"
              onPress={() => setShow((value) => !value)}
            />
          }
        />
        <FormTextField
          control={control}
          name="confirm_password"
          label={t('venueFoodOwner.kitchen.confirmPassword')}
          secureTextEntry={!show}
          autoCapitalize="none"
          autoComplete="new-password"
          required
        />
        {error ? (
          <Text role="alert" testID="kitchen-login-error" fontSize={12.5} color="$danger">
            {error}
          </Text>
        ) : null}
      </YStack>
    </DuncitDialog>
  );
}

/**
 * Set or change one staff screen's e-mail and password. The rule is
 * @duncit/forms' (the web dialog and the server check the same one); keyed on
 * the role so reopening starts from a clean form.
 */
export function KitchenLoginSheet({ login, ...rest }: Readonly<Props>) {
  return login ? <LoginForm key={login.role} login={login} {...rest} /> : null;
}
