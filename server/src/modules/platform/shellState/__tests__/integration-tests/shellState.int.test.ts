import { ApolloServer } from '@apollo/server';
import { Types } from 'mongoose';
import { makeContext } from '@test/harness';
import type { GraphQLContext } from '@context';
import { shellStateResolvers } from '../../shellState.resolver';
import { shellStateTypeDefs } from '../../shellState.schema';
import { shellStateService } from '../../shellState.service';
import { CHAT_THEMES, ShellStateModel } from '../../shellState.model';

/**
 * The console arrangement is written straight from a browser, so what matters
 * is that a read always answers a complete shape, that a write touches only the
 * fields it was given, and that nonsense is narrowed rather than stored.
 */
const userId = () => new Types.ObjectId().toString();

describe('shellStateService integration', () => {
  it('answers with defaults for somebody who has never arranged anything', async () => {
    const state = await shellStateService.state(userId());
    expect(state).toEqual({
      agent_edge: 'RIGHT',
      agent_offset: 0.5,
      clock_zone: '',
      clock_seconds: false,
      minimised: [],
      sidebar_collapsed: false,
    });
  });

  it('writes only the fields it was given', async () => {
    const me = userId();
    await shellStateService.save(me, { agent_edge: 'LEFT', agent_offset: 0.25 });
    const after = await shellStateService.save(me, { clock_zone: 'Asia/Kolkata' });

    expect(after.agent_edge).toBe('LEFT');
    expect(after.agent_offset).toBe(0.25);
    expect(after.clock_zone).toBe('Asia/Kolkata');
    expect(await ShellStateModel.countDocuments({ user_id: me })).toBe(1);
  });

  it('clamps an offset and drops an edge it does not know', async () => {
    const me = userId();
    const state = await shellStateService.save(me, { agent_offset: 40, agent_edge: 'MIDDLE' });
    expect(state.agent_offset).toBe(1);
    expect(state.agent_edge).toBe('RIGHT');

    const low = await shellStateService.save(me, { agent_offset: -3 });
    expect(low.agent_offset).toBe(0);

    // Not a number at all — the field is simply not written.
    const untouched = await shellStateService.save(me, { agent_offset: 'half' });
    expect(untouched.agent_offset).toBe(0);
  });

  it('de-duplicates the minimised list, drops blanks and caps its length', async () => {
    const me = userId();
    const state = await shellStateService.save(me, {
      minimised: ['staff-chat', 'staff-chat', '', 7, 'staff-call'],
    });
    expect(state.minimised).toEqual(['staff-chat', 'staff-call']);

    const many = await shellStateService.save(me, {
      minimised: Array.from({ length: 40 }, (_v, index) => `window-${index}`),
    });
    expect(many.minimised).toHaveLength(20);
  });

  it('trims a zone and stores the seconds flag as given', async () => {
    const me = userId();
    const state = await shellStateService.save(me, {
      clock_zone: '  Europe/London  ',
      clock_seconds: true,
    });
    expect(state.clock_zone).toBe('Europe/London');
    expect(state.clock_seconds).toBe(true);
  });

  it('remembers a collapsed sidebar and ignores a non-boolean for it', async () => {
    const me = userId();
    const collapsed = await shellStateService.save(me, { sidebar_collapsed: true });
    expect(collapsed.sidebar_collapsed).toBe(true);

    // Not a boolean at all — the stored preference stands.
    const untouched = await shellStateService.save(me, { sidebar_collapsed: 'yes' });
    expect(untouched.sidebar_collapsed).toBe(true);

    const expanded = await shellStateService.save(me, { sidebar_collapsed: false });
    expect(expanded.sidebar_collapsed).toBe(false);
  });

  it('ignores an empty input rather than blanking the arrangement', async () => {
    const me = userId();
    await shellStateService.save(me, { agent_edge: 'LEFT', clock_seconds: true });
    const after = await shellStateService.save(me, {});
    expect(after.agent_edge).toBe('LEFT');
    expect(after.clock_seconds).toBe(true);
  });
});

