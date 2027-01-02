import { Card, Link, Stack, TextField } from '@mui/material';
import { radii, spacing } from '@duncit/auth-tokens';
import { DuncitButton } from '@duncit/buttons';
import { useTranslation } from '@duncit/app-settings';

interface Props {
  documents: { type: string; url: string }[];
  locked: boolean;
  onRename: (index: number, type: string) => void;
  onRemove: (index: number) => void;
}

/** One card per document, as the member app draws them. */
export default function DocumentCards({ documents, locked, onRename, onRemove }: Readonly<Props>) {
  const { t } = useTranslation();
  const uploaded = t('partners.common.uploaded');
  const remove = t('partners.registerVenuePage.removeDocument');
  return (
    <Stack spacing={`${spacing.md}px`} data-testid="brand-wizard-document-list">
      {documents.map((doc, index) => (
        <Card key={doc.url} sx={{ borderRadius: `${radii.xl}px`, p: `${spacing.card}px` }}>
          <TextField
            fullWidth
            label={t('partners.brandWizard.documents.typeLabel')}
            helperText={t('partners.brandWizard.documents.typeHint')}
            value={doc.type}
            disabled={locked}
            onChange={(event) => onRename(index, event.target.value)}
          />
          <Stack direction="row" sx={{ justifyContent: 'space-between', alignItems: 'center', mt: `${spacing.sm}px` }}>
            <Link href={doc.url} target="_blank" rel="noopener noreferrer" variant="button" aria-label={`${uploaded}, ${doc.type}`}>
              {uploaded}
            </Link>
            {locked ? null : (
              <DuncitButton size="small" color="error" onClick={() => onRemove(index)} data-testid="brand-wizard-document-remove">
                {remove}
              </DuncitButton>
            )}
          </Stack>
        </Card>
      ))}
    </Stack>
  );
}
