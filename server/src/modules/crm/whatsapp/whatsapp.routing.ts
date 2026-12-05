import { GraphQLError } from 'graphql';
import { createWaClientWithKeys, type GatewayCall, type WaClient } from './whatsapp.client';
import { masterKeyCandidates } from './whatsapp.keys';
import { DEFAULT_WA_ENGINE, WaConnectionModel, type WaEngine } from './whatsapp.model';

/**
 * One OpenWA gateway runs one WhatsApp engine, so Duncit runs two: whatsapp-web.js (the first, at
 * OPENWA_INTERNAL_URL) and Baileys (at OPENWA_BAILEYS_INTERNAL_URL, for what WhatsApp Web can no
 * longer do: creating groups, catalogs, labels, rejecting calls…). Each account lives on the gateway
 * it was linked on (WaConnection.engine). The routed client sends every call about a session to that
 * session's gateway, so the code that reads and sends never has to know which engine an account runs.
 */

/** Where the Baileys gateway is on the stack's own network; '' when this stack has none. */
export const baileysGatewayUrl = (): string => (process.env.OPENWA_BAILEYS_INTERNAL_URL || '').trim();

/** True when this stack runs a gateway for this engine. */
export const engineAvailable = (engine: WaEngine): boolean => engine === DEFAULT_WA_ENGINE || baileysGatewayUrl() !== '';

export const BAILEYS_NOT_SET_UP = 'The Baileys WhatsApp engine is not set up on this server. Ask the Tech team to start the open-wa-baileys gateway.';

/**
 * The Baileys gateway. It shares the master key with the first gateway (deploy.yml writes the same
 * API_MASTER_KEY to both), so no key of its own is minted or stored.
 */
export function baileysClient(): WaClient {
  const url = baileysGatewayUrl();
  if (!url) throw new GraphQLError(BAILEYS_NOT_SET_UP, { extensions: { code: 'SERVICE_UNAVAILABLE' } });
  return createWaClientWithKeys('', masterKeyCandidates(), url);
}

/** The engine of the account a gateway session belongs to; the default for a session nobody knows. */
export async function engineOfSession(sessionId: string): Promise<WaEngine> {
  if (!sessionId) return DEFAULT_WA_ENGINE;
  const row = await WaConnectionModel.findOne({ session_id: sessionId }).select('engine').lean<{ engine?: WaEngine | null }>();
  return row?.engine ?? DEFAULT_WA_ENGINE;
}

/** The session a registry call is about, read from its path (`/sessions/{id}/…`); '' for none. */
export function sessionOfPath(path: string): string {
  const match = /^\/sessions\/([^/?]+)/.exec(path);
  return match ? decodeURIComponent(match[1]) : '';
}

/** The session a registry call names in its query or body (stats, audit and webhook filters). */
function sessionOfCall(request: GatewayCall): string {
  const fromPath = sessionOfPath(request.path);
  if (fromPath) return fromPath;
  const named = request.query?.sessionId ?? (request.body as { sessionId?: unknown } | null | undefined)?.sessionId;
  return typeof named === 'string' ? named : '';
}

/**
 * A client that sends each session's calls to the gateway holding that session. Calls about no
 * session (keys, the session list, health, infrastructure) go to the first gateway.
 */
export function routedClient(primary: WaClient): WaClient {
  const forSession = async (sessionId: string): Promise<WaClient> => ((await engineOfSession(sessionId)) === 'baileys' ? baileysClient() : primary);
  const on = <T>(sessionId: string, work: (client: WaClient) => Promise<T>): Promise<T> => forSession(sessionId).then(work);
  return {
    call: (request) => on(sessionOfCall(request), (client) => client.call(request)),
    createApiKey: (name, role) => primary.createApiKey(name, role),
    validateKey: () => primary.validateKey(),
    listSessions: () => primary.listSessions(),
    createSession: (name) => primary.createSession(name),
    getSession: (id) => on(id, (client) => client.getSession(id)),
    startSession: (id) => on(id, (client) => client.startSession(id)),
    stopSession: (id) => on(id, (client) => client.stopSession(id)),
    logoutSession: (id) => on(id, (client) => client.logoutSession(id)),
    deleteSession: (id) => on(id, (client) => client.deleteSession(id)),
    getQr: (id) => on(id, (client) => client.getQr(id)),
    requestPairingCode: (id, phone) => on(id, (client) => client.requestPairingCode(id, phone)),
    listGroups: (id) => on(id, (client) => client.listGroups(id)),
    getGroup: (id, groupId) => on(id, (client) => client.getGroup(id, groupId)),
    listContacts: (id) => on(id, (client) => client.listContacts(id)),
    getContact: (id, contactId) => on(id, (client) => client.getContact(id, contactId)),
    listGroupsWithMembers: (id) => on(id, (client) => client.listGroupsWithMembers(id)),
    resolvePhone: (id, contactId) => on(id, (client) => client.resolvePhone(id, contactId)),
    profilePicture: (id, contactId) => on(id, (client) => client.profilePicture(id, contactId)),
    checkNumber: (id, phone) => on(id, (client) => client.checkNumber(id, phone)),
    history: (id, chatId, limit) => on(id, (client) => client.history(id, chatId, limit)),
    messagesSince: (id, since, offset) => on(id, (client) => client.messagesSince(id, since, offset)),
    messageMedia: (id, chatId, messageId) => on(id, (client) => client.messageMedia(id, chatId, messageId)),
    sendText: (id, chatId, text) => on(id, (client) => client.sendText(id, chatId, text)),
    sendMedia: (id, kind, input) => on(id, (client) => client.sendMedia(id, kind, input)),
    createGroup: (id, name, participants) => on(id, (client) => client.createGroup(id, name, participants)),
    addParticipants: (id, groupId, participants) => on(id, (client) => client.addParticipants(id, groupId, participants)),
    removeParticipants: (id, groupId, participants) => on(id, (client) => client.removeParticipants(id, groupId, participants)),
    promoteParticipants: (id, groupId, participants) => on(id, (client) => client.promoteParticipants(id, groupId, participants)),
    demoteParticipants: (id, groupId, participants) => on(id, (client) => client.demoteParticipants(id, groupId, participants)),
    setGroupSubject: (id, groupId, subject) => on(id, (client) => client.setGroupSubject(id, groupId, subject)),
    setGroupDescription: (id, groupId, description) => on(id, (client) => client.setGroupDescription(id, groupId, description)),
    setGroupPicture: (id, groupId, url) => on(id, (client) => client.setGroupPicture(id, groupId, url)),
    groupInviteLink: (id, groupId) => on(id, (client) => client.groupInviteLink(id, groupId)),
    revokeGroupInvite: (id, groupId) => on(id, (client) => client.revokeGroupInvite(id, groupId)),
  };
}
