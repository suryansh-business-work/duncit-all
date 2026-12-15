import { Stack } from '@mui/material';
import FactCheckIcon from '@mui/icons-material/FactCheck';
import { useTranslation } from '@duncit/shell';
import type { Control } from 'react-hook-form';
import SectionCard from '../../../venues/detail/SectionCard';
import MediaUrlField from '../../../venues/editor/fields/MediaUrlField';
import type { HostFormValues } from '../types';
import IdentityNumberFields from '../../../shared/IdentityNumberFields';

/**
 * The documents behind a host: their identity numbers, their photo and their
 * police verification.
 *
 * Both files are editable text as well as an upload, because a document is often
 * already hosted somewhere — forcing a re-upload to record one makes the honest
 * answer the slow one.
 */
export default function VerificationSection({
  control,
  onPick,
}: Readonly<{
  control: Control<HostFormValues>;
  onPick: (folder?: string) => Promise<string | null>;
}>) {
  const { t } = useTranslation();

  return (
    <SectionCard
      icon={<FactCheckIcon color="primary" />}
      title={t('directory.hostEditor.verification')}
    >
      <Stack spacing={1.5}>
        <IdentityNumberFields control={control} />
        <MediaUrlField
          control={control}
          name="passport_photo_url"
          label={t('directory.hostEditor.passportPhoto')}
          onPick={() => onPick('/hosts')}
          pickLabel={t('directory.venueEditor.upload')}
        />
        <MediaUrlField
          control={control}
          name="police_verification_url"
          label={t('directory.hostEditor.policeVerification')}
          onPick={() => onPick('/host-documents')}
          pickLabel={t('directory.venueEditor.upload')}
        />
      </Stack>
    </SectionCard>
  );
}
