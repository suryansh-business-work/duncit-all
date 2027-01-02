/**
 * uploads_download_file: a console download as a private link. The operation
 * runs as the person through the console's own GraphQL (checked here against
 * the real schema); the arguments are checked first; nothing outside the 16
 * queries can run; the file goes to the store, never into the answer.
 */
jest.mock('../../tools/uploads/download-file.store', () => ({ storeDownload: jest.fn() }));

import { OperationTypeNode, validate, type OperationDefinitionNode } from 'graphql';
import { resolvers, typeDefsByModule } from '@modules/index';
import { getCatalog, registerCatalogSource } from '../../catalog/catalog';
import { deniedReason } from '../../catalog/denylist';
import { REASON_CLASS } from '../../catalog/coverage-classes';
import { isListedOn } from '../../catalog/visibility';
import { ToolInputError } from '../../execute/validate';
import { GATEWAY_ENDPOINT } from '../../mcp.constants';
import { CURATED_TOOLS } from '../../tools/curated';
import { DOWNLOAD_OPERATIONS } from '../../tools/uploads/download-file.operations';
import { storeDownload } from '../../tools/uploads/download-file.store';
import { downloadFileTool } from '../../tools/uploads/download-file.tool';
import { toolContext, type FakeContext } from './fixtures';

registerCatalogSource({ typeDefsByModule, resolvers });
const catalog = getCatalog();

const STORED = { url: 'https://api.test/upload/private/x?token=t&download=1', expires_at: '2026-12-11T10:10:00.000Z', file_name: 'f', mime: 'application/pdf', bytes: 3 };

let context: FakeContext;
beforeEach(() => {
  context = toolContext({ endpoint: 'gateway' });
  jest.mocked(storeDownload).mockReset().mockResolvedValue(STORED);
});

const respond = (field: string, value: unknown) => context.execute.mockResolvedValue({ data: { [field]: value } });
const run = (args: Record<string, unknown>) => downloadFileTool.run(context, args) as Promise<Record<string, unknown>>;
const sent = () => context.execute.mock.calls[0];

describe('the tool', () => {
  it('is read-only, unconfirmed, inside Duncit, on the gateway, under My account and the consoles whose files it gets', () => {
    expect(downloadFileTool).toMatchObject({ name: 'uploads_download_file', risk: 'READ', confirm: false, outward: false, category: 'account', listedOn: [GATEWAY_ENDPOINT] });
    expect(downloadFileTool.alsoIn).toEqual(['legal', 'pods', 'hr', 'employee', 'finance', 'venues', 'loyalty', 'simulator', 'crm']);
    expect(isListedOn(downloadFileTool, 'crm')).toBe(false);
    expect(CURATED_TOOLS).toContain(downloadFileTool);
  });

  it('names every operation and its arguments in its description', () => {
    for (const [name, operation] of Object.entries(DOWNLOAD_OPERATIONS)) {
      expect(downloadFileTool.description).toContain(`${name} (${operation.what}; arguments: ${Object.keys(operation.args.shape).join(', ')})`);
    }
  });
});

describe('the 18 queries', () => {
  const names = Object.keys(DOWNLOAD_OPERATIONS);

  it('are every query that answers a whole file, each kept out as a tool of its own and served by this one', () => {
    expect(names).toHaveLength(18);
    for (const name of names) {
      const reason = deniedReason(name);
      expect(reason).toBe('served by uploads_download_file as a private link that saves the file for 10 minutes');
      expect(REASON_CLASS.get(reason ?? '')).toBe('SERVED_BY_OTHER_TOOL');
      expect(catalog.byName.has(name)).toBe(false);
    }
  });

  it.each(names)('%s asks the API only what its schema has, and only reads', (name) => {
    const { document } = DOWNLOAD_OPERATIONS[name];
    expect(validate(catalog.schema, document)).toEqual([]);
    expect(catalog.schema.getQueryType()?.getFields()[name]).toBeDefined();
    const [definition] = document.definitions as OperationDefinitionNode[];
    expect(document.definitions).toHaveLength(1);
    expect(definition.operation).toBe(OperationTypeNode.QUERY);
  });
});

