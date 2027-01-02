import { JSX } from 'react';
import ChatBubbleOutlineIcon from '@mui/icons-material/ChatBubbleOutlined';
import OndemandVideoIcon from '@mui/icons-material/OndemandVideo';
import FavoriteBorderIcon from '@mui/icons-material/FavoriteBorder';
import ReceiptLongIcon from '@mui/icons-material/ReceiptLong';
import BookmarkBorderIcon from '@mui/icons-material/BookmarkBorder';
import ContactPhoneIcon from '@mui/icons-material/ContactPhone';
import VerifiedUserIcon from '@mui/icons-material/VerifiedUser';
import SupportAgentIcon from '@mui/icons-material/SupportAgent';
import CardGiftcardIcon from '@mui/icons-material/CardGiftcard';
import ManageAccountsIcon from '@mui/icons-material/ManageAccounts';
import VolunteerActivismIcon from '@mui/icons-material/VolunteerActivism';
import LightbulbIcon from '@mui/icons-material/Lightbulb';
import CategoryIcon from '@mui/icons-material/Category';
import HelpOutlineIcon from '@mui/icons-material/HelpOutlined';
import MilitaryTechIcon from '@mui/icons-material/MilitaryTech';
import StorefrontIcon from '@mui/icons-material/Storefront';
import LocalShippingIcon from '@mui/icons-material/LocalShipping';
import HomeWorkIcon from '@mui/icons-material/HomeWork';
import ShoppingCartIcon from '@mui/icons-material/ShoppingCart';
import HandshakeIcon from '@mui/icons-material/Handshake';
import AccountBalanceWalletIcon from '@mui/icons-material/AccountBalanceWallet';
import MonetizationOnIcon from '@mui/icons-material/MonetizationOn';
import EmojiEventsIcon from '@mui/icons-material/EmojiEvents';
import CardMembershipIcon from '@mui/icons-material/CardMembership';
import RedeemIcon from '@mui/icons-material/Redeem';
import CurrencyExchangeIcon from '@mui/icons-material/CurrencyExchange';
import ExploreIcon from '@mui/icons-material/Explore';
import EventNoteIcon from '@mui/icons-material/EventNote';
import StoreIcon from '@mui/icons-material/Store';
import Inventory2Icon from '@mui/icons-material/Inventory2';
import InsightsIcon from '@mui/icons-material/Insights';
import EventAvailableIcon from '@mui/icons-material/EventAvailable';
import EventRepeatIcon from '@mui/icons-material/EventRepeat';
import SettingsIcon from '@mui/icons-material/Settings';
import AutoAwesomeIcon from '@mui/icons-material/AutoAwesome';
import SpaceDashboardIcon from '@mui/icons-material/SpaceDashboard';
import MonitorHeartIcon from '@mui/icons-material/MonitorHeart';
import MoveToInboxIcon from '@mui/icons-material/MoveToInbox';
import SwapHorizIcon from '@mui/icons-material/SwapHoriz';
import TravelExploreIcon from '@mui/icons-material/TravelExplore';
import AddCircleOutlineIcon from '@mui/icons-material/AddCircleOutlined';
import PublicIcon from '@mui/icons-material/Public';
import GroupsIcon from '@mui/icons-material/Groups';
import ExtensionIcon from '@mui/icons-material/Extension';
import AssignmentReturnIcon from '@mui/icons-material/AssignmentReturn';
import WarehouseIcon from '@mui/icons-material/Warehouse';
import RestaurantMenuIcon from '@mui/icons-material/RestaurantMenu';
import WorkOutlineIcon from '@mui/icons-material/WorkOutlineOutlined';
import ShoppingBagIcon from '@mui/icons-material/ShoppingBag';
import LoyaltyIcon from '@mui/icons-material/Loyalty';
import LocalOfferIcon from '@mui/icons-material/LocalOfferOutlined';
import AssistantIcon from '@mui/icons-material/Assistant';
import GavelIcon from '@mui/icons-material/Gavel';
import EditNoteIcon from '@mui/icons-material/EditNote';
import type { ProfileIconKey } from './profileSections';

