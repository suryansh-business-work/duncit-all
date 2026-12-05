import { describe, expect, it } from 'vitest';
import {
  FLOW_VARIABLE_NAME,
  FLOW_VARIABLE_TOKEN,
  WHATSAPP_NUMBER,
  isFlowVariableName,
  isFlowVariableToken,
  isWhatsappNumber,
} from '../regex.mjs';

describe('WHATSAPP_NUMBER', () => {
  it('takes a country code + number of 8 to 15 digits, with or without a leading +', () => {
    for (const value of ['919812345678', '+919812345678', '14155552671', '12345678', `1${'2'.repeat(14)}`]) {
      expect(isWhatsappNumber(value)).toBe(true);
    }
  });

  it('refuses a short, long or zero-led number, a JID, spaces, a doubled + and an empty value', () => {
    for (const value of ['1234567', `1${'2'.repeat(15)}`, '0919812345678', '919812345678@c.us', '91 98123 45678', '++919812345678', '']) {
      expect(isWhatsappNumber(value)).toBe(false);
    }
  });

  it('carries no global flag, so the same pattern answers twice alike', () => {
    expect(WHATSAPP_NUMBER.global).toBe(false);
    expect(WHATSAPP_NUMBER.test('919812345678')).toBe(true);
    expect(WHATSAPP_NUMBER.test('919812345678')).toBe(true);
  });
});

describe('FLOW_VARIABLE_NAME', () => {
  it('takes a letter or underscore, then word characters, up to 64 in all', () => {
    for (const value of ['ai_reply', '_x', 'Intent2', `a${'b'.repeat(63)}`]) expect(isFlowVariableName(value)).toBe(true);
  });

  it('refuses a leading digit, a dot, a space, a dash, an over-long name and an empty value', () => {
    for (const value of ['9bad', 'contact.name', 'has space', 'a-b', `a${'b'.repeat(64)}`, '']) {
      expect(isFlowVariableName(value)).toBe(false);
    }
    expect(FLOW_VARIABLE_NAME.global).toBe(false);
  });
});

describe('FLOW_VARIABLE_TOKEN', () => {
  it('takes one {{variable}} filling the whole field, dotted paths included', () => {
    for (const value of ['{{photo}}', '{{contact.photo}}', '{{a_b.c_d}}']) expect(isFlowVariableToken(value)).toBe(true);
  });

  it('refuses text around the token, two tokens, single braces, spaces inside and an empty token', () => {
    for (const value of ['see {{photo}}', '{{a}}{{b}}', '{photo}', '{{ photo }}', '{{}}', 'https://x.test/a.png']) {
      expect(isFlowVariableToken(value)).toBe(false);
    }
    expect(FLOW_VARIABLE_TOKEN.global).toBe(false);
  });
});
