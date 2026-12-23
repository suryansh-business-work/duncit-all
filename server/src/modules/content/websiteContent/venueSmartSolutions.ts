import { VENUE_SMART_FLAG } from '@modules/platform/settings/featureFlagKeys';

/**
 * Venue Smart on duncit.com/solutions: what Venue Studio does for a café or
 * restaurant, one offering per feature, filed with the Venue Kit under venues ›
 * Cafe & Restaurant Automation.
 *
 * Each one waits for its own Tech portal flag (`feature_flag`): the public list
 * leaves it out while that flag is off, so the site never offers a feature the
 * app does not have switched on. Inserted once by slug, so the
 * Website portal owns every word after boot, like the Venue Kit.
 */
const CATEGORY = 'Cafe & Restaurant Automation';

const offering = (slug: string, sort_order: number, feature_flag: string, title: string, summary: string, body: string) => ({
  type: 'SOLUTIONS' as const,
  title,
  slug,
  summary,
  body,
  category: CATEGORY,
  image_url: '',
  cta_label: '',
  cta_url: '',
  is_published: true,
  sort_order,
  audience: 'VENUE' as const,
  coming_soon: false,
  feature_flag,
});

export const VENUE_SMART_SOLUTIONS = [
  offering(
    'cafe-pos-billing',
    20,
    VENUE_SMART_FLAG.POS,
    'Café POS & Billing',
    'Take orders and payments at the counter from a phone or tablet, in the Venue Studio app.',
    'Open a register, pick dine-in, takeaway or delivery, choose the table and add items with their size, milk and notes. Hold a bill, merge two, and send the kitchen only the new items.\n\nGuests pay by UPI QR into your own Razorpay account, in cash with the change worked out, by card with its reference, or split across them. Print or share the receipt.\n\nAt the end of the shift, close it with the cash you expected next to the cash you counted. Cash sales keep working when the internet drops and sync once it is back.'
  ),
  offering(
    'table-qr-ordering',
    30,
    VENUE_SMART_FLAG.TABLE_QR,
    'Table QR Ordering',
    'A QR code on every table that opens your menu, so guests can order and call a staff member.',
    'Print one QR card per table. A guest scans it, sees your menu with the table already filled in, and orders. Anything sold out is marked with one switch.\n\nThe "Call a staff member" button sends the request straight to your team, and paid orders can go to the kitchen on their own.'
  ),
  offering(
    'kitchen-orders-tickets',
    40,
    VENUE_SMART_FLAG.KITCHEN_ORDERS,
    'Kitchen Orders & Tickets',
    'Every order from the counter and the tables in one list, with a ticket for each station.',
    'Orders from the register and from table QR codes land in one place: active, ready and served.\n\nEach order is split into tickets for the bar and the kitchen, and when items are added later only the new ones are sent again.'
  ),
  offering(
    'ai-footfall-counting',
    50,
    VENUE_SMART_FLAG.FOOTFALL,
    'AI Footfall Counting',
    'Count the people who walk in and out, with AI that runs on your own phone or tablet.',
    'Point a camera at the entrance and draw a line. Venue Studio counts who comes in and who goes out, how many are inside now, and the entries for each hour of the day.\n\nThe AI runs on the device itself and only the counts are saved. No video is recorded, the microphone stays off, and counting keeps going when the internet drops.'
  ),
  offering(
    'ai-table-monitoring',
    60,
    VENUE_SMART_FLAG.TABLE_MONITORING,
    'AI Table Monitoring',
    'See which tables are in use and which are free, from a camera watching the floor.',
    'Mark each table as a zone on the camera picture. The AI on your phone or tablet marks a table occupied or vacant on the floor plan, and your staff can always correct it.\n\nThe AI runs on the device itself and only the table status is saved. No video is recorded.'
  ),
  offering(
    'phone-cameras',
    70,
    VENUE_SMART_FLAG.PHONE_CAMERAS,
    'Use a Phone as a Camera',
    'Turn this phone or a spare one into a camera for footfall and table monitoring.',
    'Use the phone in your hand, or pair another phone with a QR code or a 6-digit code. A paired phone only gets the role you give it, and you can remove it at any time.\n\nWatch each camera live on your own phone: over your Wi-Fi when both phones are on it, else over the internet. You can keep it to your Wi-Fi or switch it off, and nothing is recorded.'
  ),
  offering(
    'ip-cameras-recorders',
    80,
    VENUE_SMART_FLAG.NETWORK_CAMERAS,
    'Connect IP Cameras & Recorders',
    'Use the cameras you already have: IP cameras, RTSP streams and DVR/NVR channels.',
    'Add a camera by scanning its QR code, by searching your network, or by typing its IP address or RTSP address. Cameras on a DVR or NVR are added channel by channel.\n\nCamera passwords stay on the device that runs the AI and are never sent to Duncit.'
  ),
  offering(
    'smart-reviews-ratings-ai',
    90,
    VENUE_SMART_FLAG.REPUTATION,
    'Smart Reviews & Ratings AI',
    'Turn customer feedback into business growth.',
    'Collect authentic customer feedback, manage Google reviews, respond faster with AI, and understand what customers love about your venue, all from Duncit Venue Studio.\n\nOne review QR for the venue, each table, receipts and NFC tags. Everyone who scans gets the same two choices: Google\'s own review page and Duncit feedback. Scans and clicks are counted by placement; a click is never counted as a posted review.\n\nConnect your own Google Business Profile to read your reviews and reply. AI can draft a reply in English, Hindi or Hinglish, and nothing is posted until you approve it. Low Duncit feedback becomes a complaint you can assign and resolve, and the dashboard shows ratings, sentiment, themes and trends across your locations.\n\nDuncit is not endorsed by Google, and no tool can promise a higher Google rating.'
  ),
];

/**
 * Bodies that were reworded after they had been inserted: a row still holding
 * exactly the old text is moved to the one above, a row the Website portal
 * edited is left alone. Before live view, the video never left the Wi-Fi.
 */
export const VENUE_SMART_SOLUTION_OLD_BODIES: Readonly<Record<string, string>> = {
  'ai-footfall-counting':
    'Point a camera at the entrance and draw a line. Venue Studio counts who comes in and who goes out, how many are inside now, and the entries for each hour of the day.\n\nThe AI runs on the device itself, so video stays on your Wi-Fi and only the counts are sent. No video is saved, the microphone stays off, and counting keeps going when the internet drops.',
  'ai-table-monitoring':
    'Mark each table as a zone on the camera picture. The AI on your phone or tablet marks a table occupied or vacant on the floor plan, and your staff can always correct it.\n\nOnly the table status leaves the device: the video stays on your Wi-Fi and is not saved.',
  'phone-cameras':
    'Use the phone in your hand, or pair another phone with a QR code or a 6-digit code. A paired phone only gets the role you give it, and you can remove it at any time.',
};