describe('running one', () => {
  it('runs a PDF download as the person and stores it under a name with its id', async () => {
    respond('paymentInvoicePdfBase64', 'JVBERg==');
    const result = await run({ operation: 'paymentInvoicePdfBase64', arguments: { payment_doc_id: ' pay1 ' } });
    expect(sent()[0]).toBe(DOWNLOAD_OPERATIONS.paymentInvoicePdfBase64.document);
    expect(sent()[1]).toEqual({ payment_doc_id: 'pay1' });
    expect(storeDownload).toHaveBeenCalledWith({ fileName: 'invoice-pay1.pdf', mime: 'application/pdf', base64: 'JVBERg==' });
    expect(result).toEqual({ operation: 'paymentInvoicePdfBase64', found: true, summary: 'f is ready: the link saves it until 2026-12-11T10:10:00.000Z.', ...STORED });
  });

  it('reads a policy by its slug', async () => {
    respond('policyPdfBase64', 'JVBERg==');
    await run({ operation: 'policyPdfBase64', arguments: { slug: 'privacy-policy' } });
    expect(sent()[1]).toEqual({ slug: 'privacy-policy' });
    expect(storeDownload).toHaveBeenCalledWith(expect.objectContaining({ fileName: 'policy-privacy-policy.pdf' }));
  });

  it('sends the poster copy the way the console does', async () => {
    respond('myPublicPagePosterPdfBase64', 'JVBERg==');
    await run({ operation: 'myPublicPagePosterPdfBase64', arguments: { kind: 'VENUE', ref_id: 'v1', headline: 'Meet us', footer: 'Scan me' } });
    expect(sent()[1]).toEqual({ kind: 'VENUE', ref_id: 'v1', copy: { headline: 'Meet us', footer: 'Scan me' } });
    expect(storeDownload).toHaveBeenCalledWith(expect.objectContaining({ fileName: 'poster-venue.pdf' }));
    await run({ operation: 'myPublicPagePosterPdfBase64', arguments: { kind: 'HOST', headline: 'Meet us', footer: 'Scan me' } });
    expect(context.execute.mock.calls[1][1]).toMatchObject({ kind: 'HOST', ref_id: null });
  });

  it('prints a venue table label and the table stickers', async () => {
    respond('myVenueTableLabelPdfBase64', 'JVBERg==');
    await run({ operation: 'myVenueTableLabelPdfBase64', arguments: { venue_id: 'v1', headline: 'Order here' } });
    expect(storeDownload).toHaveBeenLastCalledWith(expect.objectContaining({ fileName: 'table-label-v1.pdf' }));
    respond('myVenueTableStickersPdfBase64', 'JVBERg==');
    await run({ operation: 'myVenueTableStickersPdfBase64', arguments: { venue_id: 'v1', headline: 'Order here', table_heading: 'Table' } });
    expect(context.execute.mock.calls[1][1]).toEqual({ venue_id: 'v1', headline: 'Order here', table_heading: 'Table' });
    expect(storeDownload).toHaveBeenLastCalledWith(expect.objectContaining({ fileName: 'table-stickers-v1.pdf' }));
  });

  it('turns a Payment Logs search into the table query, and leaves both out when not asked', async () => {
    respond('paymentLogsPdfBase64', 'JVBERg==');
    await run({ operation: 'paymentLogsPdfBase64', arguments: { search: 'refund', shop: 'ECOMM' } });
    expect(sent()[1]).toEqual({ query: { search: 'refund' }, shop: 'ECOMM' });
    await run({ operation: 'paymentLogsPdfBase64' });
    expect(context.execute.mock.calls[1][1]).toEqual({ query: null, shop: null });
    expect(storeDownload).toHaveBeenLastCalledWith(expect.objectContaining({ fileName: 'payment-logs.pdf' }));
  });

  it('keeps the simulator logs as CSV text, for one category or all of them', async () => {
    respond('simulatorLogsCsv', 'at,event\n');
    await run({ operation: 'simulatorLogsCsv', arguments: { category: 'NETWORK' } });
    expect(sent()[1]).toEqual({ category: 'NETWORK' });
    expect(storeDownload).toHaveBeenLastCalledWith({ fileName: 'simulator-logs-network.csv', mime: 'text/csv', text: 'at,event\n' });
    await run({ operation: 'simulatorLogsCsv', arguments: {} });
    expect(context.execute.mock.calls[1][1]).toEqual({ category: null });
    expect(storeDownload).toHaveBeenLastCalledWith(expect.objectContaining({ fileName: 'simulator-logs.csv' }));
  });

  it('builds a wallet statement from its own file name and type', async () => {
    respond('myWalletStatementFile', { filename: 'statement-2026-04.csv', mime: 'text/csv', content_base64: 'YSxi' });
    await run({ operation: 'myWalletStatementFile', arguments: { from: '2026-04-01', to: '2026-04-30', format: 'CSV' } });
    expect(sent()[1]).toEqual({ input: { from: '2026-04-01', to: '2026-04-30' }, format: 'CSV' });
    expect(storeDownload).toHaveBeenCalledWith({ fileName: 'statement-2026-04.csv', mime: 'text/csv', base64: 'YSxi' });
  });

  it('saves a commission invoice under the name the server gave it', async () => {
    respond('commissionInvoiceFile', { filename: 'commission-invoice-DUN-2627-000007.pdf', mime: 'application/pdf', content_base64: 'JVBERg==' });
    await run({ operation: 'commissionInvoiceFile', arguments: { release_doc_id: 'r1' } });
    expect(sent()[1]).toEqual({ release_doc_id: 'r1' });
    expect(storeDownload).toHaveBeenCalledWith({ fileName: 'commission-invoice-DUN-2627-000007.pdf', mime: 'application/pdf', base64: 'JVBERg==' });
  });

  it('saves a payout statement under the name the server gave it', async () => {
    respond('myPayoutStatementFile', { filename: 'payout-rel_1.pdf', mime: 'application/pdf', content_base64: 'JVBERg==' });
    await run({ operation: 'myPayoutStatementFile', arguments: { transaction_id: 't1' } });
    expect(sent()[1]).toEqual({ transaction_id: 't1' });
    expect(storeDownload).toHaveBeenCalledWith({ fileName: 'payout-rel_1.pdf', mime: 'application/pdf', base64: 'JVBERg==' });
  });

  it('hands over a received WhatsApp file with its type, and says so when the message has none', async () => {
    respond('waMessageMedia', { mime_type: 'image/jpeg', base64: '/9j/' });
    await run({ operation: 'waMessageMedia', arguments: { id: 'm1' } });
    expect(storeDownload).toHaveBeenCalledWith({ fileName: 'whatsapp-media-m1', mime: 'image/jpeg', base64: '/9j/' });
    respond('waMessageMedia', null);
    expect(await run({ operation: 'waMessageMedia', arguments: { id: 'm2' } })).toEqual({
      operation: 'waMessageMedia',
      found: false,
      summary: 'There is no file to download here.',
    });
    expect(storeDownload).toHaveBeenCalledTimes(1);
  });

  it('passes the resolver’s refusal on and keeps nothing', async () => {
    context.execute.mockResolvedValue({ data: null, errors: [{ message: 'Access Denied', extensions: { code: 'FORBIDDEN' } }] });
    await expect(run({ operation: 'hrPayslipPdfBase64', arguments: { line_id: 'l1' } })).rejects.toThrow('Access Denied');
    expect(storeDownload).not.toHaveBeenCalled();
  });
});

