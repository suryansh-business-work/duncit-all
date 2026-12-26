import { capabilityByOp, type Capability, type CapabilityInput } from '../../capabilities/registry';
import { ACCOUNT_ARG, cachedInputSchema, fillPath, inputSchemaOf, sessionFilterOf, splitInput } from '../../openwa.input';

/** The arguments of one capability: the gateway's schema with Duncit's rules on top. */
function real(op: string): Capability {
  const capability = capabilityByOp(op);
  if (!capability) throw new Error(`no capability ${op}`);
  return capability;
}

const made = (input: CapabilityInput | undefined, path = '/sessions/{sessionId}/x'): Capability => ({
  op: 'Test_made',
  method: 'POST',
  path,
  area: 'test',
  access: 'WRITE',
  status: 'IMPLEMENTED',
  tool: 'openwa_test_made',
  engines: 'both',
  outward: false,
  typed: false,
  reason: null,
  note: 'A capability made for the test.',
  input,
});

const parse = (capability: Capability, args: Record<string, unknown>) => inputSchemaOf(capability).safeParse(args);

describe('sessionFilterOf', () => {
  it('says where a capability takes the session: path, query, body or nowhere', () => {
    expect(sessionFilterOf(real('MessageController_sendText'))).toBe('path');
    expect(sessionFilterOf(real('AuditController_findAll'))).toBe('query');
    expect(sessionFilterOf(real('WebhooksListController_redriveDeliveryFailures'))).toBe('body');
    expect(sessionFilterOf(real('HealthController_check'))).toBeNull();
    expect(sessionFilterOf(made(undefined))).toBeNull();
  });
});

describe('inputSchemaOf — the account', () => {
  it('takes account_id instead of a session, described by how the capability uses it', () => {
    const inPath = inputSchemaOf(real('SessionController_findOne'));
    const asFilter = inputSchemaOf(real('AuditController_findAll'));
    expect(inPath.shape).not.toHaveProperty('sessionId');
    expect(inPath.shape[ACCOUNT_ARG].description).toContain('left out, the first connected one');
    expect(asFilter.shape[ACCOUNT_ARG].description).toContain('left out, every account');
    expect(inputSchemaOf(real('HealthController_check')).shape).not.toHaveProperty(ACCOUNT_ARG);
  });

  it('refuses a typed session id and any argument the gateway does not know', () => {
    const send = real('MessageController_sendText');
    expect(parse(send, { chatId: '919811112222', text: 'Hi', sessionId: 's9' }).success).toBe(false);
    expect(parse(send, { chatId: '919811112222', text: 'Hi', extra: 1 }).success).toBe(false);
    expect(parse(send, { chatId: '919811112222', text: 'Hi', account_id: 'default' }).success).toBe(true);
  });
});

describe('inputSchemaOf — chats', () => {
  it('accepts any chat form for chatId and refuses what names no chat', () => {
    const react = real('MessageController_react');
    expect(parse(react, { chatId: '120363@g.us', messageId: 'm1', emoji: 'x' }).success).toBe(true);
    const refused = parse(react, { chatId: 'not a chat', messageId: 'm1', emoji: 'x' });
    expect(refused.success).toBe(false);
    expect(refused.error?.issues[0].message).toContain('Name the chat by a phone number');
  });

  it('holds a group, channel or contact parameter to its own kind', () => {
    expect(parse(real('GroupController_findOne'), { groupId: '120363@g.us' }).success).toBe(true);
    const wrong = parse(real('GroupController_findOne'), { groupId: '919811112222@c.us' });
    expect(wrong.error?.issues[0].message).toContain('groupId must be a group id.');
    expect(parse(real('ChannelController_findOne'), { channelId: '120363@g.us' }).success).toBe(false);
    expect(parse(real('ContactController_blockContact'), { contactId: '98765@lid' }).success).toBe(true);
    expect(parse(real('ContactController_blockContact'), { contactId: '120363@g.us' }).error?.issues[0].message).toContain('person or lid id');
  });

  it('never names, to an AI client or in a refusal, a form the parameter would refuse', () => {
    const contact = real('ContactController_blockContact');
    const described = inputSchemaOf(contact).shape.contactId.description;
    const refusal = parse(contact, { contactId: '120363@g.us' }).error?.issues[0].message;

    for (const words of [described, refusal]) {
      expect(words).toContain('Give a phone number with country code or <number>@c.us for a person, or <id>@lid for a person who hides their number.');
      expect(words).not.toContain('@g.us for');
      expect(words).not.toContain('@newsletter');
    }
    expect(inputSchemaOf(real('GroupController_findOne')).shape.groupId.description).toBe('groupId: Give <id>@g.us for a group or community.');
  });

  it('takes a phone number for a number parameter', () => {
    expect(parse(real('ContactController_checkNumber'), { number: '+91 98111 12222' }).success).toBe(true);
    expect(parse(real('ContactController_checkNumber'), { number: '123' }).error?.issues[0].message).toContain('valid phone number');
  });

  it('wants a plain path value, not blank and not too long', () => {
    const label = real('LabelController_removeLabelFromChat');
    expect(parse(label, { chatId: '919811112222', labelId: ' 7 ' }).success).toBe(true);
    expect(parse(label, { chatId: '919811112222', labelId: '  ' }).success).toBe(false);
    expect(parse(label, { chatId: '919811112222', labelId: 'x'.repeat(257) }).success).toBe(false);
  });
});

