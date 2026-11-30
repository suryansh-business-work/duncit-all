import { CrmDynamicFieldModel } from '@modules/crm/crm/crm.model';
import { CRM_LEAD_ENTITY_TYPES, DYNAMIC_FIELD_FLAG, type CrmLeadEntityType } from '@modules/crm/crm/crm.constants';
import { CUSTOM_PREFIX, type FieldDef } from './crmAudience.fields';
import type { FieldKind, FieldOption } from './crmAudience.types';

/** The custom fields CRM › Settings defines, as audience fields. */
export interface CustomFieldDef extends FieldDef {
  label: string;
  choices: FieldOption[];
}

interface StoredField {
  name: string;
  label: string;
  kind: string;
  options?: unknown[] | null;
  [flag: string]: unknown;
}

const KIND: Readonly<Record<string, FieldKind>> = {
  text: 'TEXT',
  textarea: 'TEXT',
  number: 'NUMBER',
  boolean: 'BOOLEAN',
  select: 'ENUM',
};

/** Legacy rows stored plain strings; newer ones store { value, label }. */
function toOption(raw: unknown): FieldOption | null {
  if (typeof raw === 'string') return raw ? { value: raw, label: raw } : null;
  const option = raw as { value?: unknown; label?: unknown } | null;
  if (typeof option?.value !== 'string' || !option.value) return null;
  return { value: option.value, label: typeof option.label === 'string' && option.label ? option.label : option.value };
}

/** A name that is safe as one segment of a Mongo path. */
const safeName = (name: string): boolean => Boolean(name) && !name.includes('.') && !name.startsWith('$');

export async function customFields(): Promise<CustomFieldDef[]> {
  const rows = await CrmDynamicFieldModel.find({ is_active: true }).sort({ sort_order: 1, name: 1 }).lean<StoredField[]>();
  return rows.flatMap((row) => {
    const kind = KIND[row.kind];
    const lead_types = CRM_LEAD_ENTITY_TYPES.filter((type: CrmLeadEntityType) => row[DYNAMIC_FIELD_FLAG[type]] === true);
    if (!kind || !safeName(row.name) || lead_types.length === 0) return [];
    return [
      {
        key: `${CUSTOM_PREFIX}${row.name}`,
        group: 'CUSTOM' as const,
        kind,
        path: `dynamic_values.${row.name}`,
        lead_types,
        label: row.label,
        choices: (row.options ?? []).map(toOption).filter((option): option is FieldOption => option !== null),
      },
    ];
  });
}
