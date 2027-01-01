import { Controller, useWatch, type UseFormGetValues, type UseFormSetValue } from 'react-hook-form';
import { Stack } from '@mui/material';
import { RhfTextField } from '@duncit/forms';
import { useTranslation } from '@duncit/app-settings';
import {
  gigPosterRoleKey,
  gigRoleOptions,
  prunedGigRoles,
  type GigCategory,
  type GigJobFormValues,
  type GigPosterRole,
} from '@duncit/utils';
import GigCategoryTiles from '../GigCategoryTiles';
import GigChoiceChip from '../GigChoiceChip';
import GigChoiceField from '../GigChoiceField';
import type { GigJobSectionProps } from './gig-job.types';

interface Props extends GigJobSectionProps {
  categories: readonly GigCategory[];
  posterRoles: readonly GigPosterRole[];
  getValues: UseFormGetValues<GigJobFormValues>;
  setValue: UseFormSetValue<GigJobFormValues>;
}

const WRAP = { flexWrap: 'wrap', gap: 1 } as const;

/** Who is posting, the category, the roles needed, and the title + details. */
export default function GigWhatFields({ control, categories, posterRoles, getValues, setValue }: Readonly<Props>) {
  const { t } = useTranslation();
  const categoryId = useWatch({ control, name: 'category_id' });
  const options = gigRoleOptions(categories, categoryId);

  // Changing category drops the roles it does not offer — said here, not in an
  // effect, so the form never renders a role the category cannot have.
  const pickCategory = (id: string) => {
    const kept = prunedGigRoles(categories, id, getValues('roles'));
    if (kept) setValue('roles', kept, { shouldValidate: true });
  };

  return (
    <>
      <Controller
        control={control}
        name="poster_role"
        render={({ field, fieldState }) => (
          <GigChoiceField label={t('gigJobs.form.postingAs')} error={fieldState.error?.message} testId="gig-form-role">
            <Stack direction="row" sx={WRAP}>
              {posterRoles.map((role) => (
                <GigChoiceChip
                  key={role}
                  label={t(gigPosterRoleKey(role))}
                  selected={field.value === role}
                  onClick={() => field.onChange(role)}
                />
              ))}
            </Stack>
          </GigChoiceField>
        )}
      />
      <Controller
        control={control}
        name="category_id"
        render={({ field, fieldState }) => (
          <GigChoiceField label={t('gigJobs.form.category')} error={fieldState.error?.message} testId="gig-form-category">
            <GigCategoryTiles
              categories={categories}
              value={field.value}
              onChange={(id) => {
                field.onChange(id);
                pickCategory(id);
              }}
            />
          </GigChoiceField>
        )}
      />
      <Controller
        control={control}
        name="roles"
        render={({ field, fieldState }) => (
          <GigChoiceField
            label={t('gigJobs.form.roles')}
            hint={categoryId ? t('gigJobs.form.rolesHint') : t('gigJobs.form.pickCategoryFirst')}
            error={fieldState.error?.message}
            testId="gig-form-roles"
          >
            <Stack direction="row" sx={WRAP}>
              {options.map((role) => (
                <GigChoiceChip
                  key={role}
                  label={role}
                  selected={field.value.includes(role)}
                  onClick={() =>
                    field.onChange(
                      field.value.includes(role) ? field.value.filter((item) => item !== role) : [...field.value, role],
                    )
                  }
                />
              ))}
            </Stack>
          </GigChoiceField>
        )}
      />
      <RhfTextField
        control={control}
        name="title"
        label={t('gigJobs.form.title')}
        placeholder={t('gigJobs.form.titlePlaceholder')}
        data-testid="gig-form-title"
      />
      <RhfTextField
        control={control}
        name="description"
        label={t('gigJobs.form.description')}
        placeholder={t('gigJobs.form.descriptionPlaceholder')}
        multiline
        minRows={3}
      />
    </>
  );
}
