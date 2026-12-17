import { gql } from '@/generated/graphql';

/**
 * Venue Smart POS writes. Every write that moves a bill or money carries the
 * client op id of the tap that made it, so a retried tap is applied once.
 */

export const VsPosOpenShiftDocument = gql(`
  mutation VsPosOpenShift($input: OpenVenueShiftInput!) {
    openVenueShift(input: $input) {
      ...VsPosShift
    }
  }
`);

export const VsPosCloseShiftDocument = gql(`
  mutation VsPosCloseShift($input: CloseVenueShiftInput!) {
    closeVenueShift(input: $input) {
      ...VsPosShift
    }
  }
`);

export const VsPosCreateBillDocument = gql(`
  mutation VsPosCreateBill($input: CreateVenuePosOrderInput!) {
    createVenuePosOrder(input: $input) {
      ...VsPosBill
    }
  }
`);

export const VsPosUpdateLinesDocument = gql(`
  mutation VsPosUpdateLines($input: UpdateVenuePosOrderLinesInput!) {
    updateVenuePosOrderLines(input: $input) {
      ...VsPosBill
    }
  }
`);

export const VsPosHoldDocument = gql(`
  mutation VsPosHold($input: VenuePosOrderStepInput!) {
    holdVenuePosOrder(input: $input) {
      ...VsPosBill
    }
  }
`);

export const VsPosResumeDocument = gql(`
  mutation VsPosResume($input: VenuePosOrderStepInput!) {
    resumeVenuePosOrder(input: $input) {
      ...VsPosBill
    }
  }
`);

export const VsPosMoveTableDocument = gql(`
  mutation VsPosMoveTable($input: MoveVenuePosOrderTableInput!) {
    moveVenuePosOrderTable(input: $input) {
      ...VsPosBill
    }
  }
`);

export const VsPosMergeDocument = gql(`
  mutation VsPosMerge($input: MergeVenuePosOrdersInput!) {
    mergeVenuePosOrders(input: $input) {
      ...VsPosBill
    }
  }
`);

export const VsPosDiscountDocument = gql(`
  mutation VsPosDiscount($input: ApplyVenuePosDiscountInput!) {
    applyVenuePosDiscount(input: $input) {
      ...VsPosBill
    }
  }
`);

export const VsPosVoidDocument = gql(`
  mutation VsPosVoid($input: VoidVenuePosOrderInput!) {
    voidVenuePosOrder(input: $input) {
      ...VsPosBill
    }
  }
`);

export const VsPosSendKitchenDocument = gql(`
  mutation VsPosSendKitchen($input: VenuePosOrderStepInput!) {
    sendVenuePosKot(input: $input) {
      order {
        ...VsPosBill
      }
      new_kot_ids
    }
  }
`);

export const VsPosStartUpiDocument = gql(`
  mutation VsPosStartUpi($input: StartVenuePosUpiPaymentInput!) {
    startVenuePosUpiPayment(input: $input) {
      ...VsPosPaymentResult
    }
  }

  fragment VsPosPaymentResult on VenuePosPaymentResult {
    order {
      ...VsPosBill
    }
    payment {
      id
      method
      amount_paise
      status
      qr_image_url
      change_paise
      failed_reason
    }
  }
`);

export const VsPosCheckUpiDocument = gql(`
  mutation VsPosCheckUpi($input: CheckVenuePosUpiPaymentInput!) {
    checkVenuePosUpiPayment(input: $input) {
      ...VsPosPaymentResult
    }
  }
`);

export const VsPosCashDocument = gql(`
  mutation VsPosCash($input: RecordVenuePosCashPaymentInput!) {
    recordVenuePosCashPayment(input: $input) {
      ...VsPosPaymentResult
    }
  }
`);

export const VsPosCardDocument = gql(`
  mutation VsPosCard($input: RecordVenuePosCardPaymentInput!) {
    recordVenuePosCardPayment(input: $input) {
      ...VsPosPaymentResult
    }
  }
`);

export const VsPosRequestRefundDocument = gql(`
  mutation VsPosRequestRefund($input: RequestVenuePosRefundInput!) {
    requestVenuePosRefund(input: $input) {
      ...VsPosBill
    }
  }
`);

export const VsPosApproveRefundDocument = gql(`
  mutation VsPosApproveRefund($input: DecideVenuePosRefundInput!) {
    approveVenuePosRefund(input: $input) {
      ...VsPosBill
    }
  }
`);

export const VsPosRejectRefundDocument = gql(`
  mutation VsPosRejectRefund($input: RejectVenuePosRefundInput!) {
    rejectVenuePosRefund(input: $input) {
      ...VsPosBill
    }
  }
`);

export const VsPosSaveStaffDocument = gql(`
  mutation VsPosSaveStaff($venue_id: ID!, $input: SaveVenueStaffMemberInput!) {
    saveVenueStaffMember(venue_id: $venue_id, input: $input) {
      ...VsPosStaffMember
    }
  }
`);

export const VsPosRemoveStaffDocument = gql(`
  mutation VsPosRemoveStaff($venue_id: ID!, $staff_id: ID!) {
    removeVenueStaffMember(venue_id: $venue_id, staff_id: $staff_id) {
      ...VsPosStaffMember
    }
  }
`);

export const VsPosSetPinDocument = gql(`
  mutation VsPosSetPin($venue_id: ID!, $input: SetVenueStaffPinInput!) {
    setVenueStaffPin(venue_id: $venue_id, input: $input) {
      ...VsPosStaffMember
    }
  }
`);

export const VsPosSaveRegisterDocument = gql(`
  mutation VsPosSaveRegister($venue_id: ID!, $input: SaveVenueRegisterInput!) {
    saveVenueRegister(venue_id: $venue_id, input: $input) {
      ...VsPosRegister
    }
  }
`);
