import { useCallback, useState } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { act, fireEvent, screen, waitFor } from '@testing-library/react';
import { patchOf, schemaOf, valuesOf } from '../../src/pages/app-web-simulator/editor/studio/inspector/fields';
import { audioFields, blurFields, clipFields, cueFields, imageFields, markerFields, textFields, zoomFields } from '../../src/pages/app-web-simulator/editor/studio/inspector/itemFields';
import { OUTPUT_FIELDS, brandFields } from '../../src/pages/app-web-simulator/editor/studio/inspector/settingFields';
import ItemForm from '../../src/pages/app-web-simulator/editor/studio/inspector/ItemForm';
import ItemPanel from '../../src/pages/app-web-simulator/editor/studio/inspector/ItemPanel';
import SidePanel, { type SideTab } from '../../src/pages/app-web-simulator/editor/studio/inspector/SidePanel';
import type { TimelineDraft } from '../../src/pages/app-web-simulator/editor/studio/draft/useTimelineDraft';
import { brandOf, outputOf, patchItem, type Selection } from '../../src/pages/app-web-simulator/editor/studio/edits';
import type { Timeline, TimelineText } from '../../src/pages/app-web-simulator/composition/timeline';
import { renderWithProviders } from '../testkit';
import { pick } from '../mocks/simulator.mock';
import { blur, clip, fullTimeline, image, mediaLengths as media, sound, text, timelineOf, zoom } from '../mocks/simulator-editor.mock';

const t = (key: string) => key;
const type = (label: string | RegExp, value: string) => fireEvent.change(screen.getByLabelText(label), { target: { value } });

