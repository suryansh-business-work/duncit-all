import { act, fireEvent } from '@testing-library/react';

/** A click or typing as a person would, then a turn of the loop for what it starts. This portal has no user-event. */
const settle = () => act(async () => {
  await Promise.resolve();
});

const userEvent = {
  click: async (element: Element) => {
    fireEvent.click(element);
    await settle();
  },
  // Typing starts in the box: MUI puts an unfocused autocomplete's text back.
  type: async (element: HTMLElement, text: string) => {
    act(() => element.focus());
    fireEvent.change(element, { target: { value: `${(element as HTMLInputElement).value}${text}` } });
    await settle();
  },
  clear: async (element: HTMLElement) => {
    act(() => element.focus());
    fireEvent.change(element, { target: { value: '' } });
    await settle();
  },
  escape: async (element: Element) => {
    fireEvent.keyDown(element, { key: 'Escape' });
    await settle();
  },
};

export default userEvent;
