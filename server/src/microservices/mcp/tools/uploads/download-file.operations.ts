import { parse, type DocumentNode } from 'graphql';
import { z } from 'zod';
import type { PaymentShop } from '@modules/finance/payment/payment.source';
import { LOG_CATEGORIES } from '@modules/platform/simulator/simulator.constants';
import { POSTER_COPY_MAX, TABLE_HEADING_MAX } from '@modules/venues/publicPage/publicPage.limits';
import type { PublicPageKind } from '@modules/venues/publicPage/publicPage.service';

/**
 * The console downloads uploads_download_file can hand over as a link: every
 * GraphQL query that answers with a whole file (base64 or CSV text). Each
 * runs as the signed-in person through the same GraphQL the consoles send, so
 * the resolver's own checks decide whose file it is. Nothing here widens them:
 * the food-order invoice takes no device access key, only the account's own.
 * The gift card label is not here: it is a mutation (making it can book the
 * label at ShipRocket), and this tool only reads.
 */

/** One file as an operation answered it: base64 bytes, or text (a CSV). */
export interface DownloadedFile {
  fileName: string;
  mime: string;
  base64?: string;
  text?: string;
}

export interface DownloadOperation {
  /** What the file is, as the tool's description lists it. */
  what: string;
  args: z.ZodObject;
  document: DocumentNode;
  /** The GraphQL variables for checked arguments; the arguments themselves when left out. */
  variables?: (args: Record<string, string>) => Record<string, unknown>;
  /** The file in the operation's answer; null when there is none (a message without media). */
  file: (value: unknown, args: Record<string, string>) => DownloadedFile | null;
}

const id = (what: string) => z.string().trim().min(1).max(100).describe(what);
const text = (what: string, max: number) => z.string().trim().min(1).max(max).describe(what);
const pdf = (fileName: string, value: unknown): DownloadedFile => ({ fileName, mime: 'application/pdf', base64: String(value) });

/** An operation with one id argument that answers a PDF as base64. */
function pdfById(field: string, arg: string, argWhat: string, what: string, name: string): DownloadOperation {
  return {
    what,
    args: z.object({ [arg]: id(argWhat) }).strict(),
    document: parse(`query DownloadFile($${arg}: ${arg === 'slug' ? 'String' : 'ID'}!) { ${field}(${arg}: $${arg}) }`),
    file: (value, args) => pdf(`${name}-${args[arg]}.pdf`, value),
  };
}

const PUBLIC_PAGE_KINDS = ['VENUE', 'HOST'] as const satisfies readonly PublicPageKind[];
const PAYMENT_SHOPS = ['POD_SHOP', 'ECOMM'] as const satisfies readonly PaymentShop[];
const STATEMENT_FORMATS = ['PDF', 'CSV'] as const;

