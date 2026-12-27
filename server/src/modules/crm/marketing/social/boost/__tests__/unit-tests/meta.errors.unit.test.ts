/** Meta puts the reason a marketer can act on in error_user_msg; both reach the screen. */
import { socialFetch } from '../../../providers/http';

afterEach(() => jest.restoreAllMocks());

it('joins Meta’s message with its advice', async () => {
  jest.spyOn(globalThis, 'fetch').mockResolvedValue(
    new Response(JSON.stringify({ error: { message: 'Invalid parameter', error_user_msg: 'Your budget is too low.' } }), { status: 400 })
  );
  await expect(socialFetch('Meta', 'https://graph.facebook.com/x')).rejects.toThrow('Invalid parameter — Your budget is too low.');
});

it('keeps whichever one Meta sends', async () => {
  const answer = (error: object) =>
    jest.spyOn(globalThis, 'fetch').mockResolvedValueOnce(new Response(JSON.stringify({ error }), { status: 400 }));
  answer({ message: 'Invalid parameter' });
  await expect(socialFetch('Meta', 'https://graph.facebook.com/x')).rejects.toThrow(/Invalid parameter$/);
  answer({ error_user_msg: 'Add a payment method.' });
  await expect(socialFetch('Meta', 'https://graph.facebook.com/x')).rejects.toThrow(/Add a payment method\.$/);
});
