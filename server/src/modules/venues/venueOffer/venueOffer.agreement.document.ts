/**
 * One side's copy of a booking agreement, as a file and as a link.
 *
 *   GET /agreements/:token/agreement.pdf
 *
 * The link exists for the same reason the ticket PDF's does: WhatsApp's
 * document header is fetched by AiSensy from its own servers with no session,
 * so the link itself is the credential — signed, naming one pod and one side,
 * and expiring. The app opens the same link (minted fresh on every read), so a
 * copy is one tap from "Your pods" and the venue's bookings. The email carries
 * the file itself.
 */
import { Router, type Request, type Response } from 'express';
import { getUrlConfigs } from '@config/url-configs';
import { signedLink } from '@utils/signed-link';
import { joinUrl } from '@utils/url';
import { appDate, appDateTime, appTime } from '@utils/app-time';
import { logs } from '@observability/log';
import { PodModel } from '@modules/pods/pod/pod.model';
import { VenueModel } from '@modules/venues/venue/venue.model';
import { VenueSlotModel } from '@modules/venues/venueSlot/venueSlot.model';
import { UserModel } from '@modules/access/user/user.model';
import { getFinanceSettings } from '@modules/finance/finance/finance.model';
import { contactName, CONTACT_FIELDS } from '@modules/pods/podChangeRequest/podChangeRequest.common';
import { agreementPdfFilename, renderAgreementPdf, type AgreementPdfData } from './venueOffer.agreement.pdf';
import type { VenueAgreement, VenueOfferParty } from './venueOffer.types';

/** Seven days: long enough for a queued WhatsApp and a link opened from the email's week; the file holds no access code. */
export const AGREEMENT_PDF_TTL_MS = 7 * 24 * 60 * 60_000;

const link = signedLink('venue-agreement-pdf', AGREEMENT_PDF_TTL_MS);

const SIDES: readonly VenueOfferParty[] = ['HOST', 'VENUE'];

export const signAgreementToken = (podId: string, side: VenueOfferParty, now?: number) => link.sign(`${podId}:${side}`, now);

/** The pod and side a token names, or null when it is forged, expired or malformed. */
export function verifyAgreementToken(token: string, now?: number): { podId: string; side: VenueOfferParty } | null {
  const named = link.verify(token, now);
  const [podId, side] = (named ?? '').split(':');
  if (!podId || !SIDES.includes(side as VenueOfferParty)) return null;
  return { podId, side: side as VenueOfferParty };
}

/** Where one side's copy can be fetched from, for the next seven days. */
export async function agreementPdfUrl(podId: string, side: VenueOfferParty): Promise<string> {
  const { serverUrl } = await getUrlConfigs();
  return joinUrl(serverUrl, `/agreements/${signAgreementToken(podId, side)}/agreement.pdf`);
}

/** Everything a copy prints, in the admin's time zone; null when the pod or its agreement is gone. */
export async function agreementPdfData(podId: string, side: VenueOfferParty): Promise<AgreementPdfData | null> {
  const pod = await PodModel.findById(podId).select('pod_title pod_hosts_id venue_agreement').lean();
  const record = pod?.venue_agreement as VenueAgreement | null | undefined;
  if (!pod || !record) return null;
  const [venue, host, finance, slotWindow] = await Promise.all([
    VenueModel.findById(record.venue_id).select('venue_name').lean(),
    UserModel.findById(pod.pod_hosts_id?.[0]).select(CONTACT_FIELDS).lean(),
    getFinanceSettings(),
    VenueSlotModel.findById(record.venue_slot_id).select('start_at end_at').lean(),
  ]);
  return {
    side,
    record,
    pod_title: pod.pod_title ?? '',
    venue_name: venue?.venue_name ?? '',
    host_name: contactName(host) || 'Host',
    date: slotWindow ? appDate(slotWindow.start_at) : '',
    time: slotWindow ? `${appTime(slotWindow.start_at)} – ${appTime(slotWindow.end_at)}` : '',
    agreed_on: appDateTime(record.agreed_at),
    cutoff: record.booking_cutoff_at ? appDateTime(record.booking_cutoff_at) : null,
    currency_symbol: finance.currency_symbol || '₹',
  };
}

/** One side's copy as a file, or null when there is no agreement to print. */
export async function agreementPdfFor(podId: string, side: VenueOfferParty): Promise<{ pdf: Buffer; filename: string } | null> {
  const data = await agreementPdfData(podId, side);
  if (!data) return null;
  return { pdf: await renderAgreementPdf(data), filename: agreementPdfFilename(data.record.agreement_no) };
}

const NO_STORE = { 'Cache-Control': 'no-store, max-age=0', 'X-Robots-Tag': 'noindex, nofollow' } as const;

async function serveAgreementPdf(req: Request, res: Response): Promise<void> {
  const named = verifyAgreementToken(String(req.params.token));
  const file = named ? await agreementPdfFor(named.podId, named.side) : null;
  if (!file) {
    // The same answer for a forged link and a missing pod: a bad token learns nothing.
    res.set(NO_STORE).status(404).type('text/plain').send('Not found\n');
    return;
  }
  res.set(NO_STORE).type('application/pdf').attachment(file.filename).send(file.pdf);
}

export function buildAgreementRouter(): Router {
  const router = Router();
  router.get('/:token/agreement.pdf', (req, res) => {
    serveAgreementPdf(req, res).catch((error) => {
      logs.server.error('venueOffer', 'serveAgreementPdf', { error });
      if (!res.headersSent) res.set(NO_STORE).status(500).type('text/plain').send('Error\n');
    });
  });
  return router;
}
