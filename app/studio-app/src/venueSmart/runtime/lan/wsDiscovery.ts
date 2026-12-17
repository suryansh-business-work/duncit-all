/**
 * ONVIF WS-Discovery: one SOAP Probe sent to the LAN's multicast group, and
 * the ProbeMatch answers the cameras and recorders send back. Pure text in,
 * plain data out; the socket lives in lanSockets.ts.
 */

export const WS_DISCOVERY_ADDRESS = '239.255.255.250';
export const WS_DISCOVERY_PORT = 3702;
/** Where a found camera's stream usually is until someone says otherwise. */
export const DEFAULT_RTSP_PORT = 554;

/** The Probe for ONVIF video sources (cameras and recorders). `messageId` makes each probe unique. */
export function probeMessage(messageId: string): string {
  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<e:Envelope xmlns:e="http://www.w3.org/2003/05/soap-envelope"',
    ' xmlns:w="http://schemas.xmlsoap.org/ws/2004/08/addressing"',
    ' xmlns:d="http://schemas.xmlsoap.org/ws/2005/04/discovery"',
    ' xmlns:dn="http://www.onvif.org/ver10/network/wsdl">',
    '<e:Header>',
    `<w:MessageID>uuid:${messageId}</w:MessageID>`,
    '<w:To e:mustUnderstand="true">urn:schemas-xmlsoap-org:ws:2005:04:discovery</w:To>',
    '<w:Action e:mustUnderstand="true">http://schemas.xmlsoap.org/ws/2005/04/discovery/Probe</w:Action>',
    '</e:Header>',
    '<e:Body><d:Probe><d:Types>dn:NetworkVideoTransmitter</d:Types></d:Probe></e:Body>',
    '</e:Envelope>',
  ].join('');
}

/** The text before the first `separator` (all of it when there is none). */
const head = (text: string, separator: string): string => {
  const index = text.indexOf(separator);
  return index < 0 ? text : text.slice(0, index);
};

/** The text of every element named `localName` (any namespace prefix). */
export function elementTexts(xml: string, localName: string): string[] {
  const texts: string[] = [];
  let at = xml.indexOf('<');
  while (at >= 0) {
    const close = xml.indexOf('>', at);
    if (close < 0) break;
    const tag = xml.slice(at + 1, close).trim();
    const name = head(tag, ' ');
    const local = name.slice(name.indexOf(':') + 1);
    const next = xml.indexOf('<', close);
    if (!name.startsWith('/') && !tag.endsWith('/') && local === localName && next > close)
      texts.push(xml.slice(close + 1, next).trim());
    at = next;
  }
  return texts;
}

/** The IPv4 host and port of the first `http://a.b.c.d[:port]/…` address. */
export function hostOfXAddrs(xaddrs: string): { host: string; port: number } | null {
  for (const address of xaddrs.split(' ')) {
    if (!address.startsWith('http://')) continue;
    const authority = head(address.slice('http://'.length), '/');
    const host = head(authority, ':');
    const portText = authority.slice(host.length + 1);
    const parts = host.split('.');
    const isIpv4 =
      parts.length === 4 &&
      parts.every((part) => part !== '' && Number(part) >= 0 && Number(part) <= 255);
    if (isIpv4) return { host, port: portText ? Number(portText) : 80 };
  }
  return null;
}

const SCOPE_PREFIX = 'onvif://www.onvif.org/';

const decoded = (raw: string): string => {
  try {
    return decodeURIComponent(raw);
  } catch {
    // A badly escaped name is still the device's name.
    return raw;
  }
};

/** Every value of a scope (`name`, `hardware`, `type` …), URL-decoded, in the device's order. */
export function scopeValues(scopes: string, key: string): string[] {
  const prefix = `${SCOPE_PREFIX}${key}/`;
  return scopes
    .split(' ')
    .filter((item) => item.startsWith(prefix))
    .map((item) => decoded(item.slice(prefix.length)));
}

/** A scope's first value; null when the device does not say. */
export const scopeValue = (scopes: string, key: string): string | null =>
  scopeValues(scopes, key)[0] ?? null;

/** True when one of the device's types names a recorder (an NVR or DVR). */
const isRecorderType = (type: string): boolean => {
  const lower = type.toLowerCase();
  return lower.includes('recorder') || lower === 'nvr' || lower === 'dvr';
};

/** One device that answered the probe. */
export interface ProbeMatch {
  name: string;
  host: string;
  /** The ONVIF (HTTP) port the device answered from. */
  onvifPort: number;
  /** A network video recorder (its cameras are channels). */
  recorder: boolean;
}

/** One ProbeMatch answer → the device, or null when it is not an IPv4 ONVIF video source. */
export function parseProbeMatch(xml: string): ProbeMatch | null {
  const [xaddrs] = elementTexts(xml, 'XAddrs');
  const address = xaddrs ? hostOfXAddrs(xaddrs) : null;
  if (!address) return null;
  const scopes = elementTexts(xml, 'Scopes').join(' ');
  const name = scopeValue(scopes, 'name') ?? scopeValue(scopes, 'hardware') ?? address.host;
  const recorder = scopeValues(scopes, 'type').some(isRecorderType);
  return { name, host: address.host, onvifPort: address.port, recorder };
}

/** Answers from one search, each device once (a device often answers twice). */
export function uniqueMatches(answers: readonly string[]): ProbeMatch[] {
  const byHost = new Map<string, ProbeMatch>();
  for (const answer of answers) {
    const match = parseProbeMatch(answer);
    if (match && !byHost.has(match.host)) byHost.set(match.host, match);
  }
  return [...byHost.values()];
}
