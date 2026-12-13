import type { ComponentType } from 'react';
import type { SvgIconProps } from '@mui/material';
import AccountBalanceWalletIcon from '@mui/icons-material/AccountBalanceWallet';
import AccountTreeIcon from '@mui/icons-material/AccountTree';
import AlternateEmailIcon from '@mui/icons-material/AlternateEmail';
import AnalyticsIcon from '@mui/icons-material/Analytics';
import AndroidIcon from '@mui/icons-material/Android';
import AppleIcon from '@mui/icons-material/Apple';
import AppsIcon from '@mui/icons-material/Apps';
import InstallMobileIcon from '@mui/icons-material/InstallMobile';
import ArticleIcon from '@mui/icons-material/Article';
import BackupIcon from '@mui/icons-material/Backup';
import AssignmentIcon from '@mui/icons-material/Assignment';
import AssignmentIndIcon from '@mui/icons-material/AssignmentInd';
import BlockIcon from '@mui/icons-material/Block';
import BugReportIcon from '@mui/icons-material/BugReport';
import CalculateIcon from '@mui/icons-material/Calculate';
import CalendarMonthIcon from '@mui/icons-material/CalendarMonth';
import CampaignIcon from '@mui/icons-material/Campaign';
import CelebrationRoundedIcon from '@mui/icons-material/CelebrationRounded';
import CloudUploadIcon from '@mui/icons-material/CloudUpload';
import CodeIcon from '@mui/icons-material/Code';
import CompareArrowsIcon from '@mui/icons-material/CompareArrows';
import ConfirmationNumberIcon from '@mui/icons-material/ConfirmationNumber';
import ConstructionIcon from '@mui/icons-material/Construction';
import ContactMailIcon from '@mui/icons-material/ContactMail';
import ContactsIcon from '@mui/icons-material/Contacts';
import DashboardIcon from '@mui/icons-material/Dashboard';
import DescriptionIcon from '@mui/icons-material/Description';
import DnsIcon from '@mui/icons-material/Dns';
import DoneAllIcon from '@mui/icons-material/DoneAll';
import FilterListIcon from '@mui/icons-material/FilterList';
import FilterAltIcon from '@mui/icons-material/FilterAlt';
import StorageIcon from '@mui/icons-material/Storage';
import EmailIcon from '@mui/icons-material/Email';
import MarkEmailReadIcon from '@mui/icons-material/MarkEmailRead';
import EmojiEventsIcon from '@mui/icons-material/EmojiEvents';
import FacebookIcon from '@mui/icons-material/Facebook';
import FlagIcon from '@mui/icons-material/Flag';
import ForumIcon from '@mui/icons-material/Forum';
import GavelIcon from '@mui/icons-material/Gavel';
import GroupsIcon from '@mui/icons-material/Groups';
import HandshakeIcon from '@mui/icons-material/Handshake';
import HandymanIcon from '@mui/icons-material/Handyman';
import HelpIcon from '@mui/icons-material/Help';
import HubIcon from '@mui/icons-material/Hub';
import QuizIcon from '@mui/icons-material/Quiz';
import ImageIcon from '@mui/icons-material/Image';
import InfoOutlinedIcon from '@mui/icons-material/InfoOutlined';
import InsightsIcon from '@mui/icons-material/Insights';
import InstagramIcon from '@mui/icons-material/Instagram';
import Inventory2Icon from '@mui/icons-material/Inventory2';
import LanguageIcon from '@mui/icons-material/Language';
import LinkedInIcon from '@mui/icons-material/LinkedIn';
import LocalShippingIcon from '@mui/icons-material/LocalShipping';
import LockIcon from '@mui/icons-material/Lock';
import MenuBookIcon from '@mui/icons-material/MenuBook';
import AutoAwesomeMotionIcon from '@mui/icons-material/AutoAwesomeMotion';
import MovieIcon from '@mui/icons-material/Movie';
import MyLocationIcon from '@mui/icons-material/MyLocation';
import NewspaperIcon from '@mui/icons-material/Newspaper';
import NotificationsIcon from '@mui/icons-material/Notifications';
import PaymentsIcon from '@mui/icons-material/Payments';
import PeopleIcon from '@mui/icons-material/People';
import PercentIcon from '@mui/icons-material/Percent';
import PersonRemoveIcon from '@mui/icons-material/PersonRemove';
import PersonSearchIcon from '@mui/icons-material/PersonSearch';
import PhoneCallbackIcon from '@mui/icons-material/PhoneCallback';
import PhoneInTalkIcon from '@mui/icons-material/PhoneInTalk';
import ReceiptLongIcon from '@mui/icons-material/ReceiptLong';
import RequestQuoteIcon from '@mui/icons-material/RequestQuote';
import RuleIcon from '@mui/icons-material/Rule';
import SettingsIcon from '@mui/icons-material/Settings';
import ShoppingCartIcon from '@mui/icons-material/ShoppingCart';
import SpeedIcon from '@mui/icons-material/Speed';
import ShieldIcon from '@mui/icons-material/Shield';
import SmartToyIcon from '@mui/icons-material/SmartToy';
import StarRateIcon from '@mui/icons-material/StarRate';
import StorefrontIcon from '@mui/icons-material/Storefront';
import SupportAgentIcon from '@mui/icons-material/SupportAgent';
import HearingIcon from '@mui/icons-material/Hearing';
import TerminalIcon from '@mui/icons-material/Terminal';
import TimelineIcon from '@mui/icons-material/Timeline';
import TuneIcon from '@mui/icons-material/Tune';
import VerifiedUserIcon from '@mui/icons-material/VerifiedUser';
import ViewInArIcon from '@mui/icons-material/ViewInAr';
import VolunteerActivismIcon from '@mui/icons-material/VolunteerActivism';
import WarehouseIcon from '@mui/icons-material/Warehouse';
import LinkIcon from '@mui/icons-material/Link';
import WarningAmberIcon from '@mui/icons-material/WarningAmber';
import WhatsAppIcon from '@mui/icons-material/WhatsApp';
import WidgetsIcon from '@mui/icons-material/Widgets';
import WorkIcon from '@mui/icons-material/Work';
import XIcon from '@mui/icons-material/X';
import YouTubeIcon from '@mui/icons-material/YouTube';

