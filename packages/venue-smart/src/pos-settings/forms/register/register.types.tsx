import { z } from 'zod';
import type { VenueRegisterSettingsInput } from '@duncit/gql-types';
import type { PosRegister } from '../../../pos/pos.types';
import type { VenueSmartT } from '../../../pos/shared/copy';

/** POS_LIMITS.registerName / registerLocation / printerName / cardLabel. */
export const REGISTER_NAME_MAX = 40;
export const REGISTER_LOCATION_MAX = 60;
export const PRINTER_NAME_MAX = 60;
export const CARD_LABEL_MAX = 40;

/** No printer, or the two kinds the register device pairs (POS_PRINTER_TYPES). */
export const PRINTER_CHOICES = ['NONE', 'BLUETOOTH', 'NETWORK'] as const;
/** The paper widths the server takes (POS_PRINTER_WIDTHS), as the select holds them. */
export const PRINTER_WIDTHS = ['58', '80'] as const;

const shortText = (t: VenueSmartT, max: number, key: string) =>
  z
    .string()
    .trim()
    .max(max, t(key, { vars: { max } }));

/** A till: its name, where it is, how it approves, and the printer and card machine it should use. */
export const makeRegisterSchema = (t: VenueSmartT) =>
  z.object({
    name: shortText(t, REGISTER_NAME_MAX, 'venueSmartWebPos.settings.registers.nameTooLong').min(1, t('venueSmartWebPos.settings.registers.nameRequired')),
    location: shortText(t, REGISTER_LOCATION_MAX, 'venueSmartWebPos.settings.registers.locationTooLong'),
    manager_approval: z.boolean(),
    print_receipt_after_payment: z.boolean(),
    barcode_scanner: z.boolean(),
    printer_type: z.enum(PRINTER_CHOICES),
    printer_width: z.enum(PRINTER_WIDTHS),
    printer_name: shortText(t, PRINTER_NAME_MAX, 'venueSmartWebPos.settings.registers.printerNameTooLong'),
    card_label: shortText(t, CARD_LABEL_MAX, 'venueSmartWebPos.settings.registers.cardLabelTooLong'),
    card_paired: z.boolean(),
    active: z.boolean(),
  });

export type RegisterValues = z.infer<ReturnType<typeof makeRegisterSchema>>;

/** A new register asks for a manager's PIN by default, as the server does, and has no printer or card machine yet. */
export const registerDefaults = (register: PosRegister | null): RegisterValues => {
  const printer = register?.settings.receipt_printer ?? null;
  const card = register?.settings.card_terminal ?? null;
  return {
    name: register?.name ?? '',
    location: register?.location ?? '',
    manager_approval: register?.settings.manager_approval ?? true,
    print_receipt_after_payment: register?.settings.print_receipt_after_payment ?? false,
    barcode_scanner: register?.settings.barcode_scanner ?? false,
    printer_type: printer?.type ?? 'NONE',
    printer_width: printer?.width === 58 ? '58' : '80',
    printer_name: printer?.name ?? '',
    card_label: card?.label ?? '',
    card_paired: card?.paired ?? false,
    active: register?.active ?? true,
  };
};

/** The settings the server stores: no printer clears it, and an unnamed, unconnected card machine is none. */
export const toRegisterSettings = (values: RegisterValues): VenueRegisterSettingsInput => {
  const label = values.card_label.trim();
  return {
    manager_approval: values.manager_approval,
    print_receipt_after_payment: values.print_receipt_after_payment,
    barcode_scanner: values.barcode_scanner,
    receipt_printer: values.printer_type === 'NONE' ? null : { type: values.printer_type, width: Number(values.printer_width), name: values.printer_name.trim() },
    card_terminal: label || values.card_paired ? { label, paired: values.card_paired } : null,
  };
};