describe('fields', () => {
  it('explain the settings whose label does not say what they do', () => {
    const hints = (fields: ReadonlyArray<{ name: string; hint?: string }>) =>
      Object.fromEntries(fields.flatMap(({ name, hint }) => (hint ? [[name, hint.replace('simulatorEditor.hint.', '')]] : [])));

    expect(hints(zoomFields(6000))).toEqual({ scale: 'scale', x: 'zoomX', y: 'zoomY' });
    expect(hints(blurFields(6000))).toEqual({ strength: 'strength' });
    expect(hints(imageFields(6000))).toEqual({ opacity: 'opacity' });
    expect(hints(audioFields(6000, 5000))).toEqual({ volume: 'volume' });
    expect(hints(brandFields(brandOf(timelineOf())))).toEqual({ watermark: 'watermark', touches: 'touches', captions: 'captions' });
    expect(hints(textFields(6000))).toEqual({});
  });

  it('reads every field of every kind of thing and writes nothing back when nothing changed', () => {
    const pairs = [
      [clipFields(8000, false), clip()],
      [clipFields(8000, true), clip({ crop: { x: 0.1, y: 0.2, width: 0.5, height: 0.5 } })],
      [textFields(6000), text()],
      [zoomFields(6000), zoom()],
      [blurFields(6000), blur()],
      [imageFields(6000), image()],
      [audioFields(6000, 5000), sound()],
      [cueFields(6000), { start_ms: 0, end_ms: 1000, text: 'Hi' }],
      [markerFields(6000), { at_ms: 1000, label: 'm' }],
      [brandFields(brandOf(timelineOf())), brandOf(timelineOf())],
      [OUTPUT_FIELDS, outputOf(timelineOf())],
    ] as unknown as [Parameters<typeof patchOf<object>>[0], object][];
    for (const [fields, item] of pairs) {
      const values = valuesOf(fields, item);
      expect(schemaOf(fields, t).safeParse(values).success).toBe(true);
      expect(patchOf(fields, item, values)).toBeNull();
    }
  });

  it.each([
    ['a clip', clipFields(8000, true), clip({ crop: { x: 0, y: 0, width: 1, height: 1 } }), { start: 1, end: 3, speed: 2, volume: 50, fit: 'COVER', frame: 'PHONE', transition: 'FADE', transition_length: 0.6, crop_x: 10, crop_y: 20, crop_width: 50, crop_height: 40 }, { start_ms: 1000, end_ms: 3000, speed: 2, volume: 0.5, fit: 'COVER', frame: 'PHONE', transition: 'FADE', transition_ms: 600, crop: { x: 0.1, y: 0.2, width: 0.5, height: 0.4 } }],
    ['a text', textFields(6000), text(), { text: 'New', style: 'TITLE', position: 'TOP', animation: 'POP', start: 0, end: 5 }, { text: 'New', style: 'TITLE', position: 'TOP', animation: 'POP', start_ms: 0, end_ms: 5000 }],
    ['a zoom', zoomFields(6000), zoom(), { scale: 3, x: 10, y: 90 }, { scale: 3, x: 0.1, y: 0.9 }],
    ['a blur', blurFields(6000), blur(), { strength: 40, x: 30, y: 40, width: 20, height: 30 }, { strength: 40, x: 0.3, y: 0.4, width: 0.2, height: 0.3 }],
    ['a picture', imageFields(6000), image(), { width: 50, opacity: 100 }, { width: 0.5, opacity: 1 }],
    ['a sound', audioFields(6000, 0), sound(), { volume: 30, start_ms: 0, duration_ms: 2, offset_ms: 1, fade_in_ms: 0.5, fade_out_ms: 1 }, { volume: 0.3, start_ms: 0, duration_ms: 2000, offset_ms: 1000, fade_in_ms: 500, fade_out_ms: 1000 }],
    ['a caption', cueFields(6000), { start_ms: 0, end_ms: 1000, text: 'Hi' }, { text: 'Hello' }, { text: 'Hello' }],
    ['a marker', markerFields(6000), { at_ms: 0, label: 'm' }, { label: 'Start', at: 2 }, { label: 'Start', at_ms: 2000 }],
    ['the brand', brandFields({ intro: true, outro: true, touches: true, captions: true }), { ...brandOf(timelineOf()), intro: true, outro: true, touches: true, captions: true }, { color: '#00AA55', watermark: true, intro: false, intro_title: 'A', intro_subtitle: 'B', intro_ms: 3, outro: false, outro_title: 'C', outro_subtitle: 'D', outro_ms: 4, touches: false, touches_color: '#FFFFFF', captions: false, captions_style: 'PLAIN' }, { color: '#00AA55', watermark: true, intro: false, intro_title: 'A', intro_subtitle: 'B', intro_ms: 3000, outro: false, outro_title: 'C', outro_subtitle: 'D', outro_ms: 4000, touches: false, touches_color: '#FFFFFF', captions: false, captions_style: 'PLAIN' }],
    ['the size', OUTPUT_FIELDS, outputOf(timelineOf()), { preset: '720P', aspect: '1:1', width: 500, height: 600, fps: '60', background: '#FFFFFF' }, { preset: '720P', aspect: '1:1', width: 500, height: 600, fps: '60', background: '#FFFFFF' }],
  ])('writes %s in its own units', (_name, fields, item, values, patch) => {
    const typed = fields as unknown as Parameters<typeof patchOf<object>>[0];
    expect(patchOf(typed, item, { ...valuesOf(typed, item), ...values })).toEqual(patch);
  });

  it('gives a transition a length of its own when it had none, and turns a crop on and off', () => {
    const fields = clipFields(8000, false);
    const values = valuesOf(fields, clip());
    expect(patchOf(fields, clip(), { ...values, transition: 'SLIDE' })).toEqual({ transition: 'SLIDE', transition_ms: 400 });
    expect(patchOf(fields, clip({ transition_ms: 700 }), { ...valuesOf(fields, clip({ transition_ms: 700 })), transition: 'SLIDE' })).toEqual({ transition: 'SLIDE', transition_ms: 700 });
    expect(patchOf(fields, clip(), { ...values, cropped: true })).toEqual({ crop: { x: 0, y: 0, width: 1, height: 1 } });
    const cropped = clip({ crop: { x: 0, y: 0, width: 1, height: 1 } });
    expect(patchOf(fields, cropped, { ...valuesOf(fields, cropped), cropped: false })).toEqual({ crop: null });
    const [cropLeft] = clipFields(8000, true).slice(-4);
    expect(cropLeft.read(clip())).toBe(0);
    expect(cropLeft.write(10, clip())).toEqual({ crop: { x: 0.1, y: 0, width: 1, height: 1 } });
  });

  it('offers a card’s, the presses’ and the captions’ own settings only while they are on', () => {
    const names = brandFields({ intro: false, outro: false, touches: false, captions: false }).map((field) => field.name);
    expect(names).toEqual(['color', 'intro_title', 'watermark', 'intro', 'outro', 'touches', 'captions']);
  });

  it('refuses what cannot be: an empty number, one out of range, no words, too many, and not a colour', () => {
    const wrong = (fields: readonly unknown[], item: object, values: object) => {
      const typed = fields as Parameters<typeof patchOf<object>>[0];
      return schemaOf(typed, t).safeParse({ ...valuesOf(typed, item), ...values }).error?.issues.map((issue) => issue.message) ?? [];
    };
    expect(wrong(textFields(6000), text(), { start: '' })).toEqual(['simulatorEditor.form.range']);
    expect(wrong(textFields(6000), text(), { end: 99 })).toEqual(['simulatorEditor.form.range']);
    expect(wrong(textFields(6000), text(), { end: 0 })).toEqual(['simulatorEditor.form.range']);
    expect(wrong(textFields(6000), text(), { text: '  ' })).toEqual(['simulatorEditor.form.required']);
    expect(wrong(textFields(6000), text(), { text: 'x'.repeat(221) })).toEqual(['simulatorEditor.form.tooLong']);
    expect(wrong(textFields(6000), text(), { style: 'NOPE' })).toHaveLength(1);
    expect(wrong(OUTPUT_FIELDS, outputOf(timelineOf()), { background: '#FFF' })).toEqual(['simulatorEditor.form.color']);
    expect(wrong(OUTPUT_FIELDS, outputOf(timelineOf()), { background: 'notahex' })).toEqual(['simulatorEditor.form.color']);
  });
});

