import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, screen, waitFor } from '@testing-library/react';
import { useForm } from 'react-hook-form';
import { renderWithProviders } from '../testkit';
import { ops, resetOps } from '../mocks/ops';
import { ASHA, RAVI } from '../mocks/simulator-admin.mock';

vi.mock('@apollo/client/react', async (io) => (await import('../mocks/ops')).apolloOpsFactory(io));

import PeopleField from '../../src/pages/app-web-simulator/settings/forms/PeopleField';
import { hosts, hostsOf, isLocalHost, isPersonId, isPublicHost, lines, linesOf, people, whole, type RuleMessages } from '../../src/pages/app-web-simulator/settings/forms/rules';

const m: RuleMessages = {
  between: (min, max) => `between ${min} ${max}`,
  length: (min, max) => `length ${min} ${max}`,
  pickOne: 'pick one',
  pickPerson: 'pick person',
  lineLength: (max) => `line ${max}`,
  lineCount: (max) => `count ${max}`,
  hosts: 'hosts',
};

const messagesOf = (result: { error?: { issues: { message: string }[] } }) => result.error?.issues.map((issue) => issue.message);

describe('the rules', () => {
  it('reads a list box line by line, without blanks or repeats', () => {
    expect(linesOf(' .a \n\n.b\n.a')).toEqual(['.a', '.b']);
    expect(hostsOf('Example.COM\nexample.com')).toEqual(['example.com']);
  });

  it('holds numbers to whole ones within their bounds', () => {
    expect(whole(m, 1, 8).parse('8')).toBe(8);
    expect(messagesOf(whole(m, 1, 8).safeParse('9'))).toEqual(['between 1 8']);
    expect(messagesOf(whole(m, 1, 8).safeParse('1.5'))).toEqual(['between 1 8']);
    expect(messagesOf(whole(m, 1, 8).safeParse('x'))).toEqual(['between 1 8']);
  });

  it('limits how long and how many the lines may be', () => {
    expect(lines(m, 1).safeParse('a'.repeat(200)).success).toBe(true);
    expect(messagesOf(lines(m, 1).safeParse('a'.repeat(201)))).toEqual(['line 200']);
    expect(messagesOf(lines(m, 1).safeParse('a\nb'))).toEqual(['count 1']);
  });

  it('accepts host names, not addresses or paths', () => {
    expect(['duncit.com', 'a.b-c.in'].every(isPublicHost)).toBe(true);
    expect(['localhost', '10.0.0.1', 'duncit.com/x', ''].some(isPublicHost)).toBe(false);
    expect([isLocalHost('localhost'), isLocalHost('duncit.com')]).toEqual([true, false]);
    expect(messagesOf(hosts(m, 5).safeParse('duncit.com\nlocalhost'))).toEqual(['hosts']);
  });

  it('knows the shape of a person id and how many may be picked', () => {
    expect([ASHA, 'z'.repeat(24), 'abc'].map(isPersonId)).toEqual([true, false, false]);
    expect(messagesOf(people(m, 1, 1).safeParse([]))).toEqual(['pick person']);
    expect(messagesOf(people(m, 0, 1).safeParse([ASHA, RAVI]))).toEqual(['count 1']);
    expect(messagesOf(people(m, 0, 2).safeParse(['Asha']))).toEqual(['pick person']);
  });
});

const submitted = vi.fn();

function Harness({ single, start = [] }: Readonly<{ single?: boolean; start?: string[] }>) {
  const { control, handleSubmit } = useForm<{ who: string[] }, unknown, { who: string[] }>({ defaultValues: { who: start } });
  return (
    <form onSubmit={handleSubmit(submitted)}>
      <PeopleField control={control} name="who" label="Who" hint="Pick" single={single} names={start.length > 0 ? { [ASHA]: 'Asha Rao' } : undefined} />
      <button type="submit">Send</button>
    </form>
  );
}

const send = async () => {
  fireEvent.click(screen.getByRole('button', { name: 'Send' }));
  await waitFor(() => expect(submitted).toHaveBeenCalled());
  return submitted.mock.calls[0][0].who as string[];
};

describe('the people field', () => {
  beforeEach(() => {
    resetOps();
    submitted.mockReset();
    ops.q.TechSimulatorAdminPeople = { data: { coworkers: [{ id: RAVI, name: 'Ravi Menon', email: 'ravi@duncit.com' }] } };
  });

  it('shows the names it was given, and adds the person who was picked', async () => {
    renderWithProviders(<Harness start={[ASHA]} />);
    expect(screen.getByText('Asha Rao')).toBeInTheDocument();
    const input = screen.getByRole('combobox', { name: 'Who' });
    fireEvent.change(input, { target: { value: 'ravi' } });
    fireEvent.click(await screen.findByText('ravi@duncit.com'));
    expect(await screen.findByText('Ravi Menon')).toBeInTheDocument();
    expect(await send()).toEqual([ASHA, RAVI]);
  });

  it('holds one person when it is for one', async () => {
    renderWithProviders(<Harness single start={[ASHA]} />);
    fireEvent.change(screen.getByRole('combobox', { name: 'Who' }), { target: { value: 'ravi' } });
    fireEvent.click(await screen.findByText('Ravi Menon'));
    expect(await send()).toEqual([RAVI]);
  });

  it('takes an id that was typed, trimmed', async () => {
    renderWithProviders(<Harness />);
    const input = screen.getByRole('combobox', { name: 'Who' });
    fireEvent.change(input, { target: { value: ` ${RAVI} ` } });
    fireEvent.keyDown(input, { key: 'Enter' });
    expect(await send()).toEqual([RAVI]);
  });

  it('offers nobody before there is enough to search for, or when the directory has no answer', async () => {
    renderWithProviders(<Harness />);
    const input = screen.getByRole('combobox', { name: 'Who' });
    fireEvent.change(input, { target: { value: 'r' } });
    await new Promise((resolve) => setTimeout(resolve, 350));
    expect(screen.queryByText('Ravi Menon')).not.toBeInTheDocument();
    ops.q.TechSimulatorAdminPeople = {};
    fireEvent.change(input, { target: { value: 'ravi' } });
    await new Promise((resolve) => setTimeout(resolve, 350));
    expect(screen.queryByText('Ravi Menon')).not.toBeInTheDocument();
  });
});
