import { GraphQLError } from 'graphql';
import { UserModel } from '@modules/access/user/user.model';
import { ATTENDEE_NAME_DISPLAYS, DEFAULT_NAME_DISPLAY, type AttendeeNameDisplay } from '@modules/clubs/clubWhatsapp/clubWa.constants';

/**
 * How a member is named where other people can read it: a club's WhatsApp
 * attendee list. First name until they choose; ANONYMOUS counts them only.
 */

const isDisplay = (value: unknown): value is AttendeeNameDisplay => ATTENDEE_NAME_DISPLAYS.some((display) => display === value);

export async function myAttendeeNameDisplay(userId: string): Promise<AttendeeNameDisplay> {
  const user = await UserModel.findById(userId).select('metadata.attendee_name_display').lean<{ metadata?: { attendee_name_display?: string | null } | null }>();
  const stored = user?.metadata?.attendee_name_display;
  return isDisplay(stored) ? stored : DEFAULT_NAME_DISPLAY;
}

export async function setMyAttendeeNameDisplay(userId: string, display: unknown): Promise<AttendeeNameDisplay> {
  if (!isDisplay(display)) throw new GraphQLError('Pick first name, full name or anonymous.', { extensions: { code: 'BAD_USER_INPUT', field: 'display' } });
  await UserModel.updateOne({ _id: userId }, { $set: { 'metadata.attendee_name_display': display } });
  return display;
}
