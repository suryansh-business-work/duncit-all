import type { ReactNode } from 'react';
import { describe, expect, it } from 'vitest';
import { useForm, type Control } from 'react-hook-form';
import { fireEvent, render, screen } from '@testing-library/react';
import ChaptersField from '../../../../src/pages/uploads/upload-dialog/ChaptersField';
import DetailsFields from '../../../../src/pages/uploads/upload-dialog/DetailsFields';
import FilingFields from '../../../../src/pages/uploads/upload-dialog/FilingFields';
import { blankVideoValues, type VideoFormOutput, type VideoFormValues } from '../../../../src/pages/uploads/upload-dialog/video.types';
import { cssFrom } from '../../helpers/css';

type VideoControl = Control<VideoFormValues, unknown, VideoFormOutput>;

/** Holds the form the fields write to, and prints what it holds. */
function Harness({ values, children }: Readonly<{ values?: Partial<VideoFormValues>; children: (control: VideoControl) => ReactNode }>) {
  const { control, watch } = useForm<VideoFormValues, unknown, VideoFormOutput>({ defaultValues: { ...blankVideoValues(), ...values } });
  return (
    <>
      <form>{children(control)}</form>
      <output data-testid="values">{JSON.stringify(watch())}</output>
    </>
  );
}
const held = () => JSON.parse(screen.getByTestId('values').textContent ?? '{}') as VideoFormValues;
const choose = (label: string | RegExp, option: string) => {
  fireEvent.mouseDown(screen.getByRole('combobox', { name: label }));
  fireEvent.click(screen.getByRole('option', { name: option }));
};

describe('DetailsFields', () => {
  it('writes the title, description and pair code the person types', () => {
    render(<Harness>{(control) => <DetailsFields control={control} />}</Harness>);
    fireEvent.change(screen.getByRole('textbox', { name: /^Title/ }), { target: { value: 'CRM basics' } });
    fireEvent.change(screen.getByRole('textbox', { name: 'Description' }), { target: { value: 'Start here' } });
    fireEvent.change(screen.getByRole('textbox', { name: 'Pair code' }), { target: { value: 'CRM-001' } });
    expect(held()).toMatchObject({ title: 'CRM basics', description: 'Start here', pair_key: 'CRM-001' });
    expect(screen.getByText(/The same code on the English and the Hindi recording/)).toBeInTheDocument();
  });

  it('offers English and Hindi, and Draft and Published', () => {
    render(<Harness>{(control) => <DetailsFields control={control} />}</Harness>);
    expect(screen.getByRole('combobox', { name: 'Language' })).toHaveTextContent('English');
    expect(screen.getByRole('combobox', { name: 'Status' })).toHaveTextContent('Draft');
    choose('Language', 'Hindi');
    choose('Status', 'Published');
    expect(held()).toMatchObject({ language: 'hi', status: 'PUBLISHED' });
  });
});

