import { useState } from 'react';
import { useMutation } from '@apollo/client/react';
import EmojiFeedbackDialog from '../support-chat/EmojiFeedbackDialog';
import { SUBMIT_TICKET_FEEDBACK } from './queries';
import { useTranslation } from '../../i18n/useTranslation';
import { useFeatureFlag } from '../../hooks/useFeatureFlag';
import { SUPPORT_FLAGS } from '@duncit/utils';

interface Props {
  open: boolean;
  ticketId: string;
  /** Existing rating/comment so an already-rated ticket shows the read-only view. */
  rating: number | null;
  comment: string | null;
  onClose: () => void;
  onSubmitted: (rating: number, comment: string) => void;
}

/** Ticket satisfaction feedback (B8) — wires the ticket mutation into the shared emoji dialog. */
export default function TicketFeedbackDialog({
  open,
  ticketId,
  rating,
  comment,
  onClose,
  onSubmitted,
}: Readonly<Props>) {
  const { t } = useTranslation();
  // Rating switched off in Tech › Feature Flags: never open (the server refuses it).
  const ratingOn = useFeatureFlag(SUPPORT_FLAGS.TICKET_RATING, true);
  const [submit, { loading }] = useMutation<any>(SUBMIT_TICKET_FEEDBACK);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (value: number, note: string) => {
    setError(null);
    try {
      await submit({ variables: { ticket_id: ticketId, rating: value, comment: note || null } });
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
