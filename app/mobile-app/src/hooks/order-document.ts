import { shareBase64File } from '@/components/public-page/publicPageRequests';
import { PodInvoicePdfDocument } from '@/graphql/pod-history';
import { graphqlRequest } from '@/services/graphql.client';
import { toErrorMessage } from '@/utils/errors';

/** What the last action did — said in place, since the app has no toast. */
export interface OrderNotice {
  tone: 'success' | 'error';
  text: string;
}

export interface OrderDocumentFile {
  base64: string;
  fileName: string;
  mime: string;
}

/** Duncit's invoice for a payment, named after the order it is opened from. */
export async function fetchPaymentInvoice(
  paymentId: string,
  orderNo: string,
): Promise<OrderDocumentFile> {
  const data = await graphqlRequest(PodInvoicePdfDocument, { id: paymentId }, { auth: true });
  return {
    base64: data.paymentInvoicePdfBase64,
    fileName: `invoice-${orderNo}.pdf`,
    mime: 'application/pdf',
  };
}

/**
 * Fetches one PDF and hands it to the OS share sheet, which is how this app
 * saves a file. Answers what went wrong, or null when it was handed over.
 */
export async function shareOrderDocument(
  fetchFile: () => Promise<OrderDocumentFile>,
  t: (key: string) => string,
): Promise<OrderNotice | null> {
  try {
    const file = await fetchFile();
    if (!file.base64) throw new Error(t('mweb.orderDetail.downloadFailed'));
    const shared = await shareBase64File(file.base64, file.fileName, file.mime);
    return shared ? null : { tone: 'error', text: t('mweb.orderDetail.noShareSheet') };
  } catch (e) {
    return { tone: 'error', text: toErrorMessage(e, t('mweb.orderDetail.downloadFailed')) };
  }
}