describe('FilingFields', () => {
  it('offers every console a video can be filed under and files it under the one chosen', () => {
    render(<Harness>{(control) => <FilingFields control={control} playlists={[]} />}</Harness>);
    fireEvent.mouseDown(screen.getByRole('combobox', { name: /^Console/ }));
    expect(screen.getAllByRole('option').map((option) => option.textContent)).toEqual(['CRM', 'Finance', 'Support', 'Marketing', 'Onboarding', 'Admin', 'Partners']);
    fireEvent.click(screen.getByRole('option', { name: 'Support' }));
    expect(held().portal).toBe('support');
  });

  it('suggests the playlists the console already has', () => {
    render(<Harness>{(control) => <FilingFields control={control} playlists={['Basics', 'Advanced']} />}</Harness>);
    fireEvent.keyDown(screen.getByRole('combobox', { name: 'Playlist' }), { key: 'ArrowDown' });
    expect(screen.getAllByRole('option').map((option) => option.textContent)).toEqual(['Basics', 'Advanced']);
    fireEvent.click(screen.getByRole('option', { name: 'Advanced' }));
    expect(held().playlist).toBe('Advanced');
  });

  it('takes a new playlist name typed in', () => {
    render(<Harness>{(control) => <FilingFields control={control} playlists={['Basics']} />}</Harness>);
    fireEvent.change(screen.getByRole('combobox', { name: 'Playlist' }), { target: { value: 'Week one' } });
    expect(held().playlist).toBe('Week one');
    expect(screen.getByText('Pick a playlist, or type a new one.')).toBeInTheDocument();
  });

  it('shows an empty playlist box when the form holds no playlist', () => {
    render(<Harness values={{ playlist: undefined }}>{(control) => <FilingFields control={control} playlists={['Basics']} />}</Harness>);
    expect(screen.getByRole('combobox', { name: 'Playlist' })).toHaveValue('');
    expect(screen.getByText('Pick a playlist, or type a new one.')).toBeInTheDocument();
  });

  it('starts from the console and playlist it was opened with, and takes the order', () => {
    render(<Harness values={{ portal: 'finance', playlist: 'Close' }}>{(control) => <FilingFields control={control} playlists={['Close']} />}</Harness>);
    expect(screen.getByRole('combobox', { name: /^Console/ })).toHaveTextContent('Finance');
    expect(screen.getByRole('combobox', { name: 'Playlist' })).toHaveValue('Close');
    fireEvent.change(screen.getByRole('spinbutton', { name: 'Order' }), { target: { value: '5' } });
    expect(screen.getByRole('spinbutton', { name: 'Order' })).toHaveValue(5);
    expect(screen.getByText('A smaller number plays first.')).toBeInTheDocument();
  });
});

describe('ChaptersField', () => {
  const mount = (chapters: VideoFormValues['chapters'] = []) => render(<Harness values={{ chapters }}>{(control) => <ChaptersField control={control} />}</Harness>);

  it('starts with none, says how many are allowed, and adds the first at zero', () => {
    mount();
    expect(screen.getByText('Up to 30 chapters, in order.')).toBeInTheDocument();
    expect(screen.queryByTestId('chapter-row-0')).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Add chapter' }));
    expect(held().chapters).toEqual([{ start_sec: 0, title: '' }]);
    expect(screen.getByTestId('chapter-row-0')).toBeInTheDocument();
  });

  it('starts the next chapter one second after the last one', () => {
    mount([{ start_sec: 40, title: 'Intro' }]);
    fireEvent.click(screen.getByRole('button', { name: 'Add chapter' }));
    expect(held().chapters.map((chapter) => chapter.start_sec)).toEqual([40, 41]);
  });

  it('writes the start and the title, and shows a cleared start as empty', () => {
    mount([{ start_sec: 5, title: '' }]);
    fireEvent.change(screen.getByRole('spinbutton', { name: 'Starts at (seconds)' }), { target: { value: '30' } });
    fireEvent.change(screen.getByRole('textbox', { name: 'Chapter title' }), { target: { value: 'Setup' } });
    expect(held().chapters).toEqual([{ start_sec: 30, title: 'Setup' }]);
    fireEvent.change(screen.getByRole('spinbutton', { name: 'Starts at (seconds)' }), { target: { value: '' } });
    expect(screen.getByRole('spinbutton', { name: 'Starts at (seconds)' })).toHaveValue(null);
  });

  it('removes the chapter whose button is pressed', () => {
    mount([
      { start_sec: 0, title: 'One' },
      { start_sec: 10, title: 'Two' },
    ]);
    fireEvent.click(screen.getByRole('button', { name: 'Remove chapter 1' }));
    expect(held().chapters).toEqual([{ start_sec: 10, title: 'Two' }]);
  });

  it('gives the start box its own width only from tablets up, where the row is side by side', () => {
    mount([{ start_sec: 0, title: 'One' }]);
    const box = screen.getByRole('spinbutton', { name: 'Starts at (seconds)' }).closest('.MuiFormControl-root') as Element;
    expect(cssFrom(box, 600)).toContain('width:160px');
    expect(cssFrom(box, 0)).not.toContain('width:160px');
  });

  it('stops adding at the limit', () => {
    mount(Array.from({ length: 30 }, (_, index) => ({ start_sec: index, title: `C${index}` })));
    expect(screen.getByRole('button', { name: 'Add chapter' })).toBeDisabled();
  });
});
