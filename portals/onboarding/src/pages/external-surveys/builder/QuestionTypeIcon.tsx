import type { SvgIconProps } from '@mui/material';
import ViewAgendaIcon from '@mui/icons-material/ViewAgenda';
import ShortTextIcon from '@mui/icons-material/ShortText';
import SubjectIcon from '@mui/icons-material/Subject';
import RadioButtonCheckedIcon from '@mui/icons-material/RadioButtonChecked';
import CheckBoxIcon from '@mui/icons-material/CheckBox';
import ArrowDropDownCircleIcon from '@mui/icons-material/ArrowDropDownCircle';
import ImageIcon from '@mui/icons-material/Image';
import ThumbsUpDownIcon from '@mui/icons-material/ThumbsUpDown';
import StarIcon from '@mui/icons-material/Star';
import SpeedIcon from '@mui/icons-material/Speed';
import PinIcon from '@mui/icons-material/Pin';
import AlternateEmailIcon from '@mui/icons-material/AlternateEmail';
import PhoneIcon from '@mui/icons-material/Phone';
import EventIcon from '@mui/icons-material/Event';
import type { ExternalQuestionType } from '@duncit/gql-types';

const ICONS: Record<ExternalQuestionType, typeof ShortTextIcon> = {
  SECTION: ViewAgendaIcon,
  SHORT_TEXT: ShortTextIcon,
  LONG_TEXT: SubjectIcon,
  SINGLE_CHOICE: RadioButtonCheckedIcon,
  MULTI_CHOICE: CheckBoxIcon,
  DROPDOWN: ArrowDropDownCircleIcon,
  IMAGE_CHOICE: ImageIcon,
  YES_NO: ThumbsUpDownIcon,
  RATING: StarIcon,
  NPS: SpeedIcon,
  NUMBER: PinIcon,
  EMAIL: AlternateEmailIcon,
  PHONE: PhoneIcon,
  DATE: EventIcon,
};

/** The icon a question type is drawn with in the palette and on its card. */
export function QuestionTypeIcon({ type, ...props }: Readonly<{ type: ExternalQuestionType } & SvgIconProps>) {
  const Icon = ICONS[type];
  return <Icon fontSize="small" color="primary" {...props} />;
}
