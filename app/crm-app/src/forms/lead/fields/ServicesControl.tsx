import { useMemo } from 'react';
import { useWatch } from 'react-hook-form';
import { Text, YStack } from 'tamagui';
import {
  crmPickServices,
  crmServiceLabel,
  crmServiceTargetFlag,
  crmServiceTitles,
  type CrmLeadService,
} from '@duncit/utils';

import { ChipsInput } from '@/components/ChipsInput';
import { RetryNote } from '@/components/RetryNote';
import { SURFACE } from '@/components/surface';
import { TextField } from '@/components/TextField';
import { CrmAppLeadServiceOptionsDocument } from '@/graphql/leadEditor';
import { useGqlQuery } from '@/hooks/useGqlQuery';
import { useTranslation } from '@/hooks/useTranslation';
import { fieldTestId, listOf, textOf, type LeadFieldProps } from './fieldProps';

type Props = LeadFieldProps<'services'>;

/** The catalogue's titles for the lead's categories and kind, picked or typed. */
function ServicesPicker({
  field,
  control,
  setValue,
  services,
  superId,
}: Readonly<Props & { services: readonly CrmLeadService[]; superId: string }>) {
  const { t } = useTranslation();
  const categoryIds = useWatch({ control, name: 'category_ids' as never }) as unknown;
  const subIds = useWatch({ control, name: 'sub_category_ids' as never }) as unknown;
  const variables = useMemo(
    () => ({
      filter: {
        super_category_id: superId,
        is_active: true,
        [crmServiceTargetFlag(field.appliesTo)]: true,
      },
    }),
    [superId, field.appliesTo],
  );
  const catalogue = useGqlQuery(CrmAppLeadServiceOptionsDocument, variables, {
    fallbackError: t('crmApp.common.loadFailed'),
  });
  // Narrowed to the picked categories and sub-categories when there are any.
  const titles = crmServiceTitles(
    catalogue.data?.crmServicesOffered ?? [],
    listOf(categoryIds),
    listOf(subIds),
  );
  const nothing = titles.length === 0 && !catalogue.loading && !catalogue.error;
  return (
    <YStack gap="$2">
      <ChipsInput
        label={t(field.labelKey)}
        value={services.map(crmServiceLabel).filter(Boolean)}
        onChange={(labels) =>
          setValue('services_offered', crmPickServices(services, labels), {
            shouldDirty: true,
            shouldValidate: true,
          })
        }
        options={titles.map((title) => ({ value: title, label: title }))}
        free
        placeholder={t('crm.forms.servicesPickerPlaceholder')}
        hint={nothing ? t('crm.forms.servicesPickerEmpty') : t('crm.forms.servicesPickerHint')}
        testID={fieldTestId(field.name)}
      />
      <RetryNote
        error={catalogue.error}
        onRetry={catalogue.refetch}
        testID="lead-services_offered-failed"
      />
    </YStack>
  );
}

/**
 * Services Offered, as the portal's LeadServicesSection: pick titles from the
 * catalogue (scoped to the lead's categories and kind) or type one, then say
 * what this lead offers under each.
 */
export function ServicesControl(props: Readonly<Props>) {
  const { t } = useTranslation();
  const { control, field } = props;
  const superId = textOf(useWatch({ control, name: 'super_category_id' as never }));
  const services = useWatch({ control, name: 'services_offered' });
  return (
    <YStack gap="$3">
      {superId ? (
        <ServicesPicker key={superId} {...props} services={services} superId={superId} />
      ) : (
        <Text color="$muted" testID="lead-services_offered-waiting">
          {t('crm.forms.pickSuperCategoryForServices')}
        </Text>
      )}
      {services.map((service, index) => (
        <YStack
          key={crmServiceLabel(service)}
          {...SURFACE}
          gap="$2"
          testID={`lead-service-${index}`}
        >
          <Text fontWeight="700">{crmServiceLabel(service)}</Text>
          <TextField
            control={control}
            name={`${field.name}.${index}.description`}
            label={t('crm.forms.serviceDescription')}
            placeholder={t('crm.forms.serviceDescriptionHint')}
            multiline
            testID={`lead-service-${index}-description`}
          />
        </YStack>
      ))}
    </YStack>
  );
}
