import AppsRoundedIcon from '@mui/icons-material/AppsRounded';
import BrushOutlinedIcon from '@mui/icons-material/BrushOutlined';
import CampaignOutlinedIcon from '@mui/icons-material/CampaignOutlined';
import CelebrationOutlinedIcon from '@mui/icons-material/CelebrationOutlined';
import GroupsOutlinedIcon from '@mui/icons-material/GroupsOutlined';
import LocalShippingOutlinedIcon from '@mui/icons-material/LocalShippingOutlined';
import MusicNoteOutlinedIcon from '@mui/icons-material/MusicNoteOutlined';
import PhotoCameraOutlinedIcon from '@mui/icons-material/PhotoCameraOutlined';
import RestaurantOutlinedIcon from '@mui/icons-material/RestaurantOutlined';
import SchoolOutlinedIcon from '@mui/icons-material/SchoolOutlined';
import SpeakerOutlinedIcon from '@mui/icons-material/SpeakerOutlined';
import SportsEsportsOutlinedIcon from '@mui/icons-material/SportsEsportsOutlined';
import WorkOutlineRoundedIcon from '@mui/icons-material/WorkOutlineRounded';
import { gigCategoryIconKey, type GigCategoryIconKey } from '@duncit/utils';

const ICONS: Record<GigCategoryIconKey, typeof AppsRoundedIcon> = {
  photo: PhotoCameraOutlinedIcon,
  food: RestaurantOutlinedIcon,
  decor: BrushOutlinedIcon,
  music: MusicNoteOutlinedIcon,
  staff: GroupsOutlinedIcon,
  promo: CampaignOutlinedIcon,
  tech: SpeakerOutlinedIcon,
  logistics: LocalShippingOutlinedIcon,
  workshop: SchoolOutlinedIcon,
  party: CelebrationOutlinedIcon,
  sports: SportsEsportsOutlinedIcon,
  other: WorkOutlineRoundedIcon,
};

/** The picture for a category, by its title. */
export const gigCategoryIcon = (title: string) => ICONS[gigCategoryIconKey(title)];

/** "All categories". */
export const AllCategoriesIcon = AppsRoundedIcon;
