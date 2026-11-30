import { gql } from '@/generated/graphql';

/**
 * Live money-waterfall preview for a pod given the entered venue bill and extra
 * charges. The extra charges always go (0 included) and the old slot-price
 * choice never does: that is how the server knows the venue is paid the agreed
 * amount, with the bill as its proof (mWeb: POD_SETTLEMENT_PREVIEW).
 * `venue_pax` is the guests the venue is paid for — on an agreed per-guest
 * booking the people who came (or the count entered), never below its
 * minimum; `venue_people_counted` is only the roster's raw count.
 */
export const PodSettlementPreviewDocument = gql(`
  query MobilePodSettlementPreview(
    $pod_id: ID!
    $venue_bill_amount: Float!
    $venue_extra_amount: Float
    $venue_pax: Int
    $overtime_hours: Float
  ) {
    podSettlementPreview(
      pod_id: $pod_id
      venue_bill_amount: $venue_bill_amount
      venue_extra_amount: $venue_extra_amount
      venue_pax: $venue_pax
      overtime_hours: $overtime_hours
    ) {
      is_free
      currency_symbol
      collected_total
      has_venue
      paying_attendees
      attended_seats
      booked_seats
      venue_bill
      venue_slot_price
      include_slot_price
      venue_extra_amount
      venue_min_guests
      venue_pax
      venue_agreed_model
      venue_agreed_rate
      venue_commission_inclusive
      complete_deadline
      complete_expired
      host_payout_amount
      waterfall {
        amount
        gst_pct
        gst_amount
        net_amount
        platform_fee_pct
        platform_fee_amount
        pool_amount
        club_admin_pct
        club_admin_amount
        venue_amount
        venue_commission_pct
        venue_commission_amount
        venue_receives
        host_amount
        host_commission_pct
        host_commission_amount
        host_receives
        host_earn_pct
      }
    }
  }
`);

/** Host completes a pod: enter venue bill amount + party media -> reconciled releases. */
export const CompletePodSettlementDocument = gql(`
  mutation MobileCompletePodSettlement($input: CompletePodInput!) {
    completePodSettlement(input: $input) {
      settlement {
        currency_symbol
        host {
          payout_amount
        }
      }
      releases {
        id
        kind
        status
      }
    }
  }
`);

/** The signed-in host's completion payouts (their "Host Share" history). */
export const MyHostPayoutsDocument = gql(`
  query MobileMyHostPayouts {
    myHostPayouts {
      id
      pod_title
      status
      amount_requested
      approved_amount
      breakdown {
        collected_total
        venue_bill
        gst_pct
        gst_amount
        duncit_pct
        duncit_amount
        payout_pct
        payout_amount
        version
        share_amount
        commission_pct
        commission_amount
      }
      created_at
    }
    publicFinanceSettings {
      currency_symbol
    }
  }
`);
