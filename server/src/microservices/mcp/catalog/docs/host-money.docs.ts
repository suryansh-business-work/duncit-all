import type { FieldDocs } from '../field-docs';

/** What a host is shown before and after a pod: the previews and the settlement, with their commission offers. */

export const HOST_MONEY_DOCS: FieldDocs = {
  'QUERY:potentialPodEarnings': {
    summary:
      'What the signed-in host would earn on a pod, at their own rates and with the commission offers they and the venue hold: commission_offers names them and commission_saving is what the host gains by them. Read-only: no offer is used up.',
    args: {
      pod_amount: 'The ticket price per spot in rupees, GST included.',
      no_of_spots: "Every spot, the host's own free one included; the server bills one fewer.",
      venue_id: "The venue, when there is one: its commission and its own offer are priced in.",
      venue_amount: "What the venue is paid in rupees: the slot's price, or an offer quote's venue_payout.",
      venue_offer_model: 'How an offer pays the venue, when the booking is an offer.',
      venue_hours: 'How many hours the venue is booked for.',
      own_venue: "true for a pod at the host's own venue: their own-venue commission and no venue money. Send no venue_id.",
    },
  },
  'QUERY:suggestedTicketPrices': {
    summary: 'Up to five ticket prices that leave the signed-in host something, each with what they would earn at it.',
    args: {
      no_of_spots: "Every spot, the host's own free one included.",
      venue_id: 'The venue, when there is one.',
      venue_amount: "What the venue is paid in rupees.",
      own_venue: "true for a pod at the host's own venue: priced at their own-venue commission.",
    },
  },
  'QUERY:podFinanceBreakdown': {
    summary:
      "One pod's whole money: what was collected, every deduction, and who receives what — live, or frozen once settled. commission_offers are the offers it carries and commission_waived what Duncit gave up on it. For its host, its venue's owner and finance staff.",
    args: { pod_id: 'The pod.' },
  },
  'QUERY:podSettlementPreview': {
    summary: 'What completing a pod would pay its host and venue right now, on the guests marked present and at its commission offers. Writes nothing.',
    args: {
      pod_id: 'The pod.',
      venue_bill_amount: "The venue's final bill in rupees; 0 when there is none.",
      host_user_id: "Which of the pod's hosts is paid. Default: the first.",
      include_slot_price: 'true pays the bill on top of the booked slot price, false instead of it. Leave it out and the bill is evidence only.',
      venue_pax: 'People the venue counted, on a per-guest booking.',
      overtime_hours: 'Hours past the booking.',
      venue_extra_amount: 'Anything else owed to the venue in rupees.',
    },
  },
  'MUTATION:completePodSettlement': {
    summary:
      'Complete a pod: freezes its settlement at the rates and commission offers it has and asks Finance to approve the payouts. Cannot be undone by the host. Show podSettlementPreview first and only run it on a yes.',
  },
};
