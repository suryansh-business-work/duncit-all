import { useForm } from 'react-hook-form';
import { describe, expect, it } from 'vitest';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import PairField from '../../../../src/pages/uploads/upload-dialog/PairField';
import type { VideoFormOutput, VideoFormValues } from '../../../../src/pages/uploads/upload-dialog/video.types';
import { renderScreen, sentNamed, type SentOperation } from '../../helpers/render';

const option = (id: string, title: string, pair_key: string | null = null) => ({ __typename: 'Tutorial', id, title, pair_key });
const answer = {
  learningVideosTable: { __typename: 'LearningVideoTablePage', rows: [option('h1', 'Call basics (Hindi)', 'K1'), option('h2', 'Follow ups (Hindi)'), option('self', 'This one')] },
};

function Harness({ portal = 'crm', language = 'en', pairKey = '' }: Readonly<{ portal?: string; language?: VideoFormValues['language']; pairKey?: string }>) {
  const { control, watch } = useForm<VideoFormValues, unknown, VideoFormOutput>({ defaultValues: { pair_with: '', pair_key: pairKey } as VideoFormValues });
  return (
    <>
      <PairField control={control} portal={portal} language={language} videoId="self" />
      <output data-testid="value">{watch('pair_with')}</output>
    </>
  );
}

const mount = (ui: Parameters<typeof renderScreen>[0], sent: SentOperation[] = []) => renderScreen(ui, { LearningPairOptions: answer }, '/', sent);
const box = () => screen.getByRole('combobox', { name: 'Other-language video' });

describe('PairField', () => {
  it("offers the same console's videos in the other language, never the one being edited, and sends the pick", async () => {
    const sent: SentOperation[] = [];
    mount(<Harness />, sent);

    fireEvent.mouseDown(box());
    const list = await screen.findByRole('listbox');
    expect(within(list).getAllByRole('option').map((node) => node.textContent)).toEqual(['Call basics (Hindi)', 'Follow ups (Hindi)']);
    expect(sentNamed(sent, 'LearningPairOptions')[0]?.variables).toEqual({
      portal: 'crm',
      query: { search: null, page: 1, page_size: 20, filters: [{ field: 'language', op: 'eq', value: 'hi' }] },
    });

    fireEvent.click(within(list).getByRole('option', { name: 'Follow ups (Hindi)' }));
    expect(screen.getByTestId('value').textContent).toBe('h2');

    fireEvent.click(screen.getByTitle('Clear'));
    expect(screen.getByTestId('value').textContent).toBe('');
    fireEvent.blur(box());
  });

  it('searches the server for what is typed', async () => {
    const sent: SentOperation[] = [];
    mount(<Harness language="hi" />, sent);

    fireEvent.change(box(), { target: { value: 'follow' } });

    await waitFor(() =>
      expect(sentNamed(sent, 'LearningPairOptions').at(-1)?.variables).toMatchObject({ query: { search: 'follow', filters: [{ field: 'language', op: 'eq', value: 'en' }] } }),
    );
  });

  it('says which video this one is already paired with', async () => {
    mount(<Harness pairKey="K1" />);

    expect(await screen.findByText('Paired with Call basics (Hindi)')).toBeTruthy();
  });

  it('asks nothing until a console is chosen', async () => {
    const sent: SentOperation[] = [];
    mount(<Harness portal="" />, sent);

    expect(box()).toBeTruthy();
    expect(sentNamed(sent, 'LearningPairOptions')).toHaveLength(0);
  });

  it('drops a pick made for another language', async () => {
    function Switching() {
      const form = useForm<VideoFormValues, unknown, VideoFormOutput>({ defaultValues: { pair_with: '', pair_key: '', language: 'en' } as VideoFormValues });
      return (
        <>
          <PairField control={form.control} portal="crm" language={form.watch('language')} />
          <button type="button" onClick={() => form.setValue('language', 'hi')}>to Hindi</button>
          <output data-testid="value">{form.watch('pair_with')}</output>
        </>
      );
    }
    mount(<Switching />);

    fireEvent.mouseDown(box());
    fireEvent.click(await screen.findByRole('option', { name: 'Follow ups (Hindi)' }));
    expect(screen.getByTestId('value').textContent).toBe('h2');
    fireEvent.click(screen.getByRole('button', { name: 'to Hindi' }));

    await waitFor(() => expect(screen.getByTestId('value').textContent).toBe(''));
    expect((box() as HTMLInputElement).value).toBe('');
  });
});
