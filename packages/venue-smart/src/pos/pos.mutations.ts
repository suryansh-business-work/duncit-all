import { gql, type TypedDocumentNode } from '@apollo/client';
import type {
  MutationApplyVenuePosDiscountArgs,
  MutationApproveVenuePosRefundArgs,
  MutationCheckVenuePosUpiPaymentArgs,
  MutationCloseVenueShiftArgs,
  MutationCreateVenuePosOrderArgs,
  MutationHoldVenuePosOrderArgs,
  MutationMergeVenuePosOrdersArgs,
  MutationMoveVenuePosOrderTableArgs,
  MutationOpenVenueShiftArgs,
  MutationRecordVenuePosCardPaymentArgs,
  MutationRecordVenuePosCashPaymentArgs,
  MutationRejectVenuePosRefundArgs,
  MutationReprintVenuePosKotArgs,
  MutationRequestVenuePosRefundArgs,
  MutationResumeVenuePosOrderArgs,
  MutationSendVenuePosKotArgs,
  MutationStartVenuePosUpiPaymentArgs,
  MutationUpdateVenuePosOrderLinesArgs,
  MutationVoidVenuePosOrderArgs,
} from '@duncit/gql-types';
import { POS_ORDER_FIELDS, SHIFT_FIELDS } from './pos.documents';
import type { PosKot, PosOrder, PosPayment, PosShift } from './pos.types';

/**
 * The counter's writes. Every one carries the client operation id of the tap
 * that made it (reused on a retry) and answers with the bill as the server now
 * has it.
 */

type OrderAnswer<K extends string> = Record<K, PosOrder>;
type PaymentAnswer<K extends string> = Record<K, { order: PosOrder; payment: PosPayment | null }>;

export const OPEN_SHIFT: TypedDocumentNode<{ openVenueShift: PosShift }, MutationOpenVenueShiftArgs> = gql`
  mutation WebPosOpenShift($input: OpenVenueShiftInput!) {
    openVenueShift(input: $input) {
      ...WebPosShiftFields
    }
  }
  ${SHIFT_FIELDS}
`;

export const CLOSE_SHIFT: TypedDocumentNode<{ closeVenueShift: PosShift }, MutationCloseVenueShiftArgs> = gql`
  mutation WebPosCloseShift($input: CloseVenueShiftInput!) {
    closeVenueShift(input: $input) {
      ...WebPosShiftFields
    }
  }
  ${SHIFT_FIELDS}
`;

export const CREATE_ORDER: TypedDocumentNode<OrderAnswer<'createVenuePosOrder'>, MutationCreateVenuePosOrderArgs> = gql`
  mutation WebPosCreateOrder($input: CreateVenuePosOrderInput!) {
    createVenuePosOrder(input: $input) {
      ...WebPosOrderFields
    }
  }
  ${POS_ORDER_FIELDS}
`;

export const UPDATE_LINES: TypedDocumentNode<OrderAnswer<'updateVenuePosOrderLines'>, MutationUpdateVenuePosOrderLinesArgs> = gql`
  mutation WebPosUpdateLines($input: UpdateVenuePosOrderLinesInput!) {
    updateVenuePosOrderLines(input: $input) {
      ...WebPosOrderFields
    }
  }
  ${POS_ORDER_FIELDS}
`;

export const HOLD_ORDER: TypedDocumentNode<OrderAnswer<'holdVenuePosOrder'>, MutationHoldVenuePosOrderArgs> = gql`
  mutation WebPosHold($input: VenuePosOrderStepInput!) {
    holdVenuePosOrder(input: $input) {
      ...WebPosOrderFields
    }
  }
  ${POS_ORDER_FIELDS}
`;

export const RESUME_ORDER: TypedDocumentNode<OrderAnswer<'resumeVenuePosOrder'>, MutationResumeVenuePosOrderArgs> = gql`
  mutation WebPosResume($input: VenuePosOrderStepInput!) {
    resumeVenuePosOrder(input: $input) {
      ...WebPosOrderFields
    }
  }
  ${POS_ORDER_FIELDS}
`;

export const MOVE_TABLE: TypedDocumentNode<OrderAnswer<'moveVenuePosOrderTable'>, MutationMoveVenuePosOrderTableArgs> = gql`
  mutation WebPosMoveTable($input: MoveVenuePosOrderTableInput!) {
    moveVenuePosOrderTable(input: $input) {
      ...WebPosOrderFields
    }
  }
  ${POS_ORDER_FIELDS}
`;

export const MERGE_ORDERS: TypedDocumentNode<OrderAnswer<'mergeVenuePosOrders'>, MutationMergeVenuePosOrdersArgs> = gql`
  mutation WebPosMerge($input: MergeVenuePosOrdersInput!) {
    mergeVenuePosOrders(input: $input) {
      ...WebPosOrderFields
    }
  }
  ${POS_ORDER_FIELDS}
`;

export const APPLY_DISCOUNT: TypedDocumentNode<OrderAnswer<'applyVenuePosDiscount'>, MutationApplyVenuePosDiscountArgs> = gql`
  mutation WebPosDiscount($input: ApplyVenuePosDiscountInput!) {
    applyVenuePosDiscount(input: $input) {
      ...WebPosOrderFields
    }
  }
  ${POS_ORDER_FIELDS}
`;

