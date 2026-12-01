/** One WhatsApp message: text, or a file with an optional caption. The shared rule the Duncit CRM app checks with too. */
export {
  makeWaMessageSchema as waMessageSchema,
  waMessageDefaults,
  WA_FORM_LIMITS,
  WA_SEND_KINDS,
  type WaMessageValues as WaMessageFormValues,
} from '@duncit/forms/schemas';