describe('refusing before anything runs', () => {
  it.each([
    ['an operation that is not one of the 17', { operation: 'usersTable' }, /operation/],
    ['the gift card label, a mutation', { operation: 'giftCardOrderLabelFile', arguments: { id: 'g1' } }, /operation/],
    ['a missing id', { operation: 'contractPdfBase64', arguments: {} }, /contractPdfBase64: .*id/],
    ['an argument the operation does not take', { operation: 'contractPdfBase64', arguments: { id: 'c1', other: 'x' } }, /contractPdfBase64/],
    ['a device access key on a food-order invoice', { operation: 'venueFoodOrderInvoicePdfBase64', arguments: { order_id: 'o1', access_key: 'k' } }, /access_key/],
    ['poster text over 120 characters', { operation: 'myPublicPagePosterPdfBase64', arguments: { kind: 'HOST', headline: 'x'.repeat(121), footer: 'f' } }, /headline/],
    ['empty poster text', { operation: 'myPublicPagePosterPdfBase64', arguments: { kind: 'HOST', headline: '  ', footer: 'f' } }, /headline/],
    ['a table heading over 30 characters', { operation: 'myVenueTableStickersPdfBase64', arguments: { venue_id: 'v1', headline: 'h', table_heading: 'x'.repeat(31) } }, /table_heading/],
    ['a statement date that is not a day', { operation: 'myWalletStatementFile', arguments: { from: '01/04/2026', to: '2026-04-30', format: 'PDF' } }, /from/],
    ['a format the statement does not have', { operation: 'myWalletStatementFile', arguments: { from: '2026-04-01', to: '2026-04-30', format: 'XLSX' } }, /format/],
    ['a simulator log category that does not exist', { operation: 'simulatorLogsCsv', arguments: { category: 'PASSWORDS' } }, /category/],
  ])('refuses %s', async (_label, args, message) => {
    const refusal = run(args);
    await expect(refusal).rejects.toBeInstanceOf(ToolInputError);
    await expect(refusal).rejects.toThrow(message);
    expect(context.execute).not.toHaveBeenCalled();
    expect(storeDownload).not.toHaveBeenCalled();
  });
});
