import {
  activeSectionId,
  bookingCopy,
  EMPTY_DETAILS,
  groupSlotsByDay,
  initialFlow,
  isReadToEnd,
  isSlotFree,
  missingScope,
  previousStep,
  progressIndex,
  progressPosition,
  progressSteps,
  sortCategories,
  visibleDay,
  type CategoryOption,
  type CategoryScope,
  type MeetingKind,
  type MeetingSlot,
} from '@duncit/earn-meeting';
import { EARN_ROLES_BUNDLE, createTranslator, flattenCatalogue } from '@duncit/i18n';
import { defineDemo, defineDemos } from '../types';

/** The real booking copy, so every sentence below is the one a visitor reads. */
const { t } = createTranslator({ locale: 'en-IN', fallback: flattenCatalogue(EARN_ROLES_BUNDLE) });
const copy = bookingCopy(t);

interface StepsMock {
  kind: MeetingKind;
  create_account: boolean;
  has_account: boolean;
}

interface PickerMock {
  categories: CategoryOption[];
  scope: CategoryScope;
  sub_category_count: number;
  slots: MeetingSlot[];
  chosen_day: string | null;
  picked_start_at: string;
}

interface ReadingMock {
  sections: { id: string; top: number }[];
  scrollTop: number;
  clientHeight: number;
  scrollHeight: number;
}

export default defineDemos('earn-meeting', [
  defineDemo<StepsMock>({
    id: 'steps',
    title: 'Which steps a venue owner walks through',
    note: "Set kind to 'FREELANCER' and the category step disappears. Set create_account false and the WhatsApp step goes too.",
    mock: { kind: 'VENUE', create_account: true, has_account: false },
    compute: (mock) => {
      const flow = {
        ...initialFlow(),
        hasAccount: mock.has_account,
        details: { ...EMPTY_DETAILS, name: 'Riya Sharma', email: 'riya@cafe-mocha.in', phone_number: '9876543210', create_account: mock.create_account },
      };
      const steps = progressSteps(mock.kind, flow);
      const { position, total, label } = progressPosition(steps, progressIndex(steps, 'details'), copy);
      return { Steps: steps, 'Back from details goes to': previousStep(mock.kind, flow, 'details'), 'Progress bar on details': `${position} / ${total} · ${label}` };
    },
  }),

  defineDemo<PickerMock>({
    id: 'pickers',
    title: 'Category and slot rules the step pickers share',
    note: 'Clear scope.category_id to see the sentence the step shows. Mark the picked slot unavailable and it no longer counts as free.',
    mock: {
      categories: [
        { id: 'sup-food', name: 'Food & Drinks', is_active: true, sort_order: 2 },
        { id: 'sup-sports', name: 'Sports', is_active: true, sort_order: 1 },
        { id: 'sup-old', name: 'Retired', is_active: false, sort_order: 0 },
      ],
      scope: { super_category_id: 'sup-food', category_id: 'cat-cafe', sub_category_id: '' },
      sub_category_count: 3,
      slots: [
        { start_at: '2026-12-09T05:30:00.000Z', end_at: '2026-12-09T06:00:00.000Z', available: true },
        { start_at: '2026-12-09T06:00:00.000Z', end_at: '2026-12-09T06:30:00.000Z', available: false },
        { start_at: '2026-12-10T09:00:00.000Z', end_at: '2026-12-10T09:30:00.000Z', available: true },
      ],
      chosen_day: null,
      picked_start_at: '2026-12-09T05:30:00.000Z',
    },
    compute: (mock) => {
      const days = groupSlotsByDay(mock.slots, 'en-IN');
      return {
        'Category order': sortCategories(mock.categories).map((c) => c.name),
        'Still missing': missingScope(mock.scope, 1, mock.sub_category_count, copy),
        'Day shown': visibleDay(days, mock.chosen_day)?.label ?? null,
        'Picked slot free': isSlotFree(days, mock.picked_start_at),
      };
    },
  }),

  defineDemo<ReadingMock>({
    id: 'reading',
    title: 'When Accept unlocks in the policy drawer',
    note: 'Raise scrollTop to 1400 and Accept unlocks; the side list follows the policy in view.',
    mock: {
      sections: [
        { id: 'terms', top: 0 },
        { id: 'privacy', top: 900 },
      ],
      scrollTop: 950,
      clientHeight: 600,
      scrollHeight: 2000,
    },
    compute: (mock) => ({
      'Policy in view': activeSectionId(mock.sections, mock),
      'Accept unlocked': isReadToEnd(mock),
    }),
  }),
]);
