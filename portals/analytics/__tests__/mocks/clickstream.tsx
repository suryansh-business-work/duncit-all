import { act, type ReactElement } from 'react';
import type { MockedResponse } from '@apollo/client/testing';
import { MockedProvider } from '@apollo/client/testing/react';
import { GraphQLError } from 'graphql';
import { MemoryRouter } from 'react-router';
import { ANALYTICS_CONSOLE_CATALOGUE, flattenCatalogue } from '@duncit/app-settings';
import { MY_CLICKSTREAM_ACCESS, type ClickstreamPermission } from '../../src/pages/clickstream/common/access';
import { mount } from '../dom';

/** The console's shipped words, Clickstream's included, to read what a key renders as. */
export const COPY = flattenCatalogue(ANALYTICS_CONSOLE_CATALOGUE);

/** A key's words with its {placeholders} filled in, the way t() fills them. */
export const copy = (key: string, vars: Record<string, string | number> = {}) =>
  Object.entries(vars).reduce((text, [name, value]) => text.replaceAll(`{${name}}`, String(value)), COPY[key] ?? key);

/** What the signed-in person holds, answered as often as it is asked. */
export const accessMock = (permissions: ClickstreamPermission[]): MockedResponse => ({
  request: { query: MY_CLICKSTREAM_ACCESS },
  maxUsageCount: Number.POSITIVE_INFINITY,
  result: { data: { myClickstreamAccess: { __typename: 'ClickstreamMyAccess', user_id: 'me', actor_kind: 'HUMAN', permissions } } },
});

/** A GraphQL failure carrying the server's error code. */
export const gqlError = (message: string, code: string) => new GraphQLError(message, { extensions: { code } });

/** Mounts a Clickstream screen inside Apollo's mocks and a router at `path`. */
export function mountWith(ui: ReactElement, mocks: MockedResponse[], path = '/'): ReturnType<typeof mount> {
  return mount(
    <MockedProvider mockLinkDefaultOptions={{ delay: 0 }} mocks={mocks}>
      <MemoryRouter initialEntries={[path]}>{ui}</MemoryRouter>
    </MockedProvider>
  );
}

/** Every button whose text is exactly `text`. */
export const buttonsNamed = (text: string) => [...document.querySelectorAll('button')].filter((button) => button.textContent?.trim() === text);

export const buttonNamed = (text: string): HTMLButtonElement => {
  const found = buttonsNamed(text)[0];
  if (!found) throw new Error(`no button "${text}"`);
  return found;
};

/** Types into a React-controlled input OR textarea (a multiline field renders a textarea). */
export const typeText = (element: HTMLElement, value: string) =>
  act(async () => {
    const proto = element instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
    Object.getOwnPropertyDescriptor(proto, 'value')?.set?.call(element, value);
    element.dispatchEvent(new Event('input', { bubbles: true }));
  });