describe('the chat theme', () => {
  it('is SOFT for somebody who never picked one, whatever else they arranged', async () => {
    const me = userId();
    expect(await shellStateService.chatTheme(me)).toBe('SOFT');
    expect(await ShellStateModel.countDocuments({ user_id: me })).toBe(0);
    await shellStateService.save(me, { agent_edge: 'LEFT' });
    expect(await shellStateService.chatTheme(me)).toBe('SOFT');
  });

  it('is read as SOFT from an arrangement kept before there was one', async () => {
    const me = userId();
    await ShellStateModel.collection.insertOne({ user_id: me, agent_edge: 'LEFT' } as never);
    expect(await shellStateService.chatTheme(me)).toBe('SOFT');
  });

  it.each(CHAT_THEMES)('keeps %s for the person who saved it, and for nobody else', async (theme) => {
    const me = userId();
    const other = userId();
    await shellStateService.saveChatTheme(other, 'GREY');
    expect(await shellStateService.saveChatTheme(me, theme)).toBe(theme);
    expect(await shellStateService.chatTheme(me)).toBe(theme);
    expect(await shellStateService.chatTheme(other)).toBe('GREY');
  });

  it('is replaced by a later save, in the one document a person has', async () => {
    const me = userId();
    await shellStateService.saveChatTheme(me, 'BLUE');
    await shellStateService.saveChatTheme(me, 'AMBER');
    expect(await shellStateService.chatTheme(me)).toBe('AMBER');
    expect(await ShellStateModel.countDocuments({ user_id: me })).toBe(1);
  });

  it('leaves the rest of the arrangement as it was, and is left by it', async () => {
    const me = userId();
    const arranged = await shellStateService.save(me, { agent_edge: 'LEFT', agent_offset: 0.2, clock_zone: 'Europe/London', clock_seconds: true, minimised: ['staff-chat'], sidebar_collapsed: true });
    await shellStateService.saveChatTheme(me, 'PURPLE');
    expect(await shellStateService.state(me)).toEqual(arranged);
    await shellStateService.save(me, { clock_seconds: false });
    expect(await shellStateService.chatTheme(me)).toBe('PURPLE');
  });

  it('gives a person who only picked a theme the default arrangement', async () => {
    const me = userId();
    await shellStateService.saveChatTheme(me, 'GREEN');
    expect(await shellStateService.state(me)).toEqual({ agent_edge: 'RIGHT', agent_offset: 0.5, clock_zone: '', clock_seconds: false, minimised: [], sidebar_collapsed: false });
  });

  it.each(['NEON', '', 'soft', 'constructor'])('refuses %j and keeps what was there', async (theme) => {
    const me = userId();
    await shellStateService.saveChatTheme(me, 'BRAND');
    await expect(shellStateService.saveChatTheme(me, theme)).rejects.toEqual(
      expect.objectContaining({ message: 'That chat theme does not exist.', extensions: { code: 'BAD_USER_INPUT' } })
    );
    expect(await shellStateService.chatTheme(me)).toBe('BRAND');
  });

  describe('over GraphQL', () => {
    const server = new ApolloServer<GraphQLContext>({
      typeDefs: ['type Query { _: Boolean } type Mutation { _: Boolean }', shellStateTypeDefs],
      resolvers: [shellStateResolvers],
    });
    const run = async (query: string, variables: Record<string, unknown>, contextValue: GraphQLContext) => {
      const { body } = await server.executeOperation({ query, variables }, { contextValue });
      if (body.kind !== 'single') throw new Error('one answer was expected');
      return body.singleResult;
    };
    const SAVE = 'mutation Save($theme: ChatTheme!) { saveChatTheme(theme: $theme) }';
    afterAll(() => server.stop());

    it('takes every theme the server keeps, for anyone signed in', async () => {
      const ctx = makeContext({ roles: ['USER'] });
      for (const theme of CHAT_THEMES) expect((await run(SAVE, { theme }, ctx)).data).toEqual({ saveChatTheme: theme });
      expect((await run('{ chatTheme }', {}, ctx)).data).toEqual({ chatTheme: CHAT_THEMES.at(-1) });
    });

    it('refuses a theme that is not one, and anyone signed out', async () => {
      const ctx = makeContext({ roles: ['USER'] });
      const unknown = await run(SAVE, { theme: 'NEON' }, ctx);
      expect(unknown.errors?.[0].extensions?.code).toBe('BAD_USER_INPUT');
      const nobody = makeContext(null);
      expect((await run(SAVE, { theme: 'BLUE' }, nobody)).errors?.[0].extensions?.code).toBe('UNAUTHENTICATED');
      expect((await run('{ chatTheme }', {}, nobody)).errors?.[0].extensions?.code).toBe('UNAUTHENTICATED');
      expect(await ShellStateModel.countDocuments()).toBe(0);
    });
  });
});
