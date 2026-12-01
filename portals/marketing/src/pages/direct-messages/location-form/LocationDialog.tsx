import { useId } from 'react';
import { Dialog, DialogContent, DialogTitle } from '@mui/material';
import { useTranslation } from '@duncit/app-settings';
import LocationForm from './location.form';
import type { LocationFormProps } from './location.types';

/** Pick the place a message sends; it goes as a map link, which every network shows. */
export default function LocationDialog({ onSubmit, onCancel }: Readonly<LocationFormProps>) {
  const { t } = useTranslation();
  const titleId = useId();
  return (
    <Dialog open onClose={onCancel} fullWidth maxWidth="xs" aria-labelledby={titleId} data-testid="chat-location-dialog">
      <DialogTitle id={titleId}>{t('marketing.chats.locationTitle')}</DialogTitle>
      <DialogContent>
        <LocationForm onSubmit={onSubmit} onCancel={onCancel} />
      </DialogContent>
    </Dialog>
  );
}
