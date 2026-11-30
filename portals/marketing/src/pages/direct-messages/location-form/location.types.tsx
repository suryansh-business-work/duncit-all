import { z } from 'zod';
import type { Translate } from '@duncit/shell';
import type { SocialChatLocationInput } from '../queries';

/** The boxes as typed; the numbers are read when the form is submitted. */
export interface LocationValues {
  latitude: string;
  longitude: string;
  label: string;
}

export const MAX_PLACE_LABEL = 200;
const MAX_LATITUDE = 90;
const MAX_LONGITUDE = 180;

export const blankLocation = (): LocationValues => ({ latitude: '', longitude: '', label: '' });

const coordinate = (limit: number, message: string) =>
  z
    .string()
    .trim()
    .refine((value) => value !== '' && Math.abs(Number(value)) <= limit, message);

/** A place on the map, with a short name at most; the server checks the same. */
export const locationSchema = (t: Translate) =>
  z.object({
    latitude: coordinate(MAX_LATITUDE, t('marketing.chats.latitudeInvalid')),
    longitude: coordinate(MAX_LONGITUDE, t('marketing.chats.longitudeInvalid')),
    label: z.string().trim().max(MAX_PLACE_LABEL, t('marketing.chats.placeTooLong', { vars: { max: MAX_PLACE_LABEL } })),
  });

export const locationInput = (values: LocationValues): SocialChatLocationInput => ({
  latitude: Number(values.latitude),
  longitude: Number(values.longitude),
  label: values.label.trim(),
});

export interface LocationFormProps {
  onSubmit: (location: SocialChatLocationInput) => void;
  onCancel: () => void;
}