/** Union of every per-portal AppIcon map so one component serves all consoles. */
const ICONS: Record<string, ComponentType<SvgIconProps>> = {
  accountTree: AccountTreeIcon,
  ai: SmartToyIcon,
  analytics: AnalyticsIcon,
  android: AndroidIcon,
  apple: AppleIcon,
  apps: AppsIcon,
  installMobile: InstallMobileIcon,
  hearing: HearingIcon,
  article: ArticleIcon,
  block: BlockIcon,
  bug: BugReportIcon,
  calculator: CalculateIcon,
  calendar: CalendarMonthIcon,
  callback: PhoneCallbackIcon,
  campaign: CampaignIcon,
  celebration: CelebrationRoundedIcon,
  challenge: EmojiEventsIcon,
  chat: ForumIcon,
  code: CodeIcon,
  compare: CompareArrowsIcon,
  community: GroupsIcon,
  construction: ConstructionIcon,
  contactMail: ContactMailIcon,
  contacts: ContactsIcon,
  customers: GroupsIcon,
  dashboard: DashboardIcon,
  description: DescriptionIcon,
  dns: DnsIcon,
  doneAll: DoneAllIcon,
  storage: StorageIcon,
  backup: BackupIcon,
  docker: ViewInArIcon,
  document: DescriptionIcon,
  email: EmailIcon,
  markEmailRead: MarkEmailReadIcon,
  expenses: RequestQuoteIcon,
  feedback: StarRateIcon,
  filterList: FilterListIcon,
  // CRM › Leads › CRM Leads Funnel.
  funnel: FilterAltIcon,
  flag: FlagIcon,
  forum: ForumIcon,
  groups: GroupsIcon,
  handshake: HandshakeIcon,
  help: HelpIcon,
  'host-request': AssignmentIndIcon,
  hub: HubIcon,
  // Onboarding › Onboarding Questions, and the Onboarding AI bot.
  quiz: QuizIcon,
  image: ImageIcon,
  info: InfoOutlinedIcon,
  insights: InsightsIcon,
  inventory: Inventory2Icon,
  language: LanguageIcon,
  local_shipping: LocalShippingIcon,
  location: MyLocationIcon,
  link: LinkIcon,
  lock: LockIcon,
  marketing: CampaignIcon,
  marketplace: StorefrontIcon,
  menuBook: MenuBookIcon,
  movie: MovieIcon,
  videoSparkle: AutoAwesomeMotionIcon,
  newspaper: NewspaperIcon,
  northstar: InsightsIcon,
  notifications: NotificationsIcon,
  operations: LocalShippingIcon,
  orders: ReceiptLongIcon,
  payments: PaymentsIcon,
  people: PeopleIcon,
  percent: PercentIcon,
  personRemove: PersonRemoveIcon,
  personSearch: PersonSearchIcon,
  phone: PhoneInTalkIcon,
  policy: GavelIcon,
  product: AnalyticsIcon,
  profit: InsightsIcon,
  quote: RequestQuoteIcon,
  receipt: ReceiptLongIcon,
  revenue: PaymentsIcon,
  sales: TimelineIcon,
  rule: RuleIcon,
  settings: SettingsIcon,
  speed: SpeedIcon,
  shield: ShieldIcon,
  shipping: LocalShippingIcon,
  shopping_cart: ShoppingCartIcon,
  sos: WarningAmberIcon,
  storefront: StorefrontIcon,
  support: SupportAgentIcon,
  survey: AssignmentIcon,
  ticket: ConfirmationNumberIcon,
  terminal: TerminalIcon,
  timeline: TimelineIcon,
  tools: HandymanIcon,
  trophy: EmojiEventsIcon,
  tune: TuneIcon,
  upload: CloudUploadIcon,
  'verified-user': VerifiedUserIcon,
  'volunteer-activism': VolunteerActivismIcon,
  wallet: AccountBalanceWalletIcon,
  warehouse: WarehouseIcon,
  widgets: WidgetsIcon,
  'user-search': PersonSearchIcon,
  whatsapp: WhatsAppIcon,
  work: WorkIcon,
  // The social networks.
  facebook: FacebookIcon,
  instagram: InstagramIcon,
  linkedin: LinkedInIcon,
  // Material has no Threads mark; the @ glyph is how Threads names a profile.
  threads: AlternateEmailIcon,
  x: XIcon,
  youtube: YouTubeIcon,
};

type AppIconProps = { name?: string } & SvgIconProps;

/** Resolves a config icon name to an MUI icon, falling back to a neutral glyph. */
export function AppIcon({ name, ...props }: Readonly<AppIconProps>) {
  const Icon = (name && ICONS[name]) || WidgetsIcon;
  return <Icon {...props} />;
}
