import { outboundFetch } from '@utils/outboundFetch';
import { createRazorpayUpiQr, fetchRazorpayQr, fetchRazorpayQrPayments } from '../../razorpay.qrCode';

jest.mock('@utils/outboundFetch', () => ({ outboundFetch: jest.fn() }));
const mockFetch = jest.mocked(outboundFetch);

const account = { keyId: 'rzp_test_venue', keySecret: 'venue-secret' };
const basicAuth = 'Basic ' + Buffer.from('rzp_test_venue:venue-secret').toString('base64');
const reply = (body: unknown, status = 200) => new Response(typeof body === 'string' ? body : JSON.stringify(body), { status });
const QR_API = 'https://api.razorpay.com/v1/payments/qr_codes';

const qrJson = { id: 'qr_1', status: 'active', image_url: 'https://rzp.io/qr.png', payment_amount: 56000, close_by: 1_800_000_000, close_reason: null };

describe('createRazorpayUpiQr', () => {
  const closeBy = new Date('2026-12-17T10:15:30.900Z');

  it('asks the venue’s own account for a single-use, fixed-amount UPI QR and reads it back', async () => {
    mockFetch.mockResolvedValueOnce(reply(qrJson));
    const qr = await createRazorpayUpiQr({ amountPaise: 56000, name: 'Brew Lab', description: 'Bill #001', closeBy, notes: { order_no: '#001' }, account });
    expect(qr).toEqual({ id: 'qr_1', status: 'active', image_url: 'https://rzp.io/qr.png', payment_amount: 56000, close_by: 1_800_000_000, close_reason: '' });
    const [service, url, init] = mockFetch.mock.calls[0];
    expect([service, url, init?.method]).toEqual(['Razorpay', QR_API, 'POST']);
    expect(init?.headers).toEqual({ Authorization: basicAuth, 'Content-Type': 'application/json' });
    expect(JSON.parse(String(init?.body))).toEqual({
      type: 'upi_qr',
      name: 'Brew Lab',
      usage: 'single_use',
      fixed_amount: true,
      payment_amount: 56000,
      description: 'Bill #001',
      close_by: Math.floor(closeBy.getTime() / 1000),
      notes: { order_no: '#001' },
    });
  });

  it('cuts the name to 40 and the description to 100 characters, and sends empty notes when none are given', async () => {
    mockFetch.mockResolvedValueOnce(reply({ id: 'qr_2' }));
    const qr = await createRazorpayUpiQr({ amountPaise: 100, name: 'N'.repeat(60), description: 'D'.repeat(150), closeBy, account });
    const body = JSON.parse(String(mockFetch.mock.calls[0][2]?.body));
    expect(body.name).toBe('N'.repeat(40));
    expect(body.description).toBe('D'.repeat(100));
    expect(body.notes).toEqual({});
    // Fields Razorpay left out read as empty, never as "undefined".
    expect(qr).toEqual({ id: 'qr_2', status: '', image_url: '', payment_amount: 0, close_by: 0, close_reason: '' });
  });

  it('says what Razorpay said when it refuses', async () => {
    mockFetch.mockResolvedValueOnce(reply({ error: { description: 'close_by should be at least 2 minutes after current time' } }, 400));
    await expect(createRazorpayUpiQr({ amountPaise: 100, name: 'Brew Lab', description: 'Bill', closeBy, account })).rejects.toMatchObject({
      message: 'Razorpay QR code failed: close_by should be at least 2 minutes after current time',
      extensions: { code: 'BAD_GATEWAY' },
    });
  });

  it('names the HTTP status when the refusal carries no description', async () => {
    mockFetch.mockResolvedValueOnce(reply({ error: {} }, 502));
    await expect(createRazorpayUpiQr({ amountPaise: 100, name: 'Brew Lab', description: 'Bill', closeBy, account })).rejects.toThrow('Razorpay QR code failed: HTTP 502');
  });

  it('treats an OK answer with no QR id as a failure', async () => {
    mockFetch.mockResolvedValueOnce(reply({ status: 'active' }));
    await expect(createRazorpayUpiQr({ amountPaise: 100, name: 'Brew Lab', description: 'Bill', closeBy, account })).rejects.toThrow('Razorpay QR code failed: HTTP 200');
  });

  it('survives an answer that is not JSON, or is JSON null', async () => {
    mockFetch.mockResolvedValueOnce(reply('<html>Bad gateway</html>', 503));
    await expect(createRazorpayUpiQr({ amountPaise: 100, name: 'Brew Lab', description: 'Bill', closeBy, account })).rejects.toThrow('Razorpay QR code failed: HTTP 503');
    mockFetch.mockResolvedValueOnce(reply('null'));
    await expect(createRazorpayUpiQr({ amountPaise: 100, name: 'Brew Lab', description: 'Bill', closeBy, account })).rejects.toThrow('Razorpay QR code failed: HTTP 200');
  });
});

describe('fetchRazorpayQr', () => {
  it('reads one QR code, its id made safe for the URL', async () => {
    mockFetch.mockResolvedValueOnce(reply({ ...qrJson, status: 'closed', close_reason: 'paid', payment_amount: '56000' }));
    const qr = await fetchRazorpayQr('qr/1 ?', account);
    expect(qr).toMatchObject({ id: 'qr_1', status: 'closed', close_reason: 'paid', payment_amount: 56000 });
    expect(mockFetch).toHaveBeenCalledWith('Razorpay', `${QR_API}/qr%2F1%20%3F`, { headers: { Authorization: basicAuth } });
  });

  it('fails when the lookup is refused or answers without an id', async () => {
    mockFetch.mockResolvedValueOnce(reply({ error: { description: 'The id provided does not exist' } }, 400));
    await expect(fetchRazorpayQr('qr_x', account)).rejects.toThrow('Razorpay QR code lookup failed: The id provided does not exist');
    mockFetch.mockResolvedValueOnce(reply({}));
    await expect(fetchRazorpayQr('qr_x', account)).rejects.toThrow('Razorpay QR code lookup failed: HTTP 200');
  });
});

describe('fetchRazorpayQrPayments', () => {
  it('lists the payments on a QR code, keeping only id, status and amount', async () => {
    mockFetch.mockResolvedValueOnce(
      reply({
        items: [
          { id: 'pay_1', status: 'captured', amount: 56000, vpa: 'guest@upi', contact: '+919999999999' },
          { id: 42, status: { nested: true } },
        ],
      })
    );
    expect(await fetchRazorpayQrPayments('qr_1', account)).toEqual([
      { id: 'pay_1', status: 'captured', amount: 56000 },
      { id: '42', status: '', amount: 0 },
    ]);
    expect(mockFetch).toHaveBeenCalledWith('Razorpay', `${QR_API}/qr_1/payments`, { headers: { Authorization: basicAuth } });
  });

  it('answers an empty list when Razorpay sends no items array', async () => {
    mockFetch.mockResolvedValueOnce(reply({ count: 0 }));
    expect(await fetchRazorpayQrPayments('qr_1', account)).toEqual([]);
    mockFetch.mockResolvedValueOnce(reply({ items: 'none' }));
    expect(await fetchRazorpayQrPayments('qr_1', account)).toEqual([]);
  });

  it('fails when Razorpay refuses the lookup', async () => {
    mockFetch.mockResolvedValueOnce(reply({ error: { description: 'Authentication failed' } }, 401));
    await expect(fetchRazorpayQrPayments('qr_1', account)).rejects.toThrow('Razorpay QR payments lookup failed: Authentication failed');
  });
});