const FIELDS = textFields(6000);

/** A form over a text that other things change too. */
function Host({ onPatch }: Readonly<{ onPatch: (patch: Partial<TimelineText>) => void }>) {
  const [item, setItem] = useState(text());
  const onChange = useCallback(
    (patch: Partial<TimelineText>) => {
      onPatch(patch);
      setItem((current) => ({ ...current, ...patch }));
    },
    [onPatch],
  );
  return (
    <>
      <ItemForm fields={FIELDS} item={item} onChange={onChange} />
      <button type="button" onClick={() => setItem((current) => ({ ...current, start_ms: 2500, end_ms: 4000 }))}>drag</button>
      <button type="button" onClick={() => setItem((current) => ({ ...current }))}>same again</button>
    </>
  );
}

describe('a form with no Save button', () => {
  it('writes each valid change, only of what changed', async () => {
    const onPatch = vi.fn();
    renderWithProviders(<Host onPatch={onPatch} />);
    type('Words', 'Open it');
    await waitFor(() => expect(onPatch).toHaveBeenLastCalledWith({ text: 'Open it' }));
    await pick('Style', 'Callout');
    await waitFor(() => expect(onPatch).toHaveBeenLastCalledWith({ style: 'CALLOUT' }));
    expect(onPatch).toHaveBeenCalledTimes(2);
  });

  it('says what is wrong and writes nothing until it is right', async () => {
    const onPatch = vi.fn();
    renderWithProviders(<Host onPatch={onPatch} />);
    type('End (seconds)', '');
    expect(await screen.findByText('Enter a number from 0.1 to 6.')).toBeInTheDocument();
    expect(onPatch).not.toHaveBeenCalled();
    // Its own thing has not changed: what is half typed stays.
    fireEvent.click(screen.getByRole('button', { name: 'same again' }));
    expect(screen.getByLabelText('End (seconds)')).toHaveValue(null);
    type('End (seconds)', '4.5');
    await waitFor(() => expect(onPatch).toHaveBeenCalledWith({ end_ms: 4500 }));
  });

  it('never rewrites a field under the person typing, and follows a drag', async () => {
    const onPatch = vi.fn();
    renderWithProviders(<Host onPatch={onPatch} />);
    type('Words', 'Open it ');
    await waitFor(() => expect(onPatch).toHaveBeenCalled());
    expect(screen.getByLabelText('Words')).toHaveValue('Open it ');
    fireEvent.click(screen.getByRole('button', { name: 'drag' }));
    await waitFor(() => expect(screen.getByLabelText('Start (seconds)')).toHaveValue(2.5));
    expect(screen.getByLabelText('Words')).toHaveValue('Open it');
  });

  it('does not leave the page when Enter is pressed', () => {
    renderWithProviders(<Host onPatch={vi.fn()} />);
    expect(fireEvent.submit(screen.getByTestId('simulator-item-form'))).toBe(false);
  });
});

function PanelHost({ first, start }: Readonly<{ first: Timeline; start: Selection | null }>) {
  const [timeline, setTimeline] = useState(first);
  const onPatch = useCallback((selection: Selection, patch: object) => setTimeline((current) => patchItem(current, media, selection, patch)), []);
  return (
    <>
      <ItemPanel timeline={timeline} media={media} selection={start} onPatch={onPatch} />
      <output data-testid="timeline">{JSON.stringify(timeline)}</output>
    </>
  );
}

const shown = () => JSON.parse(screen.getByTestId('timeline').textContent ?? '{}') as Timeline;

