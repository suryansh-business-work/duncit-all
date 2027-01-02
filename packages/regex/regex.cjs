// @duncit/regex — shared regex patterns + validators. Framework-agnostic.
// Keep this file in exact sync with regex.mjs and regex.d.ts.
// None of these patterns use the `g` flag, so `.test()` is safe to reuse.
'use strict';

/** Exactly 10 digits — an Indian mobile number WITHOUT the country/dial code. */
const PHONE_NUMBER = /^\d{10}$/;
/** Stricter Indian mobile: 10 digits starting 6–9. */
const PHONE_NUMBER_IN = /^[6-9]\d{9}$/;
/** Country/dial code such as `+91` (optional `+`, 1–4 digits). */
const DIAL_CODE = /^\+?\d{1,4}$/;
/** Indian 6-digit PIN code (first digit 1–9). */
const PINCODE = /^[1-9]\d{5}$/;
/** 6-digit numeric OTP. */
const OTP_6 = /^\d{6}$/;
/** Pragmatic email pattern (no spaces, one `@`, a dotted domain). Domain labels
 * exclude `.` so the `\.` separator never overlaps a label — linear, no ReDoS. */
const EMAIL = /^[^\s@]+@[^\s@.]+(?:\.[^\s@.]+)+$/;
/** One or more digits, nothing else. */
const DIGITS = /^\d+$/;

/*
  Everything that is NOT a digit — the complement of DIGITS, and the pattern
  toDigits strips with.

  Deliberately NOT exported. It needs the `g` flag to strip every run rather
  than just the first, and every pattern this package exports is guaranteed
  safe to reuse with .test() — a guarantee the lockstep test enforces and a
  global regex breaks, since it keeps `lastIndex` between calls. Callers want
  the transform anyway, so the transform is what leaves the module.
*/
const NON_DIGITS = /\D+/g;
// Spaces, slashes and dashes, as an ID number is printed with. Global, so private too.
const ID_NUMBER_SEPARATORS = /[\s/-]+/g;

// ---------------------------------------------------------------------------
// International / address patterns.
//
// These are DELIBERATELY separate from PHONE_NUMBER and PINCODE above, which
// are India-only (exactly 10 digits, exactly 6 digits). Checkout and shipping
// accept foreign numbers and postal codes, so reusing the Indian patterns there
// would reject input that is valid today.
// ---------------------------------------------------------------------------

/** Phone digits only, 6–15 long — the ITU E.164 range without a dial code. */
const PHONE_INTL = /^\d{6,15}$/;
/** PHONE_INTL tolerating a leading `+` for a pasted full number. */
const PHONE_INTL_PLUS = /^\+?\d{6,15}$/;
/** A full international number in E.164: `+`, then 7–15 digits, never starting with 0 (`+14155552671`). */
const PHONE_E164 = /^\+[1-9]\d{6,14}$/;
/** Postal code, 4–10 digits — non-Indian addresses included. */
const PINCODE_LOOSE = /^\d{4,10}$/;

// ---------------------------------------------------------------------------
// Person names.
// ---------------------------------------------------------------------------

/**
 * A human name: letters, spaces, apostrophes and periods, starting with a
 * letter. Digits, underscores, emoji and every other symbol are rejected.
 *
 * Signup collects ONE "Name" box and splits it on whitespace into first_name
 * and last_name, so the surname is only ever as clean as this pattern makes the
 * whole string — the native form had no character rule at all, which is how
 * surnames like `Doe_123 😀` were reaching the database.
 *
 * Both the straight apostrophe and the typographic one are allowed: an iOS
 * keyboard silently substitutes `’` for `'`, so accepting only the ASCII form
 * rejects O’Brien on the exact surface most likely to type it.
 *
 * Bounded at 80 characters so it stays linear; each form still states its own
 * min/max, and the server caps first_name and last_name at 60 apiece.
 */
