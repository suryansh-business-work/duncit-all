/**
 * Sends a booking agreement to both sides, once it is written: every host and
 * the venue owner get their OWN copy — the PDF attached to an email and as the
 * document of a WhatsApp message (HOST_VENUE_AGREEMENT / VENUE_BOOKING_AGREEMENT),
 * plus an in-app note. Each copy shows only the reader's own payout.
 *
 * Called once per booking (the agreement is written once), and best-effort:
 * a failed send is logged, never thrown, and never undoes the booking.
 */
import { UserModel } from '@modules/access/user/user.model';
import { PodModel } from '@modules/pods/pod/pod.model';
import { VenueModel } from '@modules/venues/venue/venue.model';
import { CONTACT_FIELDS, contactName } from '@modules/pods/podChangeRequest/podChangeRequest.common';
import { whatsappService } from '@modules/platform/whatsapp/whatsapp.service';
import { podImageAssets } from '@modules/platform/whatsapp/whatsapp.assets';
import { sendEmail } from '@services/email/email.service';
import { getUrlConfigs } from '@config/url-configs';
import { trimTrailingSlash } from '@utils/url';
import { escapeHtml } from '@utils/html';
import { logs } from '@observability/log';
import { agreementPdfData, agreementPdfUrl } from './venueOffer.agreement.document';
import { agreementPdfFilename, renderAgreementPdf, type AgreementPdfData } from './venueOffer.agreement.pdf';
import { inAppOfferNote } from './venueOffer.notify';
import type { VenueAgreement, VenueOfferParty } from './venueOffer.types';

const money = (symbol: string, value: number) =>
  `${symbol}${(Math.round(value * 100) / 100).toLocaleString('en-IN', { maximumFractionDigits: 2 })}`;

/** Who one copy goes to. */
interface Reader {
  side: VenueOfferParty;
  user: Record<string, unknown> | null;
  name: string;
  email: string;
}

const SLUG: Record<VenueOfferParty, string> = { HOST: 'host-venue-agreement', VENUE: 'venue-booking-agreement' };
const WA_EVENT: Record<VenueOfferParty, string> = { HOST: 'HOST_VENUE_AGREEMENT', VENUE: 'VENUE_BOOKING_AGREEMENT' };

/** The reader's payout range, e.g. "₹916 – ₹2,136". */
export function payoutRange(record: VenueAgreement, side: VenueOfferParty, symbol: string): string {
  const min = side === 'HOST' ? record.host_payout_min : record.venue_payout_min;
  const max = side === 'HOST' ? record.host_payout_max : record.venue_payout_max;
  return min === max ? money(symbol, max) : `${money(symbol, min)} – ${money(symbol, max)}`;
}

/** The one-line rule, or "—" when the host set no minimum. */
export function goAheadLine(data: AgreementPdfData): string {
  const { record } = data;
  if (!record.min_paid_guests || !data.cutoff) return '—';
  return `${record.min_paid_guests} paid guests by ${data.cutoff}, else a 100% refund to every guest`;
}

async function sendCopy(podId: string, reader: Reader, data: AgreementPdfData, media: unknown, chatUrl: string) {
  const symbol = data.currency_symbol;
  const range = payoutRange(data.record, reader.side, symbol);
  const [pdf, url] = await Promise.all([renderAgreementPdf({ ...data, side: reader.side }), agreementPdfUrl(podId, reader.side)]);
  const filename = agreementPdfFilename(data.record.agreement_no);
  const entityId = `${data.record.agreement_no}:${reader.side}:${String(reader.user?._id ?? reader.email)}`;
  if (reader.email) {
    await sendEmail({
      to: reader.email,
      subject: `Agreed terms for ${data.pod_title}`,
      template: SLUG[reader.side],
      category: 'transactional',
      vars: {
        name: escapeHtml(reader.name),
        pod: escapeHtml(data.pod_title),
        venue: escapeHtml(data.venue_name),
        host: escapeHtml(data.host_name),
        date: escapeHtml(data.date),
        time: escapeHtml(data.time),
        agreement_no: escapeHtml(data.record.agreement_no),
        payout_range: escapeHtml(range),
        go_ahead: escapeHtml(goAheadLine(data)),
        view_url: url,
        chat_url: chatUrl,
      },
      attachments: [{ filename, content: pdf, contentType: 'application/pdf' }],
    }).catch((error: unknown) => logs.server.error('venueOffer', 'agreementEmail', { error, pod_id: podId, side: reader.side }));
  }
  await whatsappService.send({
    event: WA_EVENT[reader.side],
    entityId,
    user: reader.user,
    name: reader.name,
    assets: { ...podImageAssets(media as never), DOCUMENT: { url, filename } },
    params: [reader.name, data.pod_title, data.venue_name, data.date, data.time, data.record.agreement_no, range, url],
  });
}

/** Both sides' copies, and the in-app notes. Never throws. */
export async function sendVenueAgreement(podId: string, record: VenueAgreement): Promise<void> {
  try {
    const [data, pod, venue] = await Promise.all([
      agreementPdfData(podId, 'HOST'),
      PodModel.findById(podId).select('pod_hosts_id pod_images_and_videos').lean(),
      VenueModel.findById(record.venue_id).select('owner_user_id owner_email owner_name').lean(),
    ]);
    if (!data || !pod || !venue) return;
    const [hosts, owner, urls] = await Promise.all([
      UserModel.find({ _id: { $in: pod.pod_hosts_id ?? [] } }).select(CONTACT_FIELDS).lean(),
      UserModel.findById(venue.owner_user_id).select(CONTACT_FIELDS).lean(),
      getUrlConfigs(),
    ]);
    const readers: Reader[] = [
      ...hosts.map((host) => ({
        side: 'HOST' as const,
        user: host as Record<string, unknown>,
        name: contactName(host) || 'Host',
        email: String(host?.auth?.email ?? '').trim(),
      })),
      {
        side: 'VENUE',
        user: owner as Record<string, unknown> | null,
        name: (venue.owner_name ?? '').trim() || contactName(owner) || data.venue_name,
        email: (venue.owner_email ?? '').trim() || String(owner?.auth?.email ?? '').trim(),
      },
    ];
    const chat: Record<VenueOfferParty, string> = {
      HOST: `${trimTrailingSlash(urls.mwebUrl)}/venue-chat/${podId}`,
      VENUE: `${trimTrailingSlash(urls.partnersUrl)}/venues/pods/${podId}/chat`,
    };
    for (const reader of readers) {
      // eslint-disable-next-line no-await-in-loop -- AiSensy is rate-limited; a booking has a handful of readers
      await sendCopy(podId, reader, data, pod.pod_images_and_videos, chat[reader.side]).catch((error: unknown) =>
        logs.server.error('venueOffer', 'agreementCopy', { error, pod_id: podId, side: reader.side })
      );
    }
    const body = `${data.pod_title}: the terms are agreed. Your contract (${record.agreement_no}) is in your email and on WhatsApp.`;
    await inAppOfferNote(pod.pod_hosts_id ?? [], 'Booking agreed', body, podId);
    await inAppOfferNote([venue.owner_user_id], 'Booking agreed', body, podId);
  } catch (error) {
    logs.server.error('venueOffer', 'sendVenueAgreement', { error, pod_id: podId });
  }
}
