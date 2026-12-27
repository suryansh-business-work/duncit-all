import type { SvgIconComponent } from '@mui/icons-material';
import AccountBalanceWalletOutlined from '@mui/icons-material/AccountBalanceWalletOutlined';
import AddCircleOutlineOutlined from '@mui/icons-material/AddCircleOutlineOutlined';
import AssignmentReturnOutlined from '@mui/icons-material/AssignmentReturnOutlined';
import AutoAwesomeOutlined from '@mui/icons-material/AutoAwesomeOutlined';
import CalendarMonthOutlined from '@mui/icons-material/CalendarMonthOutlined';
import CategoryOutlined from '@mui/icons-material/CategoryOutlined';
import CurrencyExchangeOutlined from '@mui/icons-material/CurrencyExchangeOutlined';
import DashboardOutlined from '@mui/icons-material/DashboardOutlined';
import DevicesOutlined from '@mui/icons-material/DevicesOutlined';
import EventAvailableOutlined from '@mui/icons-material/EventAvailableOutlined';
import EventOutlined from '@mui/icons-material/EventOutlined';
import ForumOutlined from '@mui/icons-material/ForumOutlined';
import GroupsOutlined from '@mui/icons-material/GroupsOutlined';
import HubOutlined from '@mui/icons-material/HubOutlined';
import InboxOutlined from '@mui/icons-material/InboxOutlined';
import InsightsOutlined from '@mui/icons-material/InsightsOutlined';
import LocalMallOutlined from '@mui/icons-material/LocalMallOutlined';
import PaymentsOutlined from '@mui/icons-material/PaymentsOutlined';
import ReceiptLongOutlined from '@mui/icons-material/ReceiptLongOutlined';
import PublicOutlined from '@mui/icons-material/PublicOutlined';
import RestaurantMenuOutlined from '@mui/icons-material/RestaurantMenuOutlined';
import SettingsOutlined from '@mui/icons-material/SettingsOutlined';
import StorefrontOutlined from '@mui/icons-material/StorefrontOutlined';
import SwapHorizOutlined from '@mui/icons-material/SwapHorizOutlined';
import ToggleOnOutlined from '@mui/icons-material/ToggleOnOutlined';
import TravelExploreOutlined from '@mui/icons-material/TravelExploreOutlined';
import VerifiedUserOutlined from '@mui/icons-material/VerifiedUserOutlined';
import WarehouseOutlined from '@mui/icons-material/WarehouseOutlined';
import EditNoteOutlined from '@mui/icons-material/EditNoteOutlined';
import HelpOutlineOutlined from '@mui/icons-material/HelpOutlineOutlined';
import QuizOutlined from '@mui/icons-material/QuizOutlined';
import SupportAgentOutlined from '@mui/icons-material/SupportAgentOutlined';
import GavelOutlined from '@mui/icons-material/GavelOutlined';
import WorkOutlineOutlined from '@mui/icons-material/WorkOutlineOutlined';
import VolunteerActivismOutlined from '@mui/icons-material/VolunteerActivismOutlined';
import PointOfSaleOutlined from '@mui/icons-material/PointOfSaleOutlined';
import TableRestaurantOutlined from '@mui/icons-material/TableRestaurantOutlined';
import ReviewsOutlined from '@mui/icons-material/ReviewsOutlined';
import VideocamOutlined from '@mui/icons-material/VideocamOutlined';
import type { StudioOptionIcon } from '@duncit/utils';

/** The console's glyph for each option the shared catalogue names by meaning. */
export const STUDIO_OPTION_ICONS: Readonly<Record<StudioOptionIcon, SvgIconComponent>> = {
  dashboard: DashboardOutlined,
  venue: StorefrontOutlined,
  pods: EventOutlined,
  create: AddCircleOutlineOutlined,
  autopods: AutoAwesomeOutlined,
  calendar: CalendarMonthOutlined,
  availability: EventAvailableOutlined,
  settings: SettingsOutlined,
  earnings: PaymentsOutlined,
  publish: PublicOutlined,
  change: SwapHorizOutlined,
  requests: InboxOutlined,
  nearby: TravelExploreOutlined,
  verification: VerifiedUserOutlined,
  wallet: AccountBalanceWalletOutlined,
  clubs: GroupsOutlined,
  monitoring: InsightsOutlined,
  brands: LocalMallOutlined,
  integrations: HubOutlined,
  returns: AssignmentReturnOutlined,
  orders: ReceiptLongOutlined,
  menu: RestaurantMenuOutlined,
  warehouses: WarehouseOutlined,
  refunds: CurrencyExchangeOutlined,
  categories: CategoryOutlined,
  chat: ForumOutlined,
  drafts: EditNoteOutlined,
  help: HelpOutlineOutlined,
  faqs: QuizOutlined,
  support: SupportAgentOutlined,
  policies: GavelOutlined,
  gigs: WorkOutlineOutlined,
  earn: VolunteerActivismOutlined,
  pos: PointOfSaleOutlined,
  tables: TableRestaurantOutlined,
  devices: DevicesOutlined,
  cameras: VideocamOutlined,
  reviews: ReviewsOutlined,
  assistant: HubOutlined,
  features: ToggleOnOutlined,
};
