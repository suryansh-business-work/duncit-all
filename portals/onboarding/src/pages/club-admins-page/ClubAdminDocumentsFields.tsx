import { Divider, Stack, TextField, Typography } from '@mui/material';
import { RecordBankCheck } from '@duncit/verification/mui';
import { useTranslation } from '@duncit/app-settings';
import MediaPickerField from '../../components/MediaPickerField';
import BankAccountVerificationSection from '../../components/BankAccountVerificationSection';
import IdDocumentsFields, { AadhaarAlternativeWarning } from '../../components/id-documents/IdDocumentsFields';
import type { ClubAdminDocuments, DocumentErrors } from './clubAdminDocuments';

interface Props {
  value: ClubAdminDocuments;
  onChange: (next: ClubAdminDocuments) => void;
  errors: DocumentErrors;
  /** Empty when the record does not exist yet; the ₹1 check reads the SAVED account. */
  clubAdminId: string;
}

const IMAGE = { folder: '/club-admins/docs', accept: 'image/*', deviceOnly: true } as const;

/** Aadhaar, PAN, the other ID documents, passport photo and the payout account — the same fields a host's form collects. */
export default function ClubAdminDocumentsFields({ value, onChange, errors, clubAdminId }: Readonly<Props>) {
  const { t } = useTranslation();
  const set = (patch: Partial<ClubAdminDocuments>) => onChange({ ...value, ...patch });

  return (
    <Stack spacing={2}>
      <Divider textAlign="left" role="presentation">
        <Typography variant="caption" sx={{ color: 'text.secondary', fontWeight: 700 }}>
          {t('onboarding.clubAdmins.documentsAndPayout')}
        </Typography>
      </Divider>
      <AadhaarAlternativeWarning />
      <TextField
        size="small"
        label={t('onboarding.hostForm.aadharNumber')}
        value={value.aadhar_number}
        onChange={(e) => set({ aadhar_number: e.target.value })}
        error={!!errors.aadhar_number}
        helperText={errors.aadhar_number ? t('onboarding.clubAdmins.invalidAadhaar') : ' '}
        fullWidth
      />
      <MediaPickerField label={t('onboarding.hostForm.aadharImage')} value={value.aadhar_image_url} onChange={(next) => set({ aadhar_image_url: next })} {...IMAGE} />
      <TextField
        size="small"
        label={t('onboarding.hostForm.panNumber')}
        value={value.pan_number}
        onChange={(e) => set({ pan_number: e.target.value })}
        error={!!errors.pan_number}
        helperText={errors.pan_number ? t('onboarding.clubAdmins.invalidPan') : ' '}
        fullWidth
      />
      <MediaPickerField label={t('onboarding.hostForm.panImage')} value={value.pan_image_url} onChange={(next) => set({ pan_image_url: next })} {...IMAGE} />
      <IdDocumentsFields
        value={value.id_documents}
        onChange={(next) => set({ id_documents: next })}
        problemFor={(kind) => errors.id_documents?.[kind] ?? null}
        folder={IMAGE.folder}
      />
      <MediaPickerField label={t('onboarding.common.passportPhoto')} value={value.passport_photo_url} onChange={(next) => set({ passport_photo_url: next })} {...IMAGE} />
      <BankAccountVerificationSection
        value={value.bank_account}
        onChange={(next) => set({ bank_account: next })}
        errorFor={() => undefined}
      />
      {errors.bank_account ? (
        <Typography variant="caption" role="alert" sx={{ color: 'error.main' }}>
          {errors.bank_account}
        </Typography>
      ) : null}
      {clubAdminId ? (
        <RecordBankCheck source="CLUB_ADMIN" recordId={clubAdminId} />
      ) : null}
    </Stack>
  );
}
