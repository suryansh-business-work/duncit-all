import crypto from 'node:crypto';
import { otpService } from '../../otp.service';
import { otpStore } from '../../otp.store';
import type { IOtpChallenge } from '../../otp.model';

jest.mock('../../otp.store', () => ({ otpStore: { save: jest.fn(), setGrant: jest.fn() } }));

const save = otpStore.save as unknown as jest.Mock<Promise<void>, [IOtpChallenge]>;
const setGrant = otpStore.setGrant as unknown as jest.Mock;
const sha = (value: string) => crypto.createHash('sha256').update(value).digest('hex');
const TARGET = { phone_extension: '+91', phone_number: '9845012345' };

describe('otpService.attest', () => {
  it('records a challenge that is already verified, for exactly the number proven', async () => {
    const before = Date.now();
    const { challenge } = await otpService.attest('WHATSAPP_SIGNUP', TARGET, { attested_by: 'TRUECALLER' });

    const fields = save.mock.calls[0][0];
    expect(fields).toMatchObject({
      purpose: 'WHATSAPP_SIGNUP',
      mediums: [],
      deliveries: [],
      ...TARGET,
      context: { attested_by: 'TRUECALLER' },
    });
    expect(Number(fields.verified_at)).toBeGreaterThanOrEqual(before);
    // The same ten minutes a typed code's proof gets.
    expect(fields.expires_at.getTime() - Number(fields.verified_at)).toBe(10 * 60 * 1000);
    // A code nobody was sent: there is no plaintext that could ever match it.
    expect(fields.code_hash).toMatch(/^[a-f0-9]{64}$/);
    expect(challenge).toBe(fields);
  });

  it('mints the same one-shot grant a verified code earns, storing only its hash', async () => {
    const { challenge, token } = await otpService.attest('LOGIN', TARGET, { user_id: 'u1' });
    const [id, secret] = token.split('.');
    expect(id).toBe(String(challenge._id));
    expect(secret).toMatch(/^[a-f0-9]{64}$/);
    expect(setGrant).toHaveBeenCalledWith(challenge, sha(secret));
  });

  it('never reuses a hidden code between two attestations', async () => {
    await otpService.attest('LOGIN', TARGET, {});
    await otpService.attest('LOGIN', TARGET, {});
    expect(save.mock.calls[0][0].code_hash).not.toBe(save.mock.calls[1][0].code_hash);
  });
});
