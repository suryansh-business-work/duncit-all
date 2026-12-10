/**
 * A booking agreement as ONE reader sees it: the pod's hosts read the HOST
 * side, the venue's owner the VENUE side, and each only their own payout —
 * anyone else reads nothing. The PDF link is minted fresh on every read.
 */
import { Types } from 'mongoose';
import { PodModel } from '@modules/pods/pod/pod.model';
import { agreementPdfUrl } from './venueOffer.agreement.document';
import type { VenueAgreement, VenueOfferParty } from './venueOffer.types';

/** The pod fields the agreement and the chat's pod terms read. */
export interface AgreementPodRow {
  _id: unknown;
  pod_hosts_id?: readonly unknown[] | null;
  pod_amount?: number | null;
  min_paid_guests?: number | null;
  venue_agreement?: VenueAgreement | null;
}

const iso = (value: Date | string | null | undefined) => (value ? new Date(value).toISOString() : null);

/** The reader's side of a pod's agreement, or null when they are neither a host nor the venue's owner. */
export function readerSide(pod: AgreementPodRow, viewerId: string | null | undefined): VenueOfferParty | null {
  const record = pod.venue_agreement;
  if (!viewerId || !record) return null;
  if ((pod.pod_hosts_id ?? []).map(String).includes(String(viewerId))) return 'HOST';
  if (String(record.venue_owner_user_id) === String(viewerId)) return 'VENUE';
  return null;
}

/** The agreement as the reader sees it, or null. */
export async function agreementViewFor(pod: AgreementPodRow | null, viewerId: string | null | undefined) {
  const side = pod ? readerSide(pod, viewerId) : null;
  const record = pod?.venue_agreement;
  if (!pod || !side || !record) return null;
  const host = side === 'HOST';
  return {
    agreement_no: record.agreement_no,
    agreed_at: iso(record.agreed_at) ?? '',
    side,
    auto_accepted: !!record.auto_accepted,
    model: record.model,
    rate: record.rate,
    venue_min_guests: record.venue_min_guests,
    venue_total: record.venue_total,
    ticket_price: record.ticket_price,
    min_paid_guests: record.min_paid_guests ?? null,
    confirm_at_paid_guests: record.confirm_at_paid_guests,
    max_paid_guests: record.max_paid_guests,
    booking_cutoff_at: iso(record.booking_cutoff_at),
    payout_min: host ? record.host_payout_min : record.venue_payout_min,
    payout_max: host ? record.host_payout_max : record.venue_payout_max,
    outcome: record.outcome ?? null,
    pdf_url: await agreementPdfUrl(String(pod._id), side),
  };
}

const POD_FIELDS = 'pod_hosts_id pod_amount min_paid_guests venue_agreement';
const byRequest = new WeakMap<object, Map<string, Promise<AgreementPodRow | null>>>();

/** A pod's agreement fields, read once per GraphQL request however many offers a list carries. */
export function agreementPod(ctx: object, podId: string | null | undefined): Promise<AgreementPodRow | null> {
  if (!podId || !Types.ObjectId.isValid(podId)) return Promise.resolve(null);
  let pods = byRequest.get(ctx);
  if (!pods) {
    pods = new Map();
    byRequest.set(ctx, pods);
  }
  let pod = pods.get(podId);
  if (!pod) {
    pod = PodModel.findById(podId).select(POD_FIELDS).lean<AgreementPodRow>().exec();
    pods.set(podId, pod);
  }
  return pod;
}