describe('the settings of what is selected', () => {
  it('asks for something to be selected', () => {
    renderWithProviders(<PanelHost first={fullTimeline()} start={null} />);
    expect(screen.getByText('Nothing is selected')).toBeInTheDocument();
  });

  it.each([
    ['clip', 'c1', 'Volume (%)'],
    ['audio', 'a1', 'Fade in (seconds)'],
    ['text', 't1', 'Words'],
    ['zoom', 'z1', 'Zoom (times)'],
    ['blur', 'b1', 'Blur strength'],
    ['image', 'i1', 'Opacity (%)'],
    ['caption', '0', 'Words'],
    ['marker', '0', 'Label'],
  ] as const)('shows those of a %s, and none once it is gone', (kind, id, label) => {
    renderWithProviders(<PanelHost first={fullTimeline()} start={{ kind, id }} />);
    expect(screen.getByLabelText(label)).toBeInTheDocument();
  });

  it.each(['clip', 'audio', 'text', 'marker'] as const)('shows nothing for a %s that is gone', (kind) => {
    renderWithProviders(<PanelHost first={fullTimeline()} start={{ kind, id: '99' }} />);
    expect(screen.queryByTestId('simulator-item-form')).not.toBeInTheDocument();
  });

  it('shows the crop only while a clip is cropped', async () => {
    renderWithProviders(<PanelHost first={timelineOf()} start={{ kind: 'clip', id: 'c1' }} />);
    expect(screen.queryByLabelText('Crop width (%)')).not.toBeInTheDocument();
    expect(screen.getByText('Where in the recording this clip begins.')).toBeInTheDocument();
    expect(screen.getByText('Where in the recording this clip ends.')).toBeInTheDocument();
    expect(screen.getByText('100 keeps the recorded level. Higher is louder.')).toBeInTheDocument();
    expect(screen.getByText('Shows only part of the recorded picture.')).toBeInTheDocument();
    fireEvent.click(screen.getByLabelText('Crop'));
    expect(await screen.findByLabelText('Crop width (%)')).toHaveValue(100);
    type('Crop width (%)', '40');
    await waitFor(() => expect(shown().clips[0].crop).toEqual({ x: 0, y: 0, width: 0.4, height: 1 }));
  });

  it('takes the length of a clip from its recording, or from itself when that is gone', async () => {
    renderWithProviders(<PanelHost first={timelineOf()} start={{ kind: 'clip', id: 'c1' }} />);
    type('End (seconds)', '7');
    await waitFor(() => expect(shown().clips[0].end_ms).toBe(7000));
  });

  it('keeps a clip of a recording that is gone as it is', async () => {
    renderWithProviders(<PanelHost first={timelineOf({ clips: [clip({ recording_id: 'gone' })] })} start={{ kind: 'clip', id: 'c1' }} />);
    type('End (seconds)', '7');
    expect(await screen.findByText('Enter a number from 0.1 to 4.')).toBeInTheDocument();
  });

  it('treats a sound that is gone as one of unknown length', () => {
    renderWithProviders(<PanelHost first={timelineOf({ audio: [sound({ asset_id: 'gone' })] })} start={{ kind: 'audio', id: 'a1' }} />);
    expect(screen.getByLabelText('Length (seconds)')).toHaveValue(3);
  });
});

function SideHost({ tab, selection = null }: Readonly<{ tab: SideTab; selection?: Selection | null }>) {
  const [timeline, setTimeline] = useState(fullTimeline());
  const [value, onChange] = useState(tab);
  const apply = useCallback((change: (current: Timeline) => Timeline) => setTimeline(change), []);
  const draft = { timeline, apply } as unknown as TimelineDraft;
  const items = [{ value: 'item' as const, label: 'Selected' }, { value: 'brand' as const, label: 'Brand' }, { value: 'output' as const, label: 'Size' }];
  return (
    <>
      <SidePanel tabs={{ items, value, onChange }} draft={draft} media={media} selection={selection} />
      <output data-testid="timeline">{JSON.stringify(timeline)}</output>
    </>
  );
}

describe('the side panel', () => {
  it('writes the selected thing’s settings onto the timeline', async () => {
    renderWithProviders(<SideHost tab="item" selection={{ kind: 'text', id: 't1' }} />);
    type('Words', 'Tap here');
    await waitFor(() => expect(shown().texts[0].text).toBe('Tap here'));
  });

  it('turns an intro on, then shows its own settings', async () => {
    renderWithProviders(<SideHost tab="brand" />);
    expect(screen.queryByLabelText('Intro subtitle')).not.toBeInTheDocument();
    fireEvent.click(screen.getByLabelText('Show an intro'));
    expect(await screen.findByLabelText('Intro subtitle')).toBeInTheDocument();
    type('Intro subtitle', 'How to sign in');
    await waitFor(() => expect(shown().brand.intro).toMatchObject({ enabled: true, subtitle: 'How to sign in' }));
    type('Brand colour', '#00aa55');
    await waitFor(() => expect(shown().brand.color).toBe('#00aa55'));
  });

  it('changes the size by its shape', async () => {
    renderWithProviders(<SideHost tab="output" />);
    await pick('Shape', 'Landscape (16:9)');
    await waitFor(() => expect(shown()).toMatchObject({ width: 1920, height: 1080 }));
    await waitFor(() => expect(screen.getByLabelText('Width (pixels)')).toHaveValue(1920));
  });

  it('moves between its tabs', async () => {
    renderWithProviders(<SideHost tab="item" />);
    act(() => fireEvent.click(screen.getByRole('tab', { name: 'Size' })));
    expect(await screen.findByLabelText('Width (pixels)')).toBeInTheDocument();
  });
});
