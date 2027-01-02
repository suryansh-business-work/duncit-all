/**
 * The English copy of a booking request's deadline sentences and phone push
 * (`venueOffer/venueRequest.text`), spread into EMAIL_FALLBACK with the offer
 * emails'. In its own file, which imports nothing, so the bundle never depends
 * on the order modules load in.
 */
export const VENUE_REQUEST_FALLBACK: Record<string, string> = {
  'email.venueRequest.minutes': '{minutes} min',
  'email.venueRequest.hours': '{hours} h',
  'email.venueRequest.hoursMinutes': '{hours} h {minutes} min',
  'email.venueRequest.replyBy': '{answerBy} ({left} left)',
  'email.venueRequest.replyByWhatsapp': '{answerBy} ({left} left; if unanswered it is cancelled automatically)',
  'email.venueRequest.slotTimeWhatsapp': '{time} (answer by {answerBy}, {left} left, or it is cancelled automatically)',
  'email.venueRequest.slotDeadline': 'Approve or decline by {answerBy} ({left} left), or the request is cancelled automatically.',
  'email.venueRequest.pushTitle': 'New booking request: {pod}',
  'email.venueRequest.pushCounterTitle': 'Host countered: {pod}',
  'email.venueRequest.pushReminderTitle': 'Still waiting for your answer: {pod}',
  'email.venueRequest.pushBody': 'Accept or decline by {answerBy} ({left} left), or it is cancelled automatically.',
  'email.venueRequest.expiredTitle': 'Time ran out on your slot request',
  'email.venueRequest.expiredBody':
    '"{pod}" ({when}) was cancelled automatically because the time to answer ran out. Send it to this or another venue.',
};
