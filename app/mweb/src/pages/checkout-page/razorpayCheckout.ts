import { light } from '@duncit/auth-tokens';
import { openRazorpayCheckout as openSheet, type RazorpaySheetData } from '@duncit/ui';

export { loadRazorpay, type RazorpayOrderData, type RazorpaySheetData, type RazorpaySignature } from '@duncit/ui';

/** The shared Razorpay sheet (@duncit/ui), its pay button in the app's action green. */
export const openRazorpayCheckout = (order: RazorpaySheetData, handlers: Parameters<typeof openSheet>[1]): Promise<void> =>
  openSheet(order, handlers, light.primary);
