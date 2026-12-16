import { describe, expect, it } from 'vitest';
import { CRM_VOIP_BRIDGE_PATH, parseCrmVoipBridgeCommand, parseCrmVoipBridgeEvent } from '../src';

/** The CRM app and its calling page read each other's messages the same way; anything malformed is dropped. */

describe('parseCrmVoipBridgeCommand (app → page)', () => {
  it('reads each command, from a JSON string or an object', () => {
    expect(parseCrmVoipBridgeCommand('{"type":"login","token":"jwt"}')).toEqual({ type: 'login', token: 'jwt' });
    expect(parseCrmVoipBridgeCommand({ type: 'token', token: 'jwt-2' })).toEqual({ type: 'token', token: 'jwt-2' });
    expect(parseCrmVoipBridgeCommand({ type: 'token', token: null })).toEqual({ type: 'token', token: null });
    expect(parseCrmVoipBridgeCommand({ type: 'call', logId: 'log-1', to: '9812345678' })).toEqual({ type: 'call', logId: 'log-1', to: '9812345678' });
    expect(parseCrmVoipBridgeCommand({ type: 'mute', on: true })).toEqual({ type: 'mute', on: true });
    expect(parseCrmVoipBridgeCommand({ type: 'hangup', extra: 1 })).toEqual({ type: 'hangup' });
    expect(parseCrmVoipBridgeCommand({ type: 'logout' })).toEqual({ type: 'logout' });
  });

  it('drops a command with a missing or wrong field, an unknown one, and anything that is not an object', () => {
    expect(parseCrmVoipBridgeCommand({ type: 'login', token: '' })).toBeNull();
    expect(parseCrmVoipBridgeCommand({ type: 'token', token: 5 })).toBeNull();
    expect(parseCrmVoipBridgeCommand({ type: 'call', logId: '', to: '1' })).toBeNull();
    expect(parseCrmVoipBridgeCommand({ type: 'call', logId: 'log-1', to: 98 })).toBeNull();
    expect(parseCrmVoipBridgeCommand({ type: 'mute', on: 'yes' })).toBeNull();
    expect(parseCrmVoipBridgeCommand({ type: 'dial' })).toBeNull();
    expect(parseCrmVoipBridgeCommand('not json')).toBeNull();
    expect(parseCrmVoipBridgeCommand('[1,2]')).toBeNull();
    expect(parseCrmVoipBridgeCommand(null)).toBeNull();
    expect(parseCrmVoipBridgeCommand(42)).toBeNull();
  });
});

describe('parseCrmVoipBridgeEvent (page → app)', () => {
  it('reads each event', () => {
    expect(parseCrmVoipBridgeEvent('{"type":"loaded"}')).toEqual({ type: 'loaded' });
    expect(parseCrmVoipBridgeEvent({ type: 'needToken' })).toEqual({ type: 'needToken' });
    expect(parseCrmVoipBridgeEvent({ type: 'online' })).toEqual({ type: 'online' });
    expect(parseCrmVoipBridgeEvent({ type: 'state', state: 'connected' })).toEqual({ type: 'state', state: 'connected' });
    expect(parseCrmVoipBridgeEvent({ type: 'error', error: 'MIC_DENIED' })).toEqual({ type: 'error', error: 'MIC_DENIED' });
    expect(parseCrmVoipBridgeEvent({ type: 'error', error: null })).toEqual({ type: 'error', error: null });
    expect(parseCrmVoipBridgeEvent({ type: 'report', registered: false, reason: 'No Internet' })).toEqual({ type: 'report', registered: false, reason: 'No Internet' });
    expect(parseCrmVoipBridgeEvent({ type: 'report', registered: true })).toEqual({ type: 'report', registered: true, reason: null });
    expect(parseCrmVoipBridgeEvent({ type: 'placed', ok: false })).toEqual({ type: 'placed', ok: false });
  });

  it('drops an unknown state or error, a wrong field type, an unknown event and bad JSON', () => {
    expect(parseCrmVoipBridgeEvent({ type: 'state', state: 'dialling' })).toBeNull();
    expect(parseCrmVoipBridgeEvent({ type: 'state', state: 3 })).toBeNull();
    expect(parseCrmVoipBridgeEvent({ type: 'error', error: 'SOMETHING' })).toBeNull();
    expect(parseCrmVoipBridgeEvent({ type: 'report', registered: 'yes' })).toBeNull();
    expect(parseCrmVoipBridgeEvent({ type: 'placed' })).toBeNull();
    expect(parseCrmVoipBridgeEvent({ type: 'other' })).toBeNull();
    expect(parseCrmVoipBridgeEvent('{')).toBeNull();
    expect(parseCrmVoipBridgeEvent(undefined)).toBeNull();
  });

  it('names the page on the CRM portal', () => {
    expect(CRM_VOIP_BRIDGE_PATH).toBe('/voip-bridge.html');
  });
});