describe('inputSchemaOf — files and media', () => {
  const image = real('MessageController_sendImage');

  it('never takes base64 from a caller', () => {
    expect(inputSchemaOf(image).shape).not.toHaveProperty('base64');
    expect(parse(image, { chatId: '919811112222', base64: 'aGk=' }).success).toBe(false);
  });

  it('takes a file only as a plain https link', () => {
    expect(parse(image, { chatId: '919811112222', url: 'https://ik.imagekit.io/duncit/a.jpg' }).success).toBe(true);
    for (const url of ['http://ik.imagekit.io/a.jpg', 'https://user:pw@ik.imagekit.io/a.jpg', 'https://user@ik.imagekit.io/a.jpg', 'not a url']) {
      expect(parse(image, { chatId: '919811112222', url }).error?.issues[0].message).toBe('The file link must be a plain https address.');
    }
  });

  it('never lets a caller ask the gateway to inline media into an answer', () => {
    expect(inputSchemaOf(real('MessageController_getMessages')).shape).not.toHaveProperty('inlineMedia');
  });

  it('checks a url in a query by the gateway’s own schema, not as a file link', () => {
    const capability = made({ path: [], query: { type: 'object', properties: { url: { type: 'string' } } }, body: null, body_type: null });
    expect(parse(capability, { url: 'http://plain' }).success).toBe(true);
  });
});

describe('inputSchemaOf — required and optional', () => {
  it('requires what the gateway requires and nothing else', () => {
    const send = real('MessageController_sendText');
    expect(parse(send, { chatId: '919811112222' }).error?.issues[0].path).toEqual(['text']);
    expect(parse(send, { chatId: '919811112222', text: 'Hi', linkPreview: true }).success).toBe(true);
  });

  it('builds an empty schema for a capability with no input, and one with schemas but no properties', () => {
    expect(Object.keys(inputSchemaOf(made(undefined, '/x')).shape)).toEqual([]);
    const bare = made({ path: [], query: { type: 'object' }, body: { type: 'object' }, body_type: 'application/json' }, '/x');
    expect(Object.keys(inputSchemaOf(bare).shape)).toEqual([]);
  });
});

describe('cachedInputSchema', () => {
  it('builds a capability’s schema once', () => {
    const send = real('MessageController_sendText');
    expect(cachedInputSchema(send)).toBe(cachedInputSchema(send));
  });
});

describe('splitInput', () => {
  it('puts each argument where the gateway expects it, chats in the gateway’s form', () => {
    const split = splitInput(real('MessageController_forward'), { fromChatId: '+91 98111 12222', toChatId: '120363@G.US', messageId: 'm1', account_id: 'second' });
    expect(split).toEqual({
      accountId: 'second',
      path: {},
      query: {},
      body: { fromChatId: '919811112222@c.us', toChatId: '120363@g.us', messageId: 'm1' },
      chats: [
        { jid: '919811112222@c.us', kind: 'PERSON' },
        { jid: '120363@g.us', kind: 'GROUP' },
      ],
    });
  });

  it('fills path parameters, a chat as its JID and a number as digits', () => {
    expect(splitInput(real('GroupController_findOne'), { groupId: '120363@g.us' })).toMatchObject({ path: { groupId: '120363@g.us' }, body: null, accountId: null });
    expect(splitInput(real('ContactController_checkNumber'), { number: '+91 98111 12222' }).path).toEqual({ number: '919811112222' });
    expect(splitInput(real('LabelController_removeLabelFromChat'), { chatId: '919811112222', labelId: '7' }).path).toEqual({ chatId: '919811112222@c.us', labelId: '7' });
  });

  it('keeps a chat parameter as given when it names no chat, without noting it', () => {
    const split = splitInput(real('GroupController_findOne'), { groupId: 'odd' });
    expect(split.path).toEqual({ groupId: 'odd' });
    expect(split.chats).toEqual([]);
  });

  it('forces inline media off, leaves out what was not given, and maps a chat in the query', () => {
    const split = splitInput(real('MessageController_getMessages'), { chatId: '919811112222', limit: 5, inlineMedia: true });
    expect(split.query).toEqual({ chatId: '919811112222@c.us', limit: 5, inlineMedia: false });
  });

  it('never passes a session from the arguments, in the query or the body', () => {
    expect(splitInput(real('AuditController_findAll'), { sessionId: 's9', limit: 3 }).query).toEqual({ limit: 3 });
    expect(splitInput(real('WebhooksListController_redriveDeliveryFailures'), { sessionId: 's9' }).body).toEqual({});
  });

  it('leaves a chat field that is not text as it is', () => {
    const split = splitInput(real('MessageController_react'), { chatId: 42, messageId: 'm', emoji: 'x' });
    expect(split.body).toEqual({ chatId: 42, messageId: 'm', emoji: 'x' });
    expect(split.chats).toEqual([]);
  });

  it('reads a blank or non-text account as none', () => {
    expect(splitInput(real('SessionController_findOne'), { account_id: '' }).accountId).toBeNull();
    expect(splitInput(real('SessionController_findOne'), { account_id: 7 }).accountId).toBeNull();
  });

  it('copes with a capability with no input, and with schemas that list no properties', () => {
    expect(splitInput(made(undefined), {})).toEqual({ accountId: null, path: {}, query: {}, body: null, chats: [] });
    const bare = made({ path: [], query: { type: 'object' }, body: { type: 'object' }, body_type: null });
    expect(splitInput(bare, { anything: 1 })).toMatchObject({ query: {}, body: {} });
  });
});

describe('fillPath', () => {
  it('fills the session and every placeholder, encoded', () => {
    expect(fillPath(real('LabelController_removeLabelFromChat'), 'my session', { chatId: '120363@g.us', labelId: 'a/b' })).toBe(
      '/sessions/my%20session/labels/chat/120363%40g.us/a%2Fb'
    );
  });

  it('leaves a placeholder with no value empty rather than guessing', () => {
    expect(fillPath(real('GroupController_findOne'), null, {})).toBe('/sessions//groups/');
  });
});
