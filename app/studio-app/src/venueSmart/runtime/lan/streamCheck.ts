import * as Crypto from 'expo-crypto';
import { Buffer } from 'buffer';
import { logs } from '@duncit/logs';

import { openRtsp } from './lanSockets';
import {
  authorizationFor,
  parseRtspResponse,
  rtspRequest,
  rtspUrlOf,
  type CameraCredentials,
  type RtspTarget,
} from './rtsp';

/** How long the camera has to answer each step. */
export const RTSP_TIMEOUT_MS = 5000;

const md5 = (text: string): Promise<string> =>
  Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.MD5, text);
const base64 = (text: string): string => Buffer.from(text, 'utf8').toString('base64');

/**
 * Asks the camera for its stream description (OPTIONS, then DESCRIBE, signing
 * in when it asks). True when it answers 200 OK: the address, path and
 * sign-in are right. Nothing is played or stored; the password is used once,
 * here, on the venue's own network.
 */
export async function streamAnswers(
  target: RtspTarget,
  credentials: CameraCredentials | null,
): Promise<boolean> {
  const url = rtspUrlOf(target);
  let connection: Awaited<ReturnType<typeof openRtsp>> | null = null;
  try {
    connection = await openRtsp(target.host, target.port, RTSP_TIMEOUT_MS);
    const options = parseRtspResponse(
      await connection.exchange(rtspRequest('OPTIONS', url, 1, null)),
    );
    if (options.status === 0) return false;
    let describe = parseRtspResponse(
      await connection.exchange(rtspRequest('DESCRIBE', url, 2, null)),
    );
    const challenge = describe.headers['www-authenticate'];
    if (describe.status === 401 && challenge && credentials) {
      const cnonce = Crypto.randomUUID().split('-').join('');
      const authorization = await authorizationFor(
        challenge,
        credentials,
        { method: 'DESCRIBE', url },
        { md5, base64, cnonce },
      );
      if (authorization)
        describe = parseRtspResponse(
          await connection.exchange(rtspRequest('DESCRIBE', url, 3, authorization)),
        );
    }
    return describe.status === 200;
  } catch (error) {
    // The address is the venue's own LAN; the message never holds the password (it is never in the URL).
    logs.mobileApp.warn('venue-smart', 'rtspCheck', {
      message: error instanceof Error ? error.message : 'unknown',
    });
    return false;
  } finally {
    connection?.close();
  }
}
