import { VENUE_SMART_FLAG } from "./featureFlagKeys";
import type { FlagSeed } from "./featureFlagGroups";

/**
 * Venue Smart's micro flags, every one under the Venue Studio group. Each
 * gates its feature on BOTH sides: the Venue Studio app hides the screen and
 * the server refuses the operation (FEATURE_DISABLED).
 *
 * Seeded OFF: these are new café-operations features, and the venue keeps its
 * current Venue Studio features until it is switched on deliberately (on
 * staging to test, in production after acceptance testing).
 */
const IN_APP = "in the Venue Studio app";

const seed = (key: string, name: string, description: string): FlagSeed => ({
  key,
  name,
  description,
  enabled: false,
});

export const VENUE_SMART_FLAGS: readonly FlagSeed[] = [
  seed(VENUE_SMART_FLAG.POS, "Venue Smart: Point of Sale", `Registers, shifts, bills, held bills and kitchen tickets ${IN_APP}. Off, the POS tab is hidden and the server refuses every POS operation; the payment flags below need this one on too.`),
  seed(VENUE_SMART_FLAG.POS_UPI, "Venue Smart: UPI at the Counter", `Show a UPI QR (Razorpay, on the venue's own account) for a POS bill ${IN_APP}. Off, no new UPI QR is made; a UPI payment already started is still confirmed or expired, so no money is left hanging.`),
  seed(VENUE_SMART_FLAG.POS_CARD, "Venue Smart: Card Payments", `Let the cashier record a card payment taken on the counter terminal, with its reference number ${IN_APP}. Off, Card is not offered at checkout.`),
  seed(VENUE_SMART_FLAG.POS_DISCOUNTS, "Venue Smart: Discounts", `Apply an amount, percentage or coupon discount to a POS bill, with manager approval when the register asks for it ${IN_APP}. Off, the Discount button is hidden and the server refuses discounts.`),
  seed(VENUE_SMART_FLAG.POS_REFUNDS, "Venue Smart: Refunds", `Request, approve and pay out refunds of POS bills (original UPI or cash drawer) ${IN_APP}. Off, refunds cannot be requested or approved; past refunds stay visible.`),
  seed(VENUE_SMART_FLAG.POS_OFFLINE, "Venue Smart: Offline Cash Sales", `Keep taking cash sales on a register while the internet is down and sync them once, with their original ids, when it returns ${IN_APP}. Off, a register without internet stops taking sales; sales already saved on a device still sync.`),
  seed(VENUE_SMART_FLAG.KITCHEN_ORDERS, "Venue Smart: Orders & Kitchen View", `The Orders tab: QR and register orders with Active, Ready and Served, and kitchen ticket status ${IN_APP}. Off, the Orders tab is hidden; the existing kitchen TV screens are not affected.`),
  seed(VENUE_SMART_FLAG.TABLES, "Venue Smart: Tables & Floor Plan", `Tables, dining areas, the floor plan and table status ${IN_APP}. Off, the Tables tab is hidden and the server refuses table changes. Seating status never closes an order.`),
  seed(VENUE_SMART_FLAG.TABLE_QR, "Venue Smart: Table QR & Call Staff", `A QR code per table that opens the guest menu with the table filled in, and the guest's Call a staff member button. Off, table QR cards cannot be made and guests cannot call staff; the existing venue food menu link keeps working.`),
  seed(VENUE_SMART_FLAG.STAFF_TASKS, "Venue Smart: Staff Tasks", `Service calls from guests and table cleaning tasks, with Accept and Mark clean ${IN_APP}. Off, the task list is hidden and no new tasks are made.`),
  seed(VENUE_SMART_FLAG.DEVICES, "Venue Smart: Paired Devices", `Pair another phone or tablet by QR or a 6-digit code with a limited role (register, kitchen, camera, AI processor), and manage or revoke it ${IN_APP}. Off, no new device can pair and paired devices are refused until it is back on.`),
  seed(VENUE_SMART_FLAG.PHONE_CAMERAS, "Venue Smart: Phone Cameras", `Use this phone or a paired phone as a camera, with the AI on the phone itself and a live view for the owner that is never recorded ${IN_APP}. Off, phone cameras cannot be added or started.`),
  seed(VENUE_SMART_FLAG.NETWORK_CAMERAS, "Venue Smart: IP Cameras & Recorders", `Add IP cameras by QR, ONVIF network search, IP address or RTSP URL, and DVR/NVR channels ${IN_APP}. Camera passwords stay on the processing device and never reach Duncit. Off, network cameras cannot be added or started.`),
  seed(VENUE_SMART_FLAG.FOOTFALL, "Venue Smart: Footfall Counting", `Count people in and out across an entrance line with on-device AI (EfficientDet-Lite0 + ByteTrack); only the counts sync ${IN_APP}. Off, counting stops and the server refuses new counts.`),
  seed(VENUE_SMART_FLAG.TABLE_MONITORING, "Venue Smart: AI Table Monitoring", `Watch table zones with on-device AI and mark tables occupied or vacant; staff can always correct a table ${IN_APP}. Off, table zones are not watched and camera table updates are refused.`),
  seed(VENUE_SMART_FLAG.REPUTATION, "Venue Smart: AI Reputation Management", `Review QR codes and links, Duncit feedback with complaints, the venue's Google Business Profile (connected by the owner) and the reputation dashboard ${IN_APP}, the Partners console and the customer apps. Off, the module is hidden, review links show nothing and the server refuses every reputation operation.`),
  seed(VENUE_SMART_FLAG.REPUTATION_AI, "Venue Smart: AI Review Replies", `AI drafts of owner replies to Google reviews, complaint next steps and improvement ideas, each only when the venue asks and each approved by a person before anything is sent ${IN_APP}. Check Google's current Business Profile terms before switching this on: a reply draft sends the review text to the AI provider. Off, replies are written by hand and everything else keeps working.`),
  seed(VENUE_SMART_FLAG.MCP, "Venue Smart: Connect an AI App (MCP)", `Let a venue owner connect Claude, ChatGPT or another AI app to the Venue Studio connector, from the Partners app, without an MCP role; every tool runs as the owner on their own venues. Off, the connector refuses new connections and every call.`),
  seed(VENUE_SMART_FLAG.REPORTS,"Venue Smart: Reports", `The daily report: sales, paid orders, average order value, entries by hour and table usage ${IN_APP}. Off, Reports is hidden and the server refuses the report queries.`),
];
