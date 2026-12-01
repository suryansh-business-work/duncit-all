import { useCallback, useMemo, type ReactNode } from 'react';
import { EmptyState } from '@duncit/ui';
import { useTranslation } from '@duncit/app-settings';
import { contentLength, type Timeline } from '../../../composition/timeline';
import type { Media, Selection } from '../edits';
import type { Field } from './fields';
import ItemForm from './ItemForm';
import { audioFields, blurFields, clipFields, cueFields, imageFields, markerFields, textFields, zoomFields } from './itemFields';

interface Props {
  timeline: Timeline;
  media: Media;
  selection: Selection | null;
  onPatch: (selection: Selection, patch: object) => void;
}

type PanelProps = Readonly<Omit<Props, 'selection'> & { selection: Selection }>;

interface FormProps<I> {
  selection: Selection;
  item: I;
  fields: readonly Field<I>[];
  onPatch: Props['onPatch'];
}

function SelectedForm<I>({ selection, item, fields, onPatch }: Readonly<FormProps<I>>) {
  const { kind, id } = selection;
  const onChange = useCallback((patch: Partial<I>) => onPatch({ kind, id }, patch), [id, kind, onPatch]);
  return <ItemForm fields={fields} item={item} onChange={onChange} />;
}

function ClipForm({ timeline, media, selection, onPatch }: PanelProps) {
  const item = timeline.clips.find((clip) => clip.id === selection.id);
  const whole = media.recordings.get(item?.recording_id ?? '') ?? item?.end_ms ?? 0;
  const cropped = Boolean(item?.crop);
  const fields = useMemo(() => clipFields(whole, cropped), [cropped, whole]);
  return item ? <SelectedForm selection={selection} item={item} fields={fields} onPatch={onPatch} /> : null;
}

function AudioForm({ timeline, media, selection, onPatch }: PanelProps) {
  const item = timeline.audio.find((sound) => sound.id === selection.id);
  const whole = media.assets.get(item?.asset_id ?? '') ?? 0;
  const length = contentLength(timeline);
  const fields = useMemo(() => audioFields(length, whole), [length, whole]);
  return item ? <SelectedForm selection={selection} item={item} fields={fields} onPatch={onPatch} /> : null;
}

interface RowFormProps<I> {
  timeline: Timeline;
  selection: Selection;
  item: I | undefined;
  fieldsFor: (lengthMs: number) => readonly Field<I>[];
  onPatch: Props['onPatch'];
}

/** Anything whose settings depend only on how long the content is. */
function RowForm<I>({ timeline, selection, item, fieldsFor, onPatch }: Readonly<RowFormProps<I>>) {
  const length = contentLength(timeline);
  const fields = useMemo(() => fieldsFor(length), [fieldsFor, length]);
  return item ? <SelectedForm selection={selection} item={item} fields={fields} onPatch={onPatch} /> : null;
}

function formFor(props: PanelProps): ReactNode {
  const { timeline, selection, onPatch } = props;
  const { kind, id } = selection;
  const row = { timeline, selection, onPatch };
  const mine = (entry: { id: string }) => entry.id === id;
  switch (kind) {
    case 'clip':
      return <ClipForm {...props} />;
    case 'audio':
      return <AudioForm {...props} />;
    case 'text':
      return <RowForm {...row} item={timeline.texts.find(mine)} fieldsFor={textFields} />;
    case 'zoom':
      return <RowForm {...row} item={timeline.zooms.find(mine)} fieldsFor={zoomFields} />;
    case 'blur':
      return <RowForm {...row} item={timeline.blurs.find(mine)} fieldsFor={blurFields} />;
    case 'image':
      return <RowForm {...row} item={timeline.images.find(mine)} fieldsFor={imageFields} />;
    case 'caption':
      return <RowForm {...row} item={timeline.captions.cues.at(Number(id))} fieldsFor={cueFields} />;
    default:
      return <RowForm {...row} item={timeline.markers.at(Number(id))} fieldsFor={markerFields} />;
  }
}

/** The settings of what is selected on the timeline. A different thing is a different form. */
export default function ItemPanel({ timeline, media, selection, onPatch }: Readonly<Props>) {
  const { t } = useTranslation();
  if (!selection) return <EmptyState compact title={t('simulatorEditor.inspector.nothingTitle')} body={t('simulatorEditor.inspector.nothingBody')} />;
  return <div key={`${selection.kind}:${selection.id}`}>{formFor({ timeline, media, selection, onPatch })}</div>;
}
