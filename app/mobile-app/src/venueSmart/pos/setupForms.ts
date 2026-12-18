import { z } from 'zod';

import {
  VenuePrinterType,
  VenueStaffRole,
  type SaveVenueRegisterInput,
  type VsPosRegisterFragment,
} from '@/generated/graphql/graphql';

import { pinSchema } from './pinRules';

type Translate = (key: string, options?: { vars: Record<string, string | number> }) => string;

/** The server's limits (POS_LIMITS): the form says no before the server has to. */
export const SETUP_LIMITS = {
  staffName: 60,
  registerName: 40,
  registerLocation: 60,
  printerName: 60,
  cardLabel: 40,
} as const;

const text = (t: Translate, max: number, requiredKey?: string) => {
  const base = z
    .string()
    .trim()
    .max(max, { error: t('venueSmartPos.common.tooLong', { vars: { max } }) });
  return requiredKey ? base.min(1, { error: t(requiredKey) }) : base;
};

export const STAFF_ROLES = [
  VenueStaffRole.Cashier,
  VenueStaffRole.Manager,
  VenueStaffRole.Chef,
  VenueStaffRole.Waiter,
] as const;

export interface StaffValues {
  name: string;
  role: VenueStaffRole;
}

export const staffSchema = (t: Translate) =>
  z.object({
    name: text(t, SETUP_LIMITS.staffName, 'venueSmartPos.staff.nameRequired'),
    role: z.enum(STAFF_ROLES),
  });

export interface PinValues {
  pin: string;
  again: string;
}

/** A 4 to 6 digit PIN typed twice. */
export const pinFormSchema = (t: Translate) =>
  z
    .object({ pin: pinSchema(t), again: z.string() })
    .refine((values) => values.pin === values.again, {
      path: ['again'],
      error: t('venueSmartPos.pin.mismatch'),
    });

export const PRINTER_TYPES = [VenuePrinterType.Bluetooth, VenuePrinterType.Network] as const;
/** Receipt paper widths in mm (the server takes 58 or 80). */
export const PRINTER_WIDTHS = ['58', '80'] as const;
export type PrinterWidth = (typeof PRINTER_WIDTHS)[number];

export interface RegisterValues {
  name: string;
  location: string;
  active: boolean;
  managerApproval: boolean;
  /** Dishes are added by scanning their barcode. */
  barcodeScanner: boolean;
  /** A receipt printer by this till, and how it is set up. */
  printer: boolean;
  printerType: VenuePrinterType;
  printerWidth: PrinterWidth;
  printerName: string;
  printAfterPay: boolean;
  /** A card machine by this till. */
  terminal: boolean;
  terminalLabel: string;
  terminalPaired: boolean;
}

export const registerSchema = (t: Translate) =>
  z.object({
    name: text(t, SETUP_LIMITS.registerName, 'venueSmartPos.register.nameRequired'),
    location: text(t, SETUP_LIMITS.registerLocation),
    active: z.boolean(),
    managerApproval: z.boolean(),
    barcodeScanner: z.boolean(),
    printer: z.boolean(),
    printerType: z.enum(PRINTER_TYPES),
    printerWidth: z.enum(PRINTER_WIDTHS),
    printerName: text(t, SETUP_LIMITS.printerName),
    printAfterPay: z.boolean(),
    terminal: z.boolean(),
    terminalLabel: text(t, SETUP_LIMITS.cardLabel),
    terminalPaired: z.boolean(),
  });

const NO_DEVICES = {
  printer: false,
  printerType: VenuePrinterType.Bluetooth,
  printerWidth: '58',
  printerName: '',
  printAfterPay: false,
  terminal: false,
  terminalLabel: '',
  terminalPaired: false,
} as const satisfies Partial<RegisterValues>;

/** The till's printer and card machine as the form starts with them. */
function deviceDefaults(settings: VsPosRegisterFragment['settings']) {
  const printer = settings.receipt_printer;
  const terminal = settings.card_terminal;
  return {
    ...NO_DEVICES,
    ...(printer
      ? {
          printer: true,
          printerType: printer.type,
          printerWidth: printer.width === 80 ? ('80' as const) : ('58' as const),
          printerName: printer.name,
          printAfterPay: settings.print_receipt_after_payment,
        }
      : {}),
    ...(terminal
      ? { terminal: true, terminalLabel: terminal.label, terminalPaired: terminal.paired }
      : {}),
  };
}

export const registerDefaults = (register: VsPosRegisterFragment | null): RegisterValues =>
  register
    ? {
        name: register.name,
        location: register.location,
        active: register.active,
        managerApproval: register.settings.manager_approval,
        barcodeScanner: register.settings.barcode_scanner,
        ...deviceDefaults(register.settings),
      }
    : {
        name: '',
        location: '',
        active: true,
        managerApproval: true,
        barcodeScanner: false,
        ...NO_DEVICES,
      };

/** What saveVenueRegister takes: the id only when changing one; a printer or card machine switched off is cleared. */
export const toRegisterInput = (
  registerId: string | null,
  values: RegisterValues,
): SaveVenueRegisterInput => ({
  ...(registerId ? { register_id: registerId } : {}),
  name: values.name.trim(),
  location: values.location.trim(),
  active: values.active,
  settings: {
    manager_approval: values.managerApproval,
    barcode_scanner: values.barcodeScanner,
    print_receipt_after_payment: values.printer && values.printAfterPay,
    receipt_printer: values.printer
      ? {
          type: values.printerType,
          width: Number(values.printerWidth),
          name: values.printerName.trim(),
        }
      : null,
    card_terminal: values.terminal
      ? { label: values.terminalLabel.trim(), paired: values.terminalPaired }
      : null,
  },
});
