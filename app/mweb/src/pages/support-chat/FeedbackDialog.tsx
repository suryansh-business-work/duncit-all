import { useState } from 'react';
import { useMutation } from '@apollo/client/react';
import EmojiFeedbackDialog from './EmojiFeedbackDialog';
import { SUBMIT_SUPPORT_CHAT_FEEDBACK } from './queries';
import { useTranslation } from '../../i18n/useTranslation';
import { useFeatureFlag } from '../../hooks/useFeatureFlag';
import { SUPPORT_FLAGS } from '@duncit/utils';

interface Props {
  open: boolean;
  sessionId: string;
  /** Existing rating/comment so an already-rated chat shows the read-only view. */
  rating: number | null;
  comment: string | null;
  onClose: () => void;
  onSubmitted: (rating: number, comment: string) => void;
}

/** Chat satisfaction feedback (B8) — wires the chat mutation into the shared emoji dialog. */
export default function FeedbackDialog({
  open,
  sessionId,
  rating,
  comment,
  onClose,
  onSubmitted,
}: Readonly<Props>) {
  const { t } = useTranslation();
  // Rating switched off in Tech › Feature Flags: never open (the server refuses it).
  const ratingOn = useFeatureFlag(SUPPORT_FLAGS.TICKET_RATING, true);
  const [submit, { loading }] = useMutation<any>(SUBMIT_SUPPORT_CHAT_FEEDBACK);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (value: number, note: string) => {
    setError(null);
    try {
      await submit({ variables: { session_id: sessionId, rating: value, comment: note || null } });
      onSubmitted(value, note);
    } catch (e) {
      setError(e instanceof Error ? e.message : t('mweb.common.couldNotSubmitYourFeedback'));
    }
  };

  return (
    <EmojiFeedbackDialog
      open={open && ratingOn}
      existingRating={rating}
      existingComment={comment}
      busy={loading}
      error={error}
      onSubmit={handleSubmit}
      onClose={onClose}
    />
  );
}
