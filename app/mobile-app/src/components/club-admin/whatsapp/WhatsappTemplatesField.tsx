import type { Control } from 'react-hook-form';
import type { ClubWaSettingsFormInput, ClubWaSettingsValues } from '@duncit/forms/schemas';

import { FormTextField } from '@/components/FormTextField';
import { useTranslation } from '@/hooks/useTranslation';

interface Props {
  control: Control<ClubWaSettingsFormInput, unknown, ClubWaSettingsValues>;
}

/** The words the announcement and the welcome are posted in. */
export function WhatsappTemplatesField({ control }: Readonly<Props>) {
  const { t } = useTranslation();
  return (
    <>
      <FormTextField
        control={control}
        name="announcement_template"
        label={t('directory.clubs.whatsapp.announcementTemplate')}
        hint={t('directory.clubs.whatsapp.templateHint')}
        multiline
        numberOfLines={6}
      />
      <FormTextField
        control={control}
        name="welcome_template"
        label={t('directory.clubs.whatsapp.welcomeTemplate')}
        multiline
        numberOfLines={3}
      />
    </>
  );
}
