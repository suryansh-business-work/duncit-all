import { Alert, FormControlLabel, Stack, Switch, TextField } from '@mui/material';
import { useTranslation } from '@duncit/app-settings';
import MediaPickerField from '../MediaPickerField';
import { ID_DOCUMENTS, patchIdDocument, toggleIdDocument, type IdDocumentProblem, type IdDocumentValue } from './idDocuments';
import type { IdDocumentKind } from '@duncit/gql-types';

interface Props {
  value: readonly IdDocumentValue[];
  onChange: (next: IdDocumentValue[]) => void;
  /** The problem to show under a document's number, once the form decides to show it. */
  problemFor: (kind: IdDocumentKind) => IdDocumentProblem | null;
  /** Upload folder for the scans, e.g. /hosts/docs. */
  folder: string;
}

/**
 * Driving Licence, Voter ID, Passport and Electricity Bill: one switch each.
 * A switch that is on opens the document's number and scan upload.
 */
export default function IdDocumentsFields({ value, onChange, problemFor, folder }: Readonly<Props>) {
  const { t } = useTranslation();
  const problemText = (problem: IdDocumentProblem | null) => {
    if (problem === 'required') return t('onboarding.idDocuments.numberRequired');
    if (problem === 'invalid') return t('onboarding.idDocuments.numberInvalid');
    return null;
  };

  return (
    <Stack spacing={1.5}>
      {ID_DOCUMENTS.map((config) => {
        const doc = value.find((entry) => entry.kind === config.kind);
        const message = doc ? problemText(problemFor(config.kind)) : null;
        return (
          <Stack key={config.kind} spacing={1.5}>
            <FormControlLabel
              control={<Switch checked={Boolean(doc)} onChange={(_event, on) => onChange(toggleIdDocument(value, config.kind, on))} />}
              label={t(config.switchKey)}
            />
            {doc && (
              <>
                <TextField
                  size="small"
                  fullWidth
                  required
                  label={t(config.numberKey)}
                  value={doc.number}
                  onChange={(event) => onChange(patchIdDocument(value, config.kind, { number: event.target.value }))}
                  error={Boolean(message)}
                  helperText={message ?? t(config.hintKey)}
                />
                <MediaPickerField
                  label={t(config.imageKey)}
                  value={doc.image_url}
                  onChange={(url) => onChange(patchIdDocument(value, config.kind, { image_url: url }))}
                  helperText=" "
                  folder={folder}
                  accept="image/*"
                  deviceOnly
                />
              </>
            )}
          </Stack>
        );
      })}
    </Stack>
  );
}

/** Shown beside Aadhaar: collect one of the documents above instead where the person has one. */
export function AadhaarAlternativeWarning() {
  const { t } = useTranslation();
  return (
    <Alert severity="warning" variant="outlined" role="note">
      {t('onboarding.idDocuments.aadhaarWarning')}
    </Alert>
  );
}