export const VOID_ORDER: TypedDocumentNode<OrderAnswer<'voidVenuePosOrder'>, MutationVoidVenuePosOrderArgs> = gql`
  mutation WebPosVoid($input: VoidVenuePosOrderInput!) {
    voidVenuePosOrder(input: $input) {
      ...WebPosOrderFields
    }
  }
  ${POS_ORDER_FIELDS}
`;

export const SEND_KOT: TypedDocumentNode<
  { sendVenuePosKot: { order: PosOrder; new_kot_ids: string[] } },
  MutationSendVenuePosKotArgs
> = gql`
  mutation WebPosSendKot($input: VenuePosOrderStepInput!) {
    sendVenuePosKot(input: $input) {
      order {
        ...WebPosOrderFields
      }
      new_kot_ids
    }
  }
  ${POS_ORDER_FIELDS}
`;

export const REPRINT_KOT: TypedDocumentNode<{ reprintVenuePosKot: PosKot }, MutationReprintVenuePosKotArgs> = gql`
  mutation WebPosReprintKot($kot_id: ID!) {
    reprintVenuePosKot(kot_id: $kot_id) {
      id
      kot_no
      station
      status
      table_label
      order_no
      note
      lines {
        line_id
        name
        size
        modifiers
        note
        qty
      }
    }
  }
`;

const PAYMENT_FIELDS = gql`
  fragment WebPosPaymentFields on VenuePosPayment {
    id
    method
    amount_paise
    status
    qr_image_url
    qr_close_by
    change_paise
    line_ids
  }
`;

export const START_UPI: TypedDocumentNode<PaymentAnswer<'startVenuePosUpiPayment'>, MutationStartVenuePosUpiPaymentArgs> = gql`
  mutation WebPosStartUpi($input: StartVenuePosUpiPaymentInput!) {
    startVenuePosUpiPayment(input: $input) {
      order {
        ...WebPosOrderFields
      }
      payment {
        ...WebPosPaymentFields
      }
    }
  }
  ${POS_ORDER_FIELDS}
  ${PAYMENT_FIELDS}
`;

export const CHECK_UPI: TypedDocumentNode<PaymentAnswer<'checkVenuePosUpiPayment'>, MutationCheckVenuePosUpiPaymentArgs> = gql`
  mutation WebPosCheckUpi($input: CheckVenuePosUpiPaymentInput!) {
    checkVenuePosUpiPayment(input: $input) {
      order {
        ...WebPosOrderFields
      }
      payment {
        ...WebPosPaymentFields
      }
    }
  }
  ${POS_ORDER_FIELDS}
  ${PAYMENT_FIELDS}
`;

export const RECORD_CASH: TypedDocumentNode<PaymentAnswer<'recordVenuePosCashPayment'>, MutationRecordVenuePosCashPaymentArgs> = gql`
  mutation WebPosCash($input: RecordVenuePosCashPaymentInput!) {
    recordVenuePosCashPayment(input: $input) {
      order {
        ...WebPosOrderFields
      }
      payment {
        ...WebPosPaymentFields
      }
    }
  }
  ${POS_ORDER_FIELDS}
  ${PAYMENT_FIELDS}
`;

export const RECORD_CARD: TypedDocumentNode<PaymentAnswer<'recordVenuePosCardPayment'>, MutationRecordVenuePosCardPaymentArgs> = gql`
  mutation WebPosCard($input: RecordVenuePosCardPaymentInput!) {
    recordVenuePosCardPayment(input: $input) {
      order {
        ...WebPosOrderFields
      }
      payment {
        ...WebPosPaymentFields
      }
    }
  }
  ${POS_ORDER_FIELDS}
  ${PAYMENT_FIELDS}
`;

export const REQUEST_REFUND: TypedDocumentNode<OrderAnswer<'requestVenuePosRefund'>, MutationRequestVenuePosRefundArgs> = gql`
  mutation WebPosRequestRefund($input: RequestVenuePosRefundInput!) {
    requestVenuePosRefund(input: $input) {
      ...WebPosOrderFields
    }
  }
  ${POS_ORDER_FIELDS}
`;

export const APPROVE_REFUND: TypedDocumentNode<OrderAnswer<'approveVenuePosRefund'>, MutationApproveVenuePosRefundArgs> = gql`
  mutation WebPosApproveRefund($input: DecideVenuePosRefundInput!) {
    approveVenuePosRefund(input: $input) {
      ...WebPosOrderFields
    }
  }
  ${POS_ORDER_FIELDS}
`;

export const REJECT_REFUND: TypedDocumentNode<OrderAnswer<'rejectVenuePosRefund'>, MutationRejectVenuePosRefundArgs> = gql`
  mutation WebPosRejectRefund($input: RejectVenuePosRefundInput!) {
    rejectVenuePosRefund(input: $input) {
      ...WebPosOrderFields
    }
  }
  ${POS_ORDER_FIELDS}
`;
