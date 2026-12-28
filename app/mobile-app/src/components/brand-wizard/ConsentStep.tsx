import { useCallback, useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { MaterialIcons } from '@expo/vector-icons';
import type { ResultOf } from '@graphql-typed-document-node/core';
import { ScrollView, Spinner, Text, XStack, YStack } from 'tamagui';
import { PRESS_STYLE } from '@duncit/buttons-native';
import { makeBrandConsentSchema, type BrandConsentSignValues } from '@duncit/forms/schemas';

import type { DeskNoticeValue } from '@/components/brand-studio/DeskNotice';
import { FieldErrorText } from '@/components/Field';
import { FormTextField } from '@/components/FormTextField';
import { PrimaryButton } from '@/components/PrimaryButton';
import { BrandConsentPolicyDocument, SignBrandConsentDocument } from '@/graphql/brand-wizard';
import type { WizardBrand } from '@/hooks/useBrandWizard';
import { useDateFormat } from '@/hooks/useDateFormat';
import { useReloadableQuery } from '@/hooks/useReloadableQuery';
import { useThemeColors } from '@/hooks/useThemeColors';
import { useTranslation } from '@/hooks/useTranslation';
import { graphqlRequest } from '@/services/graphql.client';
import { toErrorMessage } from '@/utils/errors';
import { fireAndForget } from '@/utils/fire-and-forget';
import { formResolver } from '@/utils/form-resolver';
import { stripHtml } from '@/utils/html';
import { WizardNote } from './WizardNote';

type Policy = ResultOf<typeof BrandConsentPolicyDocument>['brandConsentPolicy'];

interface Props {
  brand: WizardBrand;
  locked: boolean;
  say: (notice: DeskNoticeValue | null) => void;
  onChanged: () => void;
}

/** The tick and the typed name that sign it. */
function SignForm({ brand, say, onChanged }: Readonly<Omit<Props, 'locked'>>) {
  const { t } = useTranslation();
  const { color, primary } = useThemeColors();
  const { control, handleSubmit, formState } = useForm<
    BrandConsentSignValues,
    unknown,
    BrandConsentSignValues
  >({
    resolver: formResolver<BrandConsentSignValues>(makeBrandConsentSchema(t)),
    defaultValues: { accepted: false, signed_name: brand.consent?.signed_name ?? '' },
  });
  const sign = handleSubmit(async ({ signed_name }) => {
    try {
      await graphqlRequest(SignBrandConsentDocument, { id: brand.id, signed_name }, { auth: true });
      say({ tone: 'success', text: t('partners.brandWizard.consent.signedToast') });
      onChanged();
    } catch (error) {
      say({ tone: 'error', text: toErrorMessage(error, t('mweb.brandOrders.actionFailed')) });
    }
  });
  return (
    <YStack gap={14}>
      <Controller
        control={control}
        name="accepted"
        render={({ field, fieldState }) => (
          <YStack gap={4}>
            <XStack
              testID="brand-consent-accept"
              role="checkbox"
              tabIndex={0}
              aria-checked={field.value}
              aria-label={t('partners.brandWizard.consent.acceptLabel')}
              onPress={() => field.onChange(!field.value)}
              gap={10}
              minHeight={44}
              alignItems="center"
              pressStyle={PRESS_STYLE.row}
            >
              <MaterialIcons
                name={field.value ? 'check-box' : 'check-box-outline-blank'}
                size={22}
                color={field.value ? primary : color}
              />
              <Text flex={1} fontSize={14} color="$color">
                {t('partners.brandWizard.consent.acceptLabel')}
              </Text>
            </XStack>
            {fieldState.error ? (
              <FieldErrorText testID="brand-consent-accept-error">
                {fieldState.error.message}
              </FieldErrorText>
            ) : null}
          </YStack>
        )}
      />
      <FormTextField
        control={control}
        name="signed_name"
        label={t('partners.brandWizard.consent.signedNameLabel')}
        hint={t('partners.brandWizard.consent.signedNameHint')}
        autoComplete="name"
        required
      />
      <PrimaryButton
        testID="brand-consent-sign"
        label={t('partners.brandWizard.consent.sign')}
        loading={formState.isSubmitting}
        disabled={formState.isSubmitting}
        onPress={() => fireAndForget(sign())}
      />
    </YStack>
  );
}

/** Read the Brand Consent and sign it by name; recorded with the wording signed. Web twin: ConsentStep. */
export function ConsentStep({ brand, locked, say, onChanged }: Readonly<Props>) {
  const { t } = useTranslation();
  const { formatDate } = useDateFormat();
  const [policy, setPolicy] = useState<Policy | undefined>();
  const load = useCallback(async () => {
    const data = await graphqlRequest(BrandConsentPolicyDocument, undefined, { auth: true });
    setPolicy(data.brandConsentPolicy ?? null);
  }, []);
  const { isLoading } = useReloadableQuery(load, {
    onError: (error) =>
      say({ tone: 'error', text: toErrorMessage(error, t('mweb.brandOrders.loadFailed')) }),
  });
  const { consent } = brand;
  const signed = consent?.accepted === true;
  const signedCurrent = signed && consent.current;

  if (isLoading && policy === undefined) {
    return (
      <Spinner
        role="progressbar"
        aria-label={t('mweb.a11y.loading')}
        testID="brand-consent-loading"
        color="$primary"
      />
    );
  }
  // A failed load says so in the wizard's notice; only a loaded "nothing published" says this.
  if (!policy) {
    return policy === null ? (
      <WizardNote
        tone="info"
        text={t('partners.brandWizard.consent.unavailable')}
        testID="brand-consent-unavailable"
      />
    ) : null;
  }
  return (
    <>
      <Text fontSize={13} color="$muted">
        {t('partners.brandWizard.consent.intro')}
      </Text>
      <Text role="heading" fontSize={16} fontWeight="700" color="$color">
        {policy.title}
      </Text>
      <ScrollView
        nestedScrollEnabled
        maxHeight={320}
        borderWidth={1}
        borderColor="$borderColor"
        borderRadius={14}
        contentContainerStyle={{ padding: 14 }}
        testID="brand-consent-policy"
      >
        <Text fontSize={14} lineHeight={22} color="$color">
          {stripHtml(policy.content)}
        </Text>
      </ScrollView>
      {signedCurrent ? (
        <WizardNote
          tone="success"
          text={t('partners.brandWizard.consent.signed', {
            vars: { name: consent.signed_name, when: formatDate(consent.signed_at) },
          })}
          testID="brand-consent-signed"
        />
      ) : null}
      {signed && !signedCurrent ? (
        <WizardNote
          tone="warning"
          text={t('partners.brandWizard.consent.outdated')}
          testID="brand-consent-outdated"
        />
      ) : null}
      {signedCurrent || locked ? null : <SignForm brand={brand} say={say} onChanged={onChanged} />}
    </>
  );
}
