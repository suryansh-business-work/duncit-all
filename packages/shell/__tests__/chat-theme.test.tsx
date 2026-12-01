/**
 * How a person's own messages look in a console's chats: the picker, what is
 * kept on the server, and the fill a bubble reads from the chat around it.
 */
import type { ReactNode } from 'react';
import { MockedProvider } from '@apollo/client/testing/react';
import type { MockedResponse } from '@apollo/client/testing';
import { ThemeProvider } from '@mui/material/styles';
import { act, fireEvent, render, renderHook, screen, waitFor, within } from '@testing-library/react';
import { GraphQLError } from 'graphql';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { CHAT_THEMES, chatBubbleColors, createDuncitTheme, type ChatTheme } from '@duncit/theme';

const notify = vi.hoisted(() => vi.fn());
vi.mock('@duncit/dialogs', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@duncit/dialogs')>()),
  notify,
}));

import { CHAT_THEME, ChatThemeButton, ChatThemeContext, SAVE_CHAT_THEME, useChatBubble, useChatTheme } from '../src/chat-theme';

const light = createDuncitTheme('light');

/** A colour as the browser reports it. */
function seenAs(color: string): string {
  const probe = document.createElement('div');
  probe.style.backgroundColor = color;
  document.body.append(probe);
  const seen = getComputedStyle(probe).backgroundColor;
  probe.remove();
  return seen;
}

beforeEach(() => {
  notify.mockReset();
});

describe('ChatThemeButton', () => {
  const renderButton = (theme: ChatTheme = 'SOFT', mode: 'light' | 'dark' = 'light') => {
    const onPick = vi.fn();
    render(
      <ThemeProvider theme={createDuncitTheme(mode)}>
        <ChatThemeButton theme={theme} onPick={onPick} />
      </ThemeProvider>
    );
    return onPick;
  };
  const button = () => screen.getByTestId('chat-settings');
  const openMenu = () => {
    fireEvent.click(button());
    return screen.getByRole('menu', { name: 'Chat theme' });
  };

  it('is a named button that says it opens a menu, and whether it is open', () => {
    renderButton();
    expect(button()).toHaveAccessibleName('Chat settings');
    expect(button()).toHaveAttribute('aria-haspopup', 'menu');
    expect(button()).toHaveAttribute('aria-expanded', 'false');
    expect(button()).not.toHaveAttribute('aria-controls');
    expect(screen.queryByRole('menu')).not.toBeInTheDocument();

    openMenu();
    expect(button()).toHaveAttribute('aria-expanded', 'true');
    const controls = button().getAttribute('aria-controls') ?? '';
    expect(document.getElementById(controls)).toContainElement(screen.getByRole('menu'));
  });

  it('lists every theme by name, the one in use and no other checked', () => {
    renderButton('GREEN');
    const menu = openMenu();
    const items = within(menu).getAllByRole('menuitemradio');
    expect(items.map((item) => item.textContent)).toEqual(['Soft', 'Grey', 'Blue', 'Green', 'Purple', 'Amber', 'Duncit red']);
    expect(items.map((item) => item.getAttribute('aria-checked'))).toEqual(['false', 'false', 'false', 'true', 'false', 'false', 'false']);
    expect(within(menu).getByRole('menuitemradio', { checked: true })).toBe(screen.getByTestId('chat-theme-GREEN'));
    expect(screen.getAllByTestId('CheckIcon')).toHaveLength(1);
    expect(within(screen.getByTestId('chat-theme-GREEN')).getByTestId('CheckIcon')).toHaveAttribute('aria-hidden', 'true');
  });

  it.each(['light', 'dark'] as const)('shows each theme as the bubble it makes in %s', (mode) => {
    const theme = createDuncitTheme(mode);
    renderButton('SOFT', mode);
    openMenu();
    const shown = CHAT_THEMES.map((one) => getComputedStyle(screen.getByTestId(`chat-theme-${one}`).querySelectorAll('[aria-hidden]')[0]).backgroundColor);
    expect(shown).toEqual(CHAT_THEMES.map((one) => seenAs(chatBubbleColors(theme, one).bgcolor)));
    expect(new Set(shown).size).toBe(CHAT_THEMES.length);
  });

  it('hands back the theme picked, and closes', async () => {
    const onPick = renderButton();
    openMenu();
    fireEvent.click(screen.getByRole('menuitemradio', { name: 'Purple' }));
    expect(onPick).toHaveBeenCalledTimes(1);
    expect(onPick).toHaveBeenCalledWith('PURPLE');
    await waitFor(() => expect(screen.queryByRole('menu')).not.toBeInTheDocument());
    expect(button()).toHaveAttribute('aria-expanded', 'false');
  });

  it('is walked with the arrow keys from the one in use, and closes on Escape without picking', async () => {
    const onPick = renderButton('BLUE');
    const menu = openMenu();
    await waitFor(() => expect(screen.getByTestId('chat-theme-BLUE')).toHaveFocus());
    fireEvent.keyDown(menu, { key: 'ArrowDown' });
    expect(screen.getByTestId('chat-theme-GREEN')).toHaveFocus();
    fireEvent.keyDown(menu, { key: 'ArrowUp' });
    fireEvent.keyDown(menu, { key: 'ArrowUp' });
    expect(screen.getByTestId('chat-theme-GREY')).toHaveFocus();
    fireEvent.keyDown(menu, { key: 'Escape' });
    await waitFor(() => expect(screen.queryByRole('menu')).not.toBeInTheDocument());
    expect(onPick).not.toHaveBeenCalled();
  });
});

