import { NativeModules } from 'react-native';

type TcpModule = typeof import('react-native-tcp-socket').default;
export type TcpConnection = ReturnType<TcpModule['createConnection']>;

/**
 * The native TCP sockets (react-native-tcp-socket), loaded only when used;
 * null in a build without them. The library answers with its functions
 * themselves: its types promise a `default` that is not there at run time.
 */
export function tcpSockets(): TcpModule | null {
  if (!NativeModules.TcpSockets) return null;
  // eslint-disable-next-line @typescript-eslint/no-require-imports -- lazy native-only module
  return require('react-native-tcp-socket') as TcpModule;
}

/** A text of plain characters (an id, a chunk) as its bytes. */
export const textBytes = (text: string): Uint8Array =>
  Uint8Array.from(text, (letter) => Number(letter.codePointAt(0)));

/** A chunk as plain bytes (the module hands out its own Buffer, or text in an odd build). */
export const chunkBytes = (chunk: string | Uint8Array): Uint8Array =>
  typeof chunk === 'string' ? textBytes(chunk) : chunk;
