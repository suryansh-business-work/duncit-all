import type { ReactNode } from 'react';
import { Stack } from '@mui/material';
import BadgeIcon from '@mui/icons-material/Badge';
import NotesIcon from '@mui/icons-material/Notes';
import InterestsIcon from '@mui/icons-material/Interests';
import ViewQuiltIcon from '@mui/icons-material/ViewQuilt';
import CardGiftcardIcon from '@mui/icons-material/CardGiftcard';
import CollectionsIcon from '@mui/icons-material/Collections';
import GroupsIcon from '@mui/icons-material/Groups';
import EmojiEventsIcon from '@mui/icons-material/EmojiEvents';
import { tabPanelProps } from '@duncit/tabs';
import { useTranslation } from '@duncit/shell';
import type { CategoryFieldErrors } from '../category/category.validation';
import type { FormState } from '../queries';
import IconLayoutSection from '../IconLayoutSection';
import GiftCardArtworkSection from '../GiftCardArtworkSection';
import CategoryChallengeTools from '../CategoryChallengeTools';
import CoHostSection from './CoHostSection';
import FormSection from './FormSection';
import IconFields from './IconFields';
import { BasicsFields, DescriptionField, GalleryField, type FieldsProps } from './GeneralFields';
import { CATEGORY_TABS_ID } from './CategoryFormTabs';
import { sectionsFor, type SectionId, type TabId } from './formLayout';
import type { DialogState } from './constants';

interface RenderProps extends FieldsProps {
  dialog: DialogState;
  setDialog: (d: DialogState | null) => void;
  onFormChange: (form: FormState) => void;
}

interface SectionView {
  titleKey: string;
  hintKey: string;
  icon: ReactNode;
  render: (p: RenderProps) => ReactNode;
}

const VIEWS: Record<SectionId, SectionView> = {
  basics: {
    titleKey: 'admin.categories.form.basics',
    hintKey: 'admin.categories.form.basicsHint',
    icon: <BadgeIcon />,
    render: (p) => <BasicsFields {...p} />,
  },
  about: {
    titleKey: 'admin.categories.form.about',
    hintKey: 'admin.categories.form.aboutHint',
    icon: <NotesIcon />,
    render: (p) => <DescriptionField {...p} />,
  },
  icon: {
    titleKey: 'admin.categories.form.icon',
    hintKey: 'admin.categories.form.iconHint',
    icon: <InterestsIcon />,
    render: (p) => <IconFields {...p} />,
  },
  layout: {
    titleKey: 'admin.categories.iconLayout',
    hintKey: 'admin.categories.form.layoutHint',
    icon: <ViewQuiltIcon />,
    render: (p) => <IconLayoutSection form={p.form} onFormChange={p.onFormChange} errors={p.errors} />,
  },
  giftCard: {
    titleKey: 'admin.categories.giftCardArtwork',
    hintKey: 'admin.categories.giftCardArtworkHint',
    icon: <CardGiftcardIcon />,
    render: (p) => <GiftCardArtworkSection form={p.form} onFormChange={p.onFormChange} />,
  },
  gallery: {
    titleKey: 'admin.categories.form.gallery',
    hintKey: 'admin.categories.form.galleryHint',
    icon: <CollectionsIcon />,
    render: (p) => <GalleryField {...p} />,
  },
  groupSize: {
    titleKey: 'admin.categories.form.groupSize',
    hintKey: 'admin.categories.form.groupSizeHint',
    icon: <GroupsIcon />,
    render: (p) => <CoHostSection dialog={p.dialog} setDialog={p.setDialog} errors={p.errors} />,
  },
  challenges: {
    titleKey: 'admin.categories.challengeTools.title',
    hintKey: '',
    icon: <EmojiEventsIcon />,
    render: (p) => <CategoryChallengeTools categoryId={p.form.id} />,
  },
};

interface Props {
  dialog: DialogState;
  setDialog: (d: DialogState | null) => void;
  tabs: readonly TabId[];
  activeTab: TabId;
  errors: CategoryFieldErrors;
  errorsBySection: Partial<Record<SectionId, number>>;
  expanded: ReadonlySet<SectionId>;
  onToggle: (id: SectionId, open: boolean) => void;
}

/**
 * Every tab's panel stays mounted and only the open one shows, so switching tab
 * keeps what each section holds (the layout surface, the challenge editor).
 */
export default function CategoryFormPanels({
  dialog,
  setDialog,
  tabs,
  activeTab,
  errors,
  errorsBySection,
  expanded,
  onToggle,
}: Readonly<Props>) {
  const { t } = useTranslation();
  const onFormChange = (form: FormState) => setDialog({ ...dialog, form });
  const renderProps: RenderProps = {
    dialog,
    setDialog,
    onFormChange,
    form: dialog.form,
    errors,
    patch: (next) => onFormChange({ ...dialog.form, ...next }),
  };
  const sections = sectionsFor(dialog.level);
  return (
    <>
      {tabs.map((tab) => (
        <Stack key={tab} spacing={1.5} hidden={tab !== activeTab} {...tabPanelProps(CATEGORY_TABS_ID, tab)}>
          {sections
            .filter((section) => section.tab === tab)
            .map(({ id }) => {
              const view = VIEWS[id];
              return (
                <FormSection
                  key={id}
                  id={id}
                  title={t(view.titleKey)}
                  hint={view.hintKey ? t(view.hintKey) : undefined}
                  icon={view.icon}
                  expanded={expanded.has(id)}
                  onToggle={(open) => onToggle(id, open)}
                  errorCount={errorsBySection[id] ?? 0}
                >
                  {view.render(renderProps)}
                </FormSection>
              );
            })}
        </Stack>
      ))}
    </>
  );
}