describe('useChatTheme', () => {
  const kept = (theme: ChatTheme): MockedResponse => ({ request: { query: CHAT_THEME }, result: { data: { chatTheme: theme } } });
  const saved = vi.fn<(theme: ChatTheme) => void>();
  const saves = (theme: ChatTheme): MockedResponse => ({
    request: { query: SAVE_CHAT_THEME, variables: { theme } },
    result: () => {
      saved(theme);
      return { data: { saveChatTheme: theme } };
    },
  });
  const refuses = (theme: ChatTheme, message: string): MockedResponse => ({
    request: { query: SAVE_CHAT_THEME, variables: { theme } },
    result: { errors: [new GraphQLError(message)] },
  });
  const renderTheme = (mocks: MockedResponse[]) =>
    renderHook(() => useChatTheme(), {
      wrapper: ({ children }: { children: ReactNode }) => (
        <MockedProvider mockLinkDefaultOptions={{ delay: 0 }} mocks={mocks}>
          {children}
        </MockedProvider>
      ),
    });

  beforeEach(() => {
    saved.mockReset();
  });

  it('is the soft one until the server says which, then that', async () => {
    const { result } = renderTheme([kept('AMBER')]);
    expect(result.current.theme).toBe('SOFT');
    await waitFor(() => expect(result.current.theme).toBe('AMBER'));
  });

  it('stays the soft one when it cannot be read', async () => {
    const answered = vi.fn();
    const { result } = renderTheme([
      {
        request: { query: CHAT_THEME },
        result: () => {
          answered();
          return { errors: [new GraphQLError('Signed out')] };
        },
      },
    ]);
    await waitFor(() => expect(answered).toHaveBeenCalled());
    expect(result.current.theme).toBe('SOFT');
    expect(notify).not.toHaveBeenCalled();
  });

  it('shows a pick at once, saves it, says so and reads it again', async () => {
    const { result } = renderTheme([kept('BLUE'), saves('GREEN'), kept('GREEN')]);
    await waitFor(() => expect(result.current.theme).toBe('BLUE'));
    let picking: Promise<void> = Promise.resolve();
    act(() => {
      picking = result.current.pick('GREEN');
    });
    expect(result.current.theme).toBe('GREEN');
    expect(saved).not.toHaveBeenCalled();
    await act(() => picking);
    expect(saved).toHaveBeenCalledWith('GREEN');
    expect(notify).toHaveBeenCalledTimes(1);
    expect(notify).toHaveBeenCalledWith('Chat theme saved for all your chats.', 'success');
    expect(result.current.theme).toBe('GREEN');
  });

  it('steps back to what the server keeps when it could not be saved, and says why', async () => {
    const { result } = renderTheme([kept('BLUE'), refuses('GREEN', 'You are signed out.')]);
    await waitFor(() => expect(result.current.theme).toBe('BLUE'));
    let picking: Promise<void> = Promise.resolve();
    act(() => {
      picking = result.current.pick('GREEN');
    });
    expect(result.current.theme).toBe('GREEN');
    await act(() => picking);
    expect(result.current.theme).toBe('BLUE');
    expect(notify).toHaveBeenCalledTimes(1);
    expect(notify).toHaveBeenCalledWith('You are signed out.', 'error');
  });

  it('steps back to the last pick that was saved, not to the first', async () => {
    const { result } = renderTheme([kept('BLUE'), saves('GREEN'), kept('GREEN'), refuses('PURPLE', 'Try again.')]);
    await waitFor(() => expect(result.current.theme).toBe('BLUE'));
    await act(() => result.current.pick('GREEN'));
    await act(() => result.current.pick('PURPLE'));
    expect(result.current.theme).toBe('GREEN');
    expect(notify).toHaveBeenLastCalledWith('Try again.', 'error');
  });
});

describe('useChatBubble', () => {
  it.each(CHAT_THEMES.map((theme) => [theme]))('is the %s bubble in a chat of that theme', (theme) => {
    const { result } = renderHook(() => useChatBubble(), { wrapper: ({ children }: { children: ReactNode }) => <ChatThemeContext value={theme}>{children}</ChatThemeContext> });
    expect(result.current(light)).toEqual(chatBubbleColors(light, theme));
  });

  it('is the soft bubble where no chat says otherwise', () => {
    const { result } = renderHook(() => useChatBubble());
    expect(result.current(light)).toEqual(chatBubbleColors(light, 'SOFT'));
  });
});
