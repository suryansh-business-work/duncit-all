import type { ComponentProps } from 'react';
import type { Control } from 'react-hook-form';
import { Text, XStack, YStack } from 'tamagui';
import type { BrandFormValues } from '@duncit/forms/schemas';

import { FormTextField } from '@/components/FormTextField';
import { useTranslation } from '@/hooks/useTranslation';

type TextFieldName = Exclude<keyof BrandFormValues, 'product_categories' | 'documents'>;
export type TextStepKey = 'details' | 'business' | 'address' | 'payout';

interface TextRow extends Pick<
  ComponentProps<typeof FormTextField>,
  'required' | 'multiline' | 'numberOfLines' | 'keyboardType' | 'autoCapitalize' | 'maxLength'
> {
  name: TextFieldName;
  /** A literal localization key, so the gate sees it; GSTIN and PAN are names, not words. */
  label: string;
  hint?: string;
  upper?: boolean;
}

const URL_ROW = { keyboardType: 'url', autoCapitalize: 'none' } as const;

/** What each form-only step asks for, in the web wizard's order. */
const ROWS: Readonly<Record<TextStepKey, readonly TextRow[]>> = {
  details: [
    {
      name: 'brand_name',
      label: 'partners.ecommBrandPage.brandName',
      hint: 'partners.brandWizard.details.brandNameHint',
      required: true,
    },
    {
      name: 'tagline',
      label: 'partners.ecommBrandPage.tagline',
      hint: 'partners.brandWizard.details.taglineHint',
    },
    {
      name: 'description',
      label: 'shell.common.description',
      hint: 'partners.brandWizard.details.descriptionHint',
      required: true,
      multiline: true,
      numberOfLines: 3,
    },
    { name: 'website_url', label: 'partners.ecommBrandPage.website', ...URL_ROW },
    { name: 'instagram_url', label: 'partners.ecommBrandPage.instagram', ...URL_ROW },
    { name: 'contact_person', label: 'partners.ecommBrandPage.contactPerson' },
    {
      name: 'contact_email',
      label: 'partners.ecommBrandPage.contactEmail',
      hint: 'partners.brandWizard.details.contactEmailHint',
      required: true,
      keyboardType: 'email-address',
      autoCapitalize: 'none',
    },
    {
      name: 'contact_phone',
      label: 'partners.ecommBrandPage.contactPhone',
      hint: 'partners.brandWizard.details.contactPhoneHint',
      keyboardType: 'phone-pad',
    },
  ],
  business: [
    {
      name: 'registered_business_name',
      label: 'partners.ecommBrandPage.registeredBusinessName',
      required: true,
    },
    {
      name: 'gstin',
      label: 'GSTIN',
      hint: 'partners.brandWizard.business.gstinHint',
      upper: true,
      maxLength: 15,
    },
    {
      name: 'pan',
      label: 'PAN',
      hint: 'partners.brandWizard.business.panHint',
      upper: true,
      maxLength: 10,
    },
    {
      name: 'established_year',
      label: 'partners.ecommBrandPage.establishedYear',
      hint: 'partners.brandWizard.business.establishedYearHint',
      keyboardType: 'number-pad',
      maxLength: 4,
    },
  ],
  address: [
    {
      name: 'address_line1',
      label: 'partners.common.addressLine1',
      hint: 'partners.brandWizard.address.line1Hint',
      required: true,
    },
    { name: 'city', label: 'partners.common.city', required: true },
    { name: 'state', label: 'partners.ecommBrandPage.state', required: true },
    {
      name: 'postal_code',
      label: 'partners.ecommBrandPage.postalCode',
      hint: 'partners.brandWizard.address.postalCodeHint',
      required: true,
      keyboardType: 'number-pad',
      maxLength: 6,
    },
    { name: 'country', label: 'partners.ecommBrandPage.country' },
  ],
  payout: [
    { name: 'account_holder_name', label: 'partners.common.accountHolderName' },
    {
      name: 'account_number',
      label: 'partners.common.accountNumber',
      hint: 'partners.brandWizard.payout.accountNumberHint',
      keyboardType: 'number-pad',
    },
    {
      name: 'ifsc_code',
      label: 'partners.common.ifscCode',
      hint: 'partners.brandWizard.payout.ifscHint',
      upper: true,
      maxLength: 11,
    },
    {
      name: 'upi_id',
      label: 'partners.common.upiId',
      hint: 'partners.brandWizard.payout.upiHint',
      autoCapitalize: 'none',
    },
  ],
};

const INTRO: Readonly<Record<TextStepKey, string>> = {
  details: 'partners.brandWizard.details.intro',
  business: 'partners.brandWizard.business.intro',
  address: 'partners.brandWizard.address.intro',
  payout: 'partners.brandWizard.payout.intro',
};

const upperCase = (text: string) => text.toUpperCase();

/** Short fields that share a line with their neighbour. */
const HALF: ReadonlySet<TextFieldName> = new Set(['city', 'state', 'postal_code', 'country']);

/** The rows line by line: two neighbouring short fields share one. */
function toLines(rows: readonly TextRow[]): TextRow[][] {
  const lines: TextRow[][] = [];
  for (const row of rows) {
    const last = lines.at(-1);
    const first = last?.[0];
    if (first && last?.length === 1 && HALF.has(first.name) && HALF.has(row.name)) last.push(row);
    else lines.push([row]);
  }
  return lines;
}

interface Props {
  step: TextStepKey;
  control: Control<BrandFormValues>;
  locked: boolean;
}

/** One step that is only typed fields. Web twins: DetailsStep, BusinessStep, AddressStep, PayoutStep. */
export function TextStep({ step, control, locked }: Readonly<Props>) {
  const { t } = useTranslation();
  return (
    <>
      <Text fontSize={13} color="$muted">
        {t(INTRO[step])}
      </Text>
      {toLines(ROWS[step]).map((line) => (
        <XStack key={line[0]?.name} gap={12} alignItems="flex-start">
          {line.map(({ name, label, hint, upper, ...input }) => (
            <YStack key={name} flex={1}>
              <FormTextField
                {...input}
                control={control}
                name={name}
                label={label.includes('.') ? t(label) : label}
                hint={hint ? t(hint) : undefined}
                autoCapitalize={upper ? 'characters' : input.autoCapitalize}
                format={upper ? upperCase : undefined}
                editable={!locked}
              />
            </YStack>
          ))}
        </XStack>
      ))}
    </>
  );
}
