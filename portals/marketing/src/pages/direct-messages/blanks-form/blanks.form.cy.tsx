import { describe, expect, it, vi } from 'vitest';
import { fireEvent, screen, waitFor } from '@testing-library/react';
import { renderWithProviders } from '../../../../__tests__/testkit';
import { BlanksDialog, BlanksForm, fillBlanks, readBlanks, type BlanksFormProps } from '.';

const renderForm = (over: Partial<BlanksFormProps> = {}, Form: typeof BlanksForm = BlanksForm) => {
  const props: BlanksFormProps = { text: 'Come on [event date] to {venue}', max: 100, sending: false, onFilled: vi.fn(), onAsWritten: vi.fn(), onCancel: vi.fn(), ...over };
  renderWithProviders(<Form {...props} />);
  return props;
};
const type = (name: RegExp, value: string) => fireEvent.change(screen.getByRole('textbox', { name }), { target: { value } });
const submit = () => fireEvent.click(screen.getByTestId('blanks-submit'));

describe('readBlanks', () => {
  it('finds each blank with the draft’s own words for it, asking once for one written twice', () => {
    const { blanks } = readBlanks('[event date] at {{venue_name}}, so [event date] then, or <link>.');
    expect(blanks).toEqual([
      { key: '[event date]', token: '[event date]', label: 'event date', value: '' },
      { key: '{{venue_name}}', token: '{{venue_name}}', label: 'venue name', value: '' },
      { key: '<link>', token: '<link>', label: 'link', value: '' },
    ]);
  });

  it('asks for every blank that does not say what is missing', () => {
    const { blanks } = readBlanks('Call [placeholder] or [Placeholder], else ____ or XXXX');
    expect(blanks.map(({ label }) => label)).toEqual(['', '', '', '']);
    expect(new Set(blanks.map(({ key }) => key)).size).toBe(4);
  });

  it.each([
    ['[support@duncit.com]', 'support@duncit.com'],
    ['[https://duncit.com/pods]', 'https://duncit.com/pods'],
    ['[+91 98765 43210]', '+91 98765 43210'],
  ])('takes %s for the value it already holds', (token, value) => {
    expect(readBlanks(`Write to ${token}`).blanks).toEqual([{ key: token, token, label: '', value }]);
  });

  it('finds none in an ordinary message, and hands it back as it is', () => {
    const message = readBlanks('See you at 7, loved it <3');
    expect(message.blanks).toEqual([]);
    expect(fillBlanks(message, new Map())).toBe('See you at 7, loved it <3');
  });
});

describe('fillBlanks', () => {
  it('puts each answer wherever its blank is, trimmed, and leaves what has none', () => {
    const message = readBlanks('[day] at [time]. [day]!');
    expect(fillBlanks(message, new Map([['[day]', ' Sunday ']]))).toBe('Sunday at [time]. Sunday!');
  });

  it('fills the same nameless blank twice with two answers', () => {
    const message = readBlanks('____ or ____');
    const [first, second] = message.blanks.map(({ key }) => key);
    expect(fillBlanks(message, new Map([[first, 'a'], [second, 'b']]))).toBe('a or b');
  });
});

describe('BlanksForm', () => {
  it('hands back the whole message once every blank has an answer', async () => {
    const { onFilled } = renderForm();
    submit();
    expect(await screen.findAllByText('Fill this in.')).toHaveLength(2);
    expect(onFilled).not.toHaveBeenCalled();
    type(/event date/, 'Sunday');
    type(/venue/, ' HSR Court ');
    expect(screen.getByTestId('blanks-preview')).toHaveTextContent('Come on Sunday to HSR Court');
    submit();
    await waitFor(() => expect(onFilled).toHaveBeenCalledWith('Come on Sunday to HSR Court'));
  });

  it('does not take a blank for an answer', async () => {
    const { onFilled } = renderForm({ text: 'On [day]' });
    type(/day/, '[tbd]');
    submit();
    expect(await screen.findByText('Write the value itself, without brackets.')).toBeInTheDocument();
    expect(onFilled).not.toHaveBeenCalled();
  });

  it('holds the filled-in message to what the network takes', async () => {
    const { onFilled } = renderForm({ text: 'On [day]', max: 8 });
    type(/day/, 'Sunday');
    submit();
    expect(await screen.findByText('A message here is at most 8 characters.')).toBeInTheDocument();
    expect(onFilled).not.toHaveBeenCalled();
    type(/day/, 'Monda');
    submit();
    await waitFor(() => expect(onFilled).toHaveBeenCalledWith('On Monda'));
  });

  it('starts with the value the brackets already held', async () => {
    const { onFilled } = renderForm({ text: 'Write to [support@duncit.com]' });
    expect(screen.getByRole('textbox', { name: /Missing part 1/ })).toHaveValue('support@duncit.com');
    submit();
    await waitFor(() => expect(onFilled).toHaveBeenCalledWith('Write to support@duncit.com'));
  });

  it('shows what is still missing as it is written', () => {
    renderForm();
    expect(screen.getByTestId('blanks-preview')).toHaveTextContent('Come on [event date] to {venue}');
  });

  it('says what its buttons do, before the box and before the person', () => {
    renderForm();
    expect(screen.getByTestId('blanks-submit')).toHaveTextContent('Put in the message');
    expect(screen.getByTestId('blanks-as-written')).toHaveTextContent('Edit it myself');
  });

  it('may be sent as written by somebody who means the brackets', () => {
    const { onAsWritten } = renderForm({ sending: true });
    expect(screen.getByTestId('blanks-submit')).toHaveTextContent('Fill in and send');
    fireEvent.click(screen.getByRole('button', { name: 'Send as written' }));
    expect(onAsWritten).toHaveBeenCalled();
  });
});

describe('BlanksDialog', () => {
  it('is a named dialog that can be left without sending anything', async () => {
    const { onCancel, onFilled } = renderForm({ sending: true }, BlanksDialog);
    expect(screen.getByRole('dialog', { name: 'Fill in what is missing' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(onCancel).toHaveBeenCalled();
    expect(onFilled).not.toHaveBeenCalled();
  });
});