export const DOWNLOAD_OPERATIONS: Readonly<Record<string, DownloadOperation>> = {
  contractPdfBase64: pdfById('contractPdfBase64', 'id', 'The contract id.', 'a contract (Legal)', 'contract'),
  eventTicketPdfBase64: pdfById('eventTicketPdfBase64', 'ticket_doc_id', 'The ticket id.', 'an event ticket', 'ticket'),
  hrPayslipPdfBase64: pdfById('hrPayslipPdfBase64', 'line_id', 'The payroll line id.', "an employee's payslip (HR)", 'payslip'),
  legalDocumentPdfBase64: pdfById('legalDocumentPdfBase64', 'id', 'The legal document id.', 'a legal document (Legal)', 'legal-document'),
  myPayslipPdfBase64: pdfById('myPayslipPdfBase64', 'id', 'Your payslip id.', 'your own payslip', 'payslip'),
  paymentInvoicePdfBase64: pdfById('paymentInvoicePdfBase64', 'payment_doc_id', 'The payment id.', "a payment's invoice", 'invoice'),
  podCalculatorPdfBase64: pdfById('podCalculatorPdfBase64', 'calculator_doc_id', 'The saved pod calculation id.', 'a saved pod calculation', 'pod-calculation'),
  policyPdfBase64: pdfById('policyPdfBase64', 'slug', 'The policy slug, e.g. "privacy-policy".', 'a published policy', 'policy'),
  venueFoodOrderInvoicePdfBase64: pdfById('venueFoodOrderInvoicePdfBase64', 'order_id', 'The food order id.', "a venue food order's invoice", 'food-order-invoice'),
  myPublicPagePosterPdfBase64: {
    what: 'your public page poster (A4)',
    args: z
      .object({
        kind: z.enum(PUBLIC_PAGE_KINDS).describe('VENUE or HOST.'),
        ref_id: id('VENUE only: the venue id.').optional(),
        headline: text('The headline printed on the poster, as the person wrote it.', POSTER_COPY_MAX),
        footer: text('The footer printed on the poster, as the person wrote it.', POSTER_COPY_MAX),
      })
      .strict(),
    document: parse(
      'query DownloadFile($kind: PublicPageKind!, $ref_id: ID, $copy: PublicPagePosterCopy!) { myPublicPagePosterPdfBase64(kind: $kind, ref_id: $ref_id, copy: $copy) }'
    ),
    variables: (args) => ({ kind: args.kind, ref_id: args.ref_id ?? null, copy: { headline: args.headline, footer: args.footer } }),
    file: (value, args) => pdf(`poster-${args.kind.toLowerCase()}.pdf`, value),
  },
  myVenueTableLabelPdfBase64: {
    what: "a venue's table label",
    args: z.object({ venue_id: id('The venue id.'), headline: text('The text printed under the scan panel.', POSTER_COPY_MAX) }).strict(),
    document: parse('query DownloadFile($venue_id: ID!, $headline: String!) { myVenueTableLabelPdfBase64(venue_id: $venue_id, headline: $headline) }'),
    file: (value, args) => pdf(`table-label-${args.venue_id}.pdf`, value),
  },
  myVenueTableStickersPdfBase64: {
    what: "every table's QR sticker of a venue that serves food",
    args: z
      .object({
        venue_id: id('The venue id.'),
        headline: text('The text printed on each sticker.', POSTER_COPY_MAX),
        table_heading: text('The word before each table number, e.g. "Table".', TABLE_HEADING_MAX),
      })
      .strict(),
    document: parse(
      'query DownloadFile($venue_id: ID!, $headline: String!, $table_heading: String!) { myVenueTableStickersPdfBase64(venue_id: $venue_id, headline: $headline, table_heading: $table_heading) }'
    ),
    file: (value, args) => pdf(`table-stickers-${args.venue_id}.pdf`, value),
  },
  paymentLogsPdfBase64: {
    what: 'the Payment Logs table (Finance), optionally searched or one shop',
    args: z
      .object({
        search: z.string().trim().min(1).max(200).optional().describe('Text to search the payments for.'),
        shop: z.enum(PAYMENT_SHOPS).optional().describe('POD_SHOP or ECOMM: only that shop’s product payments.'),
      })
      .strict(),
    document: parse('query DownloadFile($query: TableQueryInput, $shop: PaymentShop) { paymentLogsPdfBase64(query: $query, shop: $shop) }'),
    variables: (args) => ({ query: args.search ? { search: args.search } : null, shop: args.shop ?? null }),
    file: (value) => pdf('payment-logs.pdf', value),
  },
  simulatorLogsCsv: {
    what: 'the App Web Simulator logs (CSV), optionally one category',
    args: z.object({ category: z.enum(LOG_CATEGORIES).optional().describe(`One of ${LOG_CATEGORIES.join(', ')}.`) }).strict(),
    document: parse('query DownloadFile($category: SimulatorLogCategory) { simulatorLogsCsv(category: $category) }'),
    variables: (args) => ({ category: args.category ?? null }),
    file: (value, args) => ({ fileName: `simulator-logs${args.category ? `-${args.category.toLowerCase()}` : ''}.csv`, mime: 'text/csv', text: String(value) }),
  },
  waMessageMedia: {
    what: 'the picture, video, audio or document of a received WhatsApp message (CRM)',
    args: z.object({ id: id('The WhatsApp message id.') }).strict(),
    document: parse('query DownloadFile($id: ID!) { waMessageMedia(id: $id) { mime_type base64 } }'),
    file: (value, args) => {
      const media = value as { mime_type: string; base64: string } | null;
      return media ? { fileName: `whatsapp-media-${args.id}`, mime: media.mime_type, base64: media.base64 } : null;
    },
  },
  myWalletStatementFile: {
    what: 'your wallet statement for a period of at most 366 days, as PDF or CSV',
    args: z
      .object({
        from: z.iso.date().describe('First day, YYYY-MM-DD.'),
        to: z.iso.date().describe('Last day, YYYY-MM-DD.'),
        format: z.enum(STATEMENT_FORMATS).describe('PDF or CSV.'),
      })
      .strict(),
    document: parse(
      'query DownloadFile($input: WalletStatementInput!, $format: WalletStatementFormat!) { myWalletStatementFile(input: $input, format: $format) { filename mime content_base64 } }'
    ),
    variables: (args) => ({ input: { from: args.from, to: args.to }, format: args.format }),
    file: (value) => {
      const statement = value as { filename: string; mime: string; content_base64: string };
      return { fileName: statement.filename, mime: statement.mime, base64: statement.content_base64 };
    },
  },
  myPayoutStatementFile: {
    what: 'the payout statement PDF behind one of your own wallet earnings (has_payout_statement)',
    args: z.object({ transaction_id: id('The wallet transaction id.') }).strict(),
    document: parse(
      'query DownloadFile($transaction_id: ID!) { myPayoutStatementFile(transaction_id: $transaction_id) { filename mime content_base64 } }'
    ),
    file: (value) => {
      const statement = value as { filename: string; mime: string; content_base64: string };
      return { fileName: statement.filename, mime: statement.mime, base64: statement.content_base64 };
    },
  },
  commissionInvoiceFile: {
    what: "Duncit's commission tax invoice on a seller payout (Finance, or the seller it is billed to)",
    args: z
      .object({
        release_doc_id: id('The payout release id: from the finance payment release tables, or commission_invoice_release_id on your wallet transactions.'),
      })
      .strict(),
    document: parse('query DownloadFile($release_doc_id: ID!) { commissionInvoiceFile(release_doc_id: $release_doc_id) { filename mime content_base64 } }'),
    file: (value) => {
      const invoice = value as { filename: string; mime: string; content_base64: string };
      return { fileName: invoice.filename, mime: invoice.mime, base64: invoice.content_base64 };
    },
  },
};

export const DOWNLOAD_OPERATION_NAMES = Object.keys(DOWNLOAD_OPERATIONS) as [string, ...string[]];
