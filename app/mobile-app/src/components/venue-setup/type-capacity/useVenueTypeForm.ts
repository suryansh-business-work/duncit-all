import { useMemo } from 'react';
import { useForm } from 'react-hook-form';
import { makeVenueTypeSchema, type VenueTypeValues } from '@duncit/forms/schemas';
import { isVenueTypeLocked } from '@duncit/utils';

import type { LoadedSetup } from '@/components/venue-setup/VenueSetupBody';
import { useSetupSave } from '@/components/venue-setup/useSetupSave';
import { useTranslation } from '@/hooks/useTranslation';
import { fireAndForget } from '@/utils/fire-and-forget';
import { formResolver } from '@/utils/form-resolver';

/**
 * The venue type's form, saved on its own. An approved venue keeps its type
 * (the server refuses a change too).
 */
export function useVenueTypeForm({ venue, save }: Readonly<LoadedSetup>) {
  const { t } = useTranslation();
  const schema = useMemo(() => makeVenueTypeSchema(t), [t]);
  const form = useForm<VenueTypeValues, unknown, VenueTypeValues>({
    resolver: formResolver<VenueTypeValues>(schema),
    defaultValues: { venue_type: venue.venue_type ?? '' },
  });
  const status = useSetupSave();

  const submit = form.handleSubmit((values) =>
    status.run(async () => {
      await save({ venue_type: values.venue_type });
      form.reset(values);
    }),
  );

  return {
    form,
    status,
    locked: isVenueTypeLocked(venue),
    onSave: () => fireAndForget(submit()),
  };
}

export type VenueTypeFormState = ReturnType<typeof useVenueTypeForm>;