const PERSON_NAME = /^[A-Za-z][A-Za-z .'’]{0,79}$/;

// ---------------------------------------------------------------------------
// Payout / tax identifiers.
// ---------------------------------------------------------------------------

/** Indian bank IFSC: 4 letters, a literal `0`, then 6 alphanumerics. */
const IFSC = /^[A-Z]{4}0[A-Z0-9]{6}$/;
/** UPI VPA such as `name@bank`. Bounded on both sides — linear, no ReDoS. */
const UPI_ID = /^[A-Za-z0-9._-]{2,256}@[A-Za-z][A-Za-z0-9.-]{2,64}$/;
/** Bank account number: 6–18 digits (covers every Indian bank's format). */
const BANK_ACCOUNT_NUMBER = /^\d{6,18}$/;
/** A secure absolute link — what a vendor API address must be (ShipRocket's sandbox URL). */
const HTTPS_URL = /^https:\/\/\S+$/i;

/** A link rich text may carry: a complete http, https, mailto or tel address. */
const RICH_TEXT_LINK = /^(?:https?:\/\/|mailto:|tel:)[^\s/]\S*$/i;
/** A four-digit calendar year, as a brand types the year it was established. */
const YEAR_4 = /^\d{4}$/;
/**
 * A brand's payout UPI id as the Partner brand wizard has always accepted it: a
 * handle, `@`, then the bank's suffix. Looser than UPI_ID on purpose, so no
 * saved brand starts failing. Linear — no nested quantifiers.
 */
const BRAND_UPI_ID = /^[\w.-]+@[\w-]+$/;
/** A GST HSN code: 4 to 8 digits (pet food 2309, toys 9503) — what a product listing carries. */
const HSN_CODE = /^\d{4,8}$/;

/**
 * GSTIN — 15 characters: 2 state digits, the 10-character PAN (5 letters,
 * 4 digits, 1 letter), the entity code, a literal `Z`, then the checksum.
 *
 * This is the ONLY correct pattern, and it is what onboarding, venue
 * registration and `@duncit/forms` already use. mWeb checkout carries a
 * different one which is not a looser variant but a 14-character pattern, one
 * short of a GSTIN — it rejects every valid GSTIN, so that field cannot be
 * filled in today. Migrating checkout to this export is a bug fix, not a
 * refactor; it is deliberately not done here so the change lands with its own
 * test and release note.
 */
const GSTIN = /^\d{2}[A-Z]{5}\d{4}[A-Z][A-Z0-9]Z[A-Z0-9]$/;

/** Aadhaar — 12 digits, first 2–9. See regex.mjs; isAadhaar adds the Verhoeff checksum. */
const AADHAAR = /^[2-9]\d{11}$/;
// Other ID documents, each tested after toIdNumber. See regex.mjs for the shapes.
const ELECTRICITY_CONSUMER_NUMBER = /^[A-Z0-9]{6,20}$/;
const PASSPORT_NUMBER = /^[A-PR-WY][1-9]\d{5}[1-9]$/;
const VOTER_ID = /^[A-Z]{3}\d{7}$/;
const DRIVING_LICENCE = /^[A-Z]{2}\d{2}(?:19|20)\d{9}$/;
// Verhoeff checksum, as in regex.mjs (the base permutation first, then D5's product).
const VERHOEFF_P1 = [1, 5, 7, 6, 2, 8, 3, 0, 9, 4];
const verhoeffD = (j, k) => (j < 5 ? (j + k) % 5 + (k < 5 ? 0 : 5) : (j - k + 5) % 5 + (k < 5 ? 5 : 0));
const verhoeffP = (i, n) => Array.from({ length: i % 8 }).reduce((x) => VERHOEFF_P1[x], n);
const verhoeffValid = (digits) => [...digits].reverse().reduce((c, d, i) => verhoeffD(c, verhoeffP(i, Number(d))), 0) === 0;

/** Indian PAN — 5 letters, 4 digits, 1 letter. See regex.mjs. */
const PAN = /^[A-Z]{5}\d{4}[A-Z]$/;

/** TAN — 4 letters, 5 digits, 1 letter. See regex.mjs. */
const TAN = /^[A-Z]{4}\d{5}[A-Z]$/;

/** GST SAC — 6 digits starting 99. See regex.mjs. */
const SAC_CODE = /^99\d{4}$/;

/** Characters of a tax invoice serial number. See regex.mjs. */
const INVOICE_SERIAL_CHARS = /^[A-Za-z0-9/-]*$/;
/** The name on a bank account. See regex.mjs. */
const ACCOUNT_HOLDER_NAME = /^[A-Za-z]+(?: [A-Za-z]+)*$/;

/** EPFO UAN — 12 digits. See regex.mjs. */
const UAN = /^\d{12}$/;

/** FSSAI licence / registration number — 14 digits. See regex.mjs. */
const FSSAI_NUMBER = /^\d{14}$/;

/** A product's barcode value — 1 to 64 printable characters, no spaces. See regex.mjs. */
const BARCODE = /^[!-~]{1,64}$/;

/** A YouTube video link; group 1 is the video id. See regex.mjs. */
const YOUTUBE_VIDEO_PATH = String.raw`(?:youtube\.com\/(?:watch\?(?:[\w%.=-]*&)?v=|(?:shorts|embed|live)\/)|youtu\.be\/)`;
const YOUTUBE_URL = new RegExp(
  String.raw`^https?:\/\/(?:[a-z]+\.)?${YOUTUBE_VIDEO_PATH}([\w-]{11})(?:[?&#]\S*)?$`,
  'i',
);

/** A Google Meet meeting link the note taker joins. See regex.mjs. */
const GOOGLE_MEET_URL = /^https:\/\/meet\.google\.com\/[a-z]{3}-[a-z]{4}-[a-z]{3}(\?[^\s#]*)?$/;

/**
 * A Duncit referral code — the `DUN-` prefix and six uppercase hex characters,
 * exactly what the server generates (referral.service `generateCode`).
 *
 * Shared because the signup box on mWeb and the one in the native app must
 * agree on it, and because a typed code is now the ONLY way one is redeemed.
 */
const REFERRAL_CODE = /^DUN-[0-9A-F]{6}$/;

/**
 * A coupon code as it is stored: 3–30 characters of `A-Z`, `0-9`, `-` and `_`,
 * starting on a letter or digit. See regex.mjs for the full note.
 */
const COUPON_CODE = /^[A-Z0-9][A-Z0-9_-]{2,29}$/;

/** A printed gift card's 9-digit number, first digit 1–9 — digits-only value. See regex.mjs for the full note. */
const PHYSICAL_GIFT_CARD_NUMBER = /^[1-9]\d{8}$/;

/** The 16-digit passcode under a printed card's scratch panel — digits-only value. See regex.mjs. */
const PHYSICAL_GIFT_CARD_PASSCODE = /^\d{16}$/;

/**
 * A GA4 measurement id — `G-` and the data stream's alphanumeric suffix
 * (G-XXXXXXXXXX), as Google Analytics → Admin → Data streams shows it. The
 * server checks the same shape before Analytics → Google Analytics saves a tag.
 */
const GA_MEASUREMENT_ID = /^G-[A-Z\d]{6,16}$/;

/**
 * A Meta Pixel (dataset) ID — the digits Meta Events Manager shows for it. The
 * pet store's console and server check it before the store loads the pixel.
 */
const META_PIXEL_ID = /^\d{8,20}$/;

/** One DNS label: letters, digits and inner hyphens, 1–63 characters. See regex.mjs for the full note. */
const HOSTNAME_LABEL = /^(?!-)[a-z\d-]{1,63}(?<!-)$/i;

/** The longest name DNS can carry, in characters. */
const MAX_HOSTNAME = 253;

/**
 * A Duncit @handle — the thing that stands in for a Mongo id in a profile URL.
 * Lowercase letters, digits and single hyphens, 3–30 characters, starting and
 * ending on an alphanumeric. See regex.mjs for the full note.
 */
const USERNAME = /^(?=.{3,30}$)[a-z0-9]+(?:-[a-z0-9]+)*$/;

/** A URL slug such as `summer-meetups-2026`. See regex.mjs for the full note. */
const URL_SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
/**
 * What separates one word from the next in any script: everything that is not a letter,
 * a combining mark or a digit. For `split`, so a slug keeps Hindi and accented words whole.
 */
const WORD_SEPARATORS = /[^\p{L}\p{M}\p{N}]+/u;
/** The weight written in a pack size's label — `400 g`, `1.5 kg`, `Maroon 3KG`. Group 1 is the number, group 2 the unit. Bounded — linear. */
const PACK_WEIGHT = /(\d{1,5}(?:\.\d{1,3})?) ?(kg|g)\b/i;
/** A Vobiz voice application's name. See regex.mjs for the full note. */
const VOBIZ_APP_NAME = /^[A-Za-z0-9_-]{1,64}$/;
const ISO_COUNTRY_CODE = /^[A-Z]{2}$/;
const ISO_CURRENCY_CODE = /^[A-Z]{3}$/;
/** A Venue Smart table's name. See regex.mjs for the full note. */
const CLOCK_TIME = /^(?:[01]\d|2[0-3]):[0-5]\d$/;
/** A Slack channel id or name. See regex.mjs for the full note. */
const SLACK_CHANNEL = /^#?[A-Za-z0-9][A-Za-z0-9._-]{0,79}$/;
const VENUE_TABLE_LABEL = /^[A-Za-z0-9][A-Za-z0-9 _-]*$/;
const DATABASE_COPY_NAME = /^[a-z0-9][a-z0-9_]{0,39}$/;
/**
 * A hex colour as design data stores it: `#rgb` or `#rrggbb` (case-insensitive).
 * No alpha form — a festive look fades colours itself — and no named colours.
 */
const HEX_COLOR = /^#(?:[\da-fA-F]{3}|[\da-fA-F]{6})$/;
/**
 * SVG path data (the `d` attribute): only path commands, numbers, signs,
 * exponents, separators and whitespace — nothing a renderer could fetch or run.
 * One character class, so it is linear.
 */
const SVG_PATH_DATA = /^[MmLlHhVvCcSsQqTtAaZz\d\s.,eE+-]+$/;

/** A social-network handle such as `duncit.events`, without the `@`. See regex.mjs. */
const SOCIAL_HANDLE = /^[A-Za-z0-9._-]{1,100}$/;

/** An Instagram username without the `@` — 1–30 letters, digits, `_` and inner single dots. See regex.mjs. */
const INSTAGRAM_HANDLE = /^[A-Za-z0-9_](?:[A-Za-z0-9_]|\.(?=[A-Za-z0-9_])){0,29}$/;

/** An Instagram hashtag without the `#` — letters of any script, digits and `_`, 1–100, not digits alone. See regex.mjs. */
const INSTAGRAM_HASHTAG = /^(?=[\p{L}\p{M}\p{N}_]*[\p{L}\p{M}_])[\p{L}\p{M}\p{N}_]{1,100}$/u;

/** A 3–30 character handle of lowercase letters, digits and inner underscores — `run_club`. See regex.mjs. */
const UNDERSCORE_HANDLE = /^[a-z0-9][a-z0-9_]{1,28}[a-z0-9]$/;

/** A website page path: `/`, `/about`, `/safety/tools`. See regex.mjs. */
const SITE_PATH = /^\/(?:[a-z0-9]+(?:[-/][a-z0-9]+)*)?$/;

/** A design token's name: a CSS custom property like `--color-primary`. See regex.mjs. */
const CSS_VARIABLE = /^--[a-z0-9-]{1,60}$/;

/** A font family name like `Plus Jakarta Sans`. See regex.mjs. */
const FONT_FAMILY = /^[A-Za-z0-9][A-Za-z0-9 -]{0,79}$/;

/** A `<meta>` name or property like `og:locale`. See regex.mjs. */
const META_NAME = /^[A-Za-z][\w:.-]{0,79}$/;

/** A payment transaction reference — Razorpay `pay_…`, a UTR or RRN: 6–40 letters, digits, `_` or `-`. See regex.mjs. */
const PAYMENT_TRANSACTION_ID = /^[A-Za-z0-9_-]{6,40}$/;

/** An Apple Developer Team ID: exactly 10 upper-case letters or digits. See regex.mjs. */
const APPLE_TEAM_ID = /^[A-Z0-9]{10}$/;

/** A Media Manager folder path: `/` or `/Reports/2026`, up to 8 segments of 1–60 letters, digits, spaces, `.`, `_` or `-`. Segments cannot contain `/`, so the bounded repeats cannot overlap and the match is linear. */
const FOLDER_PATH = /^\/(?:[\w .-]{1,60}(?:\/[\w .-]{1,60}){0,7})?$/;

/** An AI provider model id such as `gpt-4o-mini` or `text-embedding-3-small`: 1–80 letters, digits, `.`, `_`, `:` or `-`. One class, bounded count — linear. */
const AI_MODEL_ID = /^[A-Za-z0-9._:-]{1,80}$/;

/** A GitHub owner or repository name, e.g. `duncit-all`: 1–100 letters, digits, `.`, `_` or `-`. One class, bounded count — linear. */
const GITHUB_NAME = /^[A-Za-z0-9_.-]{1,100}$/;

/** A git branch name such as `staging` or `feature/intel`: 1–200 letters, digits, `.`, `_`, `/` or `-`. One class, bounded count — linear. */
const GIT_BRANCH = /^[A-Za-z0-9._/-]{1,200}$/;

/** A MongoDB collection name Duncit Intel may read, e.g. `pods`: 1–120 letters, digits, `.`, `_` or `-`, never a `system.` collection. One class, bounded count — linear. */
const MONGO_COLLECTION = /^(?!system\.)[A-Za-z0-9_.-]{1,120}$/;

/** A MongoDB database name, e.g. `duncit`: 1–64 letters, digits, `_` or `-`. One class, bounded count — linear. */
const MONGO_DATABASE = /^[A-Za-z0-9_-]{1,64}$/;

/** A MongoDB connection string (Atlas mongodb+srv:// or mongodb://), no whitespace. See regex.mjs. */
const MONGO_URI = /^mongodb(?:\+srv)?:\/\/\S{3,2000}$/;

/** A database host: DNS name, Docker service name or IPv4 — 1–253 letters, digits, `.` or `-`. See regex.mjs. */
const DB_HOST = /^[A-Za-z0-9.-]{1,253}$/;

/** A leave type's short code: a capital letter, then up to 11 capitals, digits or `_`. See regex.mjs. */
const LEAVE_CODE = /^[A-Z][A-Z0-9_]{0,11}$/;

/** A calendar month as `YYYY-MM`, month 01–12. See regex.mjs. */
const MONTH_KEY = /^\d{4}-(?:0[1-9]|1[0-2])$/;
const PLAY_ORGANIZATION_ID = /^[A-Z][A-Za-z0-9]{5,19}$/;
const APPLE_ORGANIZATION_ID = /^[A-Za-z0-9]{4,20}$/;
/** An AiSensy Project ID: 24 hex characters. See regex.mjs. */
const AISENSY_PROJECT_ID = /^[\da-f]{24}$/i;
/** A WhatsApp chat: a full number with country code or a person/group/privacy/channel/broadcast JID. See regex.mjs. */
const WHATSAPP_CHAT_ID = /^(?:\+?[1-9]\d{7,14}|[0-9a-z][\w.:-]{0,63}@(?:c\.us|s\.whatsapp\.net|g\.us|lid|newsletter|broadcast))$/i;
/** A WhatsApp number: country code + number, 8–15 digits, optional leading +. See regex.mjs. */
const WHATSAPP_NUMBER = /^\+?[1-9]\d{7,14}$/;
/** A variable an automation step stores. See regex.mjs. */
const FLOW_VARIABLE_NAME = /^[A-Za-z_]\w{0,63}$/;
/** A whole field that is one {{variable}} token. See regex.mjs. */
const FLOW_VARIABLE_TOKEN = /^\{\{[\w.]+\}\}$/;
const BLANK_IN_BRACKETS =/\[(?!\d{1,4}\])[^[\]\n]{1,60}\]/;
const BLANK_IN_BRACES = /\{{1,2}[^{}\n]{1,60}\}{1,2}/;
const BLANK_IN_ANGLES = /<[A-Za-z][^<>\n]{0,59}>/;
const BLANK_RULE = /_{3,}|\bX{4,}\b/;
const PLACEHOLDER = new RegExp([BLANK_IN_BRACKETS, BLANK_IN_BRACES, BLANK_IN_ANGLES, BLANK_RULE].map(({ source }) => source).join('|'));

/** Keep only the digits in a string. See regex.mjs for the full note. */
const toDigits = (v) => String(v ?? '').replaceAll(NON_DIGITS, '');

/**
 * Only the characters a phone number is written with: digits, "+", spaces,
 * brackets and dashes. It says what somebody is typing into a box that takes a
 * number or an email, not whether the number is real (PHONE_INTL does that).
 */
const PHONE_TYPING = /^[+\d\s()-]+$/;
/** An ID number upper-cased, spaces/slashes/dashes dropped. See regex.mjs. */
const toIdNumber = (v) => String(v ?? '').toUpperCase().replaceAll(ID_NUMBER_SEPARATORS, '');

module.exports = {
  PHONE_NUMBER,
  PHONE_NUMBER_IN,
  DIAL_CODE,
  PINCODE,
  OTP_6,
  EMAIL,
  DIGITS,
  PHONE_INTL,
  PHONE_INTL_PLUS,
  PHONE_TYPING,
  PHONE_E164,
  PINCODE_LOOSE,
  IFSC,
  UPI_ID,
  BANK_ACCOUNT_NUMBER,
  HTTPS_URL,
  RICH_TEXT_LINK,
  YEAR_4,
  BRAND_UPI_ID,
  HSN_CODE,
  GSTIN,
  PAN,
  TAN,
  SAC_CODE,
  INVOICE_SERIAL_CHARS,
  ACCOUNT_HOLDER_NAME,
  AADHAAR,
  DRIVING_LICENCE,
  VOTER_ID,
  PASSPORT_NUMBER,
  ELECTRICITY_CONSUMER_NUMBER,
  UAN,
  FSSAI_NUMBER,
  BARCODE,
  YOUTUBE_URL,
  GOOGLE_MEET_URL,
  PERSON_NAME,
  REFERRAL_CODE,
  COUPON_CODE,
  PHYSICAL_GIFT_CARD_NUMBER,
  PHYSICAL_GIFT_CARD_PASSCODE,
  GA_MEASUREMENT_ID,
  META_PIXEL_ID,
  HOSTNAME_LABEL,
  USERNAME,
  URL_SLUG,
  WORD_SEPARATORS,
  PACK_WEIGHT,
  VOBIZ_APP_NAME,
  ISO_COUNTRY_CODE,
  ISO_CURRENCY_CODE,
  CLOCK_TIME,
  SLACK_CHANNEL,
  VENUE_TABLE_LABEL,
  DATABASE_COPY_NAME,
  HEX_COLOR,
  SVG_PATH_DATA,
  SOCIAL_HANDLE,
  INSTAGRAM_HANDLE,
  INSTAGRAM_HASHTAG,
  UNDERSCORE_HANDLE,
  SITE_PATH,
  CSS_VARIABLE,
  FONT_FAMILY,
  META_NAME,
  PAYMENT_TRANSACTION_ID,
  APPLE_TEAM_ID,
  FOLDER_PATH,
  AI_MODEL_ID,
  GITHUB_NAME,
  GIT_BRANCH,
  MONGO_COLLECTION,
  MONGO_DATABASE,
  MONGO_URI,
  DB_HOST,
  LEAVE_CODE,
  MONTH_KEY,
  PLAY_ORGANIZATION_ID,
  APPLE_ORGANIZATION_ID,
  WHATSAPP_CHAT_ID,
  AISENSY_PROJECT_ID,
  WHATSAPP_NUMBER,
  FLOW_VARIABLE_NAME,
  FLOW_VARIABLE_TOKEN,
  PLACEHOLDER,
  toDigits,
  toIdNumber,
  isPhoneNumber: (v) => PHONE_NUMBER.test(v),
  isPincode: (v) => PINCODE.test(v),
  isEmail: (v) => EMAIL.test(v),
  isOtp: (v) => OTP_6.test(v),
  isPhoneIntl: (v) => PHONE_INTL.test(v),
  isPhoneE164: (v) => PHONE_E164.test(v),
  isPincodeLoose: (v) => PINCODE_LOOSE.test(v),
  isIfsc: (v) => IFSC.test(v),
  isUpiId: (v) => UPI_ID.test(v),
  isBankAccountNumber: (v) => BANK_ACCOUNT_NUMBER.test(v),
  isGstin: (v) => GSTIN.test(v),
  isPan: (v) => PAN.test(v),
  isTan: (v) => TAN.test(v),
  isAadhaar: (v) => AADHAAR.test(v) && verhoeffValid(v),
  isElectricityConsumerNumber: (v) => ELECTRICITY_CONSUMER_NUMBER.test(v),
  isPassportNumber: (v) => PASSPORT_NUMBER.test(v),
  isVoterId: (v) => VOTER_ID.test(v),
  isDrivingLicence: (v) => DRIVING_LICENCE.test(v),
  isUan: (v) => UAN.test(v),
  isFssaiNumber: (v) => FSSAI_NUMBER.test(v),
  isBarcode: (v) => BARCODE.test(v),
  isYoutubeUrl: (v) => YOUTUBE_URL.test(v),
  isGoogleMeetUrl: (v) => GOOGLE_MEET_URL.test(v),
  isPersonName: (v) => PERSON_NAME.test(v),
  isReferralCode: (v) => REFERRAL_CODE.test(v),
  isCouponCode: (v) => COUPON_CODE.test(v),
  isPhysicalGiftCardNumber: (v) => PHYSICAL_GIFT_CARD_NUMBER.test(toDigits(v)),
  isPhysicalGiftCardPasscode: (v) => PHYSICAL_GIFT_CARD_PASSCODE.test(toDigits(v)),
  isUsername: (v) => USERNAME.test(v),
  isUrlSlug: (v) => URL_SLUG.test(v),
  isVobizAppName: (v) => VOBIZ_APP_NAME.test(v),
  isIsoCountryCode: (v) => ISO_COUNTRY_CODE.test(v),
  isIsoCurrencyCode: (v) => ISO_CURRENCY_CODE.test(v),
  isClockTime: (v) => CLOCK_TIME.test(v),
  isSlackChannel: (v) => SLACK_CHANNEL.test(v),
  isVenueTableLabel: (v) => VENUE_TABLE_LABEL.test(v),
  isDatabaseCopyName: (v) => DATABASE_COPY_NAME.test(v),
  isHexColor: (v) => HEX_COLOR.test(v),
  isSvgPathData: (v) => SVG_PATH_DATA.test(v),
  isSocialHandle: (v) => SOCIAL_HANDLE.test(v),
  isInstagramHandle: (v) => INSTAGRAM_HANDLE.test(v),
  isInstagramHashtag: (v) => INSTAGRAM_HASHTAG.test(v),
  isUnderscoreHandle: (v) => UNDERSCORE_HANDLE.test(v),
  isSitePath: (v) => SITE_PATH.test(v),
  isCssVariable: (v) => CSS_VARIABLE.test(v),
  isFontFamily: (v) => FONT_FAMILY.test(v),
  isMetaName: (v) => META_NAME.test(v),
  isPaymentTransactionId: (v) => PAYMENT_TRANSACTION_ID.test(v),
  isAppleTeamId: (v) => APPLE_TEAM_ID.test(v),
  isFolderPath: (v) => FOLDER_PATH.test(v),
  isAiModelId: (v) => AI_MODEL_ID.test(v),
  isGithubName: (v) => GITHUB_NAME.test(v),
  isGitBranch: (v) => GIT_BRANCH.test(v),
  isMongoCollection: (v) => MONGO_COLLECTION.test(v),
  isMongoDatabase: (v) => MONGO_DATABASE.test(v),
  isMongoUri: (v) => MONGO_URI.test(v),
  isDbHost: (v) => DB_HOST.test(v),
  isLeaveCode: (v) => LEAVE_CODE.test(v),
  isMonthKey: (v) => MONTH_KEY.test(v),
  isPlayOrganizationId: (v) => PLAY_ORGANIZATION_ID.test(v),
  isAppleOrganizationId: (v) => APPLE_ORGANIZATION_ID.test(v),
  isWhatsappChatId: (v) => WHATSAPP_CHAT_ID.test(v),
  isAisensyProjectId: (v) => AISENSY_PROJECT_ID.test(v),
  isWhatsappNumber: (v) => WHATSAPP_NUMBER.test(v),
  isFlowVariableName: (v) => FLOW_VARIABLE_NAME.test(v),
  isFlowVariableToken: (v) => FLOW_VARIABLE_TOKEN.test(v),
  hasPlaceholder: (v) => PLACEHOLDER.test(v),
  isHostname: (v) => {
    const name = String(v ?? '').replace(/\.$/, '');
    const labels = name.split('.');
    return name.length <= MAX_HOSTNAME && labels.length >= 2 && labels.every((label) => HOSTNAME_LABEL.test(label));
  },
};
