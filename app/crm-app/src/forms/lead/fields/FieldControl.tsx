import { useWatch } from 'react-hook-form';

import { fieldInUse, type EditorField } from '@/features/leads/editor/fields';
import { ContactsEditor } from '../ContactsEditor';
import { FollowUpField } from '../FollowUpField';
import { CategoriesControl, SuperCategoryControl } from './CategoryControls';
import { DayControl } from './DayControl';
import { DynamicControl } from './DynamicControl';
import type { LeadFieldContext } from './fieldProps';
import { LinkedHostsControl } from './LinkedHostsControl';
import { ImageControl, MediaControl } from './MediaControls';
import { ServicesControl } from './ServicesControl';
import {
  AssigneeControl,
  ChoiceControl,
  LocationControl,
  TagsControl,
  TextControl,
  ToggleControl,
} from './SimpleControls';
import { SocialLinksControl } from './SocialLinksControl';

type Props = LeadFieldContext & { field: EditorField };

/** The control each kind of editor field is drawn with. */
function Control({ field, ...context }: Readonly<Props>) {
  switch (field.type) {
    case 'text':
    case 'multiline':
    case 'link':
    case 'int':
    case 'float':
      return <TextControl {...context} field={field} />;
    case 'choice':
    case 'multi':
      return <ChoiceControl {...context} field={field} />;
    case 'toggle':
      return <ToggleControl {...context} field={field} />;
    case 'date':
      return <DayControl control={context.control} field={field} />;
    case 'followUp':
      return <FollowUpField control={context.control} field={field} />;
    case 'tags':
      return <TagsControl {...context} field={field} />;
    case 'superCategory':
      return <SuperCategoryControl {...context} field={field} />;
    case 'categories':
      return <CategoriesControl {...context} field={field} />;
    case 'location':
      return <LocationControl {...context} field={field} />;
    case 'contacts':
      return <ContactsEditor control={context.control} />;
    case 'socialLinks':
      return <SocialLinksControl {...context} field={field} />;
    case 'services':
      return <ServicesControl {...context} field={field} />;
    case 'linkedHosts':
      return <LinkedHostsControl {...context} field={field} />;
    case 'image':
      return <ImageControl {...context} field={field} />;
    case 'media':
      return <MediaControl {...context} field={field} />;
    case 'dynamic':
      return <DynamicControl {...context} field={field} />;
    case 'assignee':
      return <AssigneeControl {...context} field={field} />;
  }
}

/** A field that is only there while a list holds a value (the other venue type). */
function ConditionalControl({ listName, ...props }: Readonly<Props & { listName: string }>) {
  const list = useWatch({ control: props.control, name: listName as never }) as unknown;
  if (!fieldInUse(props.field, { [listName]: list })) return null;
  return <Control {...props} />;
}

/** One field of the lead editor, drawn from its description in KIND_EDITORS. */
export function FieldControl(props: Readonly<Props>) {
  const { onlyWith } = props.field;
  if (onlyWith) return <ConditionalControl {...props} listName={onlyWith.field} />;
  return <Control {...props} />;
}