const ICONS: Record<ProfileIconKey, JSX.Element> = {
  gigs: <WorkOutlineIcon />,
  // The two glyphs the bottom bar used, kept exactly as they were so the tiles
  // read as the destinations that moved rather than as new ones.
  chats: <ChatBubbleOutlineIcon />,
  following: <FavoriteBorderIcon />,
  bookings: <ReceiptLongIcon />,
  saved: <BookmarkBorderIcon />,
  contacts: <ContactPhoneIcon />,
  verification: <VerifiedUserIcon />,
  support: <SupportAgentIcon />,
  referral: <CardGiftcardIcon />,
  account: <ManageAccountsIcon />,
  earn: <VolunteerActivismIcon />,
  ideas: <LightbulbIcon />,
  plans: <CategoryIcon />,
  faqs: <HelpOutlineIcon />,
  tutorials: <OndemandVideoIcon />,
  badges: <MilitaryTechIcon />,
  tour: <ExploreIcon />,
  shop: <StorefrontIcon />,
  orders: <LocalShippingIcon />,
  addresses: <HomeWorkIcon />,
  cart: <ShoppingCartIcon />,
  rentals: <HandshakeIcon />,
  wallet: <AccountBalanceWalletIcon />,
  coin: <MonetizationOnIcon />,
  coupons: <LocalOfferIcon />,
  leaderboard: <EmojiEventsIcon />,
  membership: <CardMembershipIcon />,
  // CardGiftcard is already the referral icon, so gift cards wear Redeem —
  // the wrapped-present glyph — and redemption the coin-exchange glyph.
  giftcards: <RedeemIcon />,
  giftcardRedeem: <CurrencyExchangeIcon />,
  // The studio Options pages' glyphs — a pod is a dated event, so it wears a
  // dated note rather than a second dashboard beside the Dashboard row.
  pods: <EventNoteIcon />,
  venue: <StoreIcon />,
  ecomm: <Inventory2Icon />,
  insights: <InsightsIcon />,
  // A slot request is a booking waiting on a decision, so it wears a calendar
  // rather than the venue's own storefront icon.
  calendar: <EventAvailableIcon />,
  // The availability calendar is the recurring schedule the venue publishes;
  // venue settings are the rules bookings there run on.
  availability: <EventRepeatIcon />,
  settings: <SettingsIcon />,
  // An Auto Pod is a pod that assembled itself out of three enrolments — the
  // sparkle reads as "made for you" rather than as another studio destination.
  autopods: <AutoAwesomeIcon />,
  assistant: <AssistantIcon />,
  // The Club Admin menu's dashboard and its AI pod monitor — the same glyphs
  // the two pages open with, so a row reads like the page it leads to.
  dashboard: <SpaceDashboardIcon />,
  monitoring: <MonitorHeartIcon />,
  requests: <MoveToInboxIcon />,
  change: <SwapHorizIcon />,
  nearby: <TravelExploreIcon />,
  create: <AddCircleOutlineIcon />,
  // The public page — the same globe the Publish card opens with.
  publish: <PublicIcon />,
  clubs: <GroupsIcon />,
  integrations: <ExtensionIcon />,
  returns: <AssignmentReturnIcon />,
  // A brand's ShipRocket pickup addresses.
  warehouses: <WarehouseIcon />,
  // A venue's food menu — the dishes guests order from the venue QR.
  menu: <RestaurantMenuIcon />,
  // The account menu's section cards (native: explore / shopping-bag).
  explore: <ExploreIcon />,
  shopping: <ShoppingBagIcon />,
  loyalty: <LoyaltyIcon />,
  // The Studio's Help › Policies row, and a host's unpublished Draft Pods.
  policies: <GavelIcon />,
  drafts: <EditNoteIcon />,
};

export function profileIcon(key: ProfileIconKey): JSX.Element {
  return ICONS[key];
}
