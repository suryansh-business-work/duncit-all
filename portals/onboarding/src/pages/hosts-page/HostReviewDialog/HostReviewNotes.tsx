import { TextField } from '@mui/material';
import { useTranslation } from '@duncit/app-settings';

interface Props {
  notes: string;
  setNotes: (v: string) => void;
  tagsText: string;
  setTagsText: (v: string) => void;
}

/** What the reviewer writes: the notes a rejection needs, and the tags an approval applies. */
export default function HostReviewNotes({ notes, setNotes, tagsText, setTagsText }: Readonly<Props>) {
  const { t } = useTranslation();
  return (
    <>
      <TextField
        label={t('onboarding.common.reviewerNotes')}
        value={notes}
        onChange={(e) => setNotes(e.target.value)}
        multiline
        minRows={3}
        fullWidth
        data-testid="host-review-notes"
      />
      <TextField
        label={t('onboarding.common.tags')}
        value={tagsText}
        onChange={(e) => setTagsText(e.target.value)}
        helperText={t('onboarding.hosts.commaSeparatedTagsAppliedWhenThis')}
        fullWidth
      />
    </>
  );
}
