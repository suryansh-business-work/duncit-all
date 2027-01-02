// @duncit/regex — shared regex patterns + validators. Keep in sync with regex.mjs/regex.cjs.

/** Exactly 10 digits — an Indian mobile number WITHOUT the country/dial code. */
export const PHONE_NUMBER: RegExp;
/** Stricter Indian mobile: 10 digits starting 6–9. */
export const PHONE_NUMBER_IN: RegExp;
/** Country/dial code such as `+91` (optional `+`, 1–4 digits). */
export const DIAL_CODE: RegExp;
/** Indian 6-digit PIN code (first digit 1–9). */
export const PINCODE: RegExp;
/** 6-digit numeric OTP. */
export const OTP_6: RegExp;
/** Pragmatic email pattern (no spaces, one `@`, a dotted domain). */
export const EMAIL: RegExp;
/** One or more digits, nothing else. */
export const DIGITS: RegExp;

/**
 * Keep only the digits in a string.
 *
 * The rule behind every number-only box: a phone field is typed into, pasted
 * into and autofilled, and the last two are how letters get in. Applied on
 * change, it makes "digits only" a property of the input rather than a message
 * shown after the fact.
 */
export function toDigits(value: unknown): string;
/** An ID document number as stored: upper case, spaces, slashes and dashes removed. */
export function toIdNumber(value: unknown): string;

/** Phone digits only, 6–15 long — the ITU E.164 range without a dial code. */
export const PHONE_INTL: RegExp;
/** Only the characters a phone number is typed with: is this a number or an address? */
export const PHONE_TYPING: RegExp;
/** {@link PHONE_INTL} tolerating a leading `+` for a pasted full number. */
export const PHONE_INTL_PLUS: RegExp;
/** A full international number in E.164: `+`, then 7–15 digits, never starting with 0 (`+14155552671`). */
export const PHONE_E164: RegExp;
/** Postal code, 4–10 digits — non-Indian addresses included. */
export const PINCODE_LOOSE: RegExp;

/** Indian bank IFSC: 4 letters, a literal `0`, then 6 alphanumerics. */
export const IFSC: RegExp;
/** UPI VPA such as `name@bank`. */
export const UPI_ID: RegExp;
/** Bank account number: 6–18 digits. */
export const BANK_ACCOUNT_NUMBER: RegExp;
/** A secure absolute link — what a vendor API address must be (ShipRocket's sandbox URL). */
export const HTTPS_URL: RegExp;
/** A link rich text may carry: a complete http, https, mailto or tel address. */
export const RICH_TEXT_LINK: RegExp;
/** A four-digit calendar year, as a brand types the year it was established. */
export const YEAR_4: RegExp;
/** A brand's payout UPI id as the Partner brand wizard accepts it — looser than UPI_ID on purpose. */
export const BRAND_UPI_ID: RegExp;
/** A GST HSN code: 4 to 8 digits (pet food 2309, toys 9503) — what a product listing carries. */
export const HSN_CODE: RegExp;
/**
 * GSTIN — 15 characters, with the literal `Z` in position 14. The only correct
 * pattern; mWeb checkout's 14-character variant rejects every valid GSTIN.
 */
export const GSTIN: RegExp;
/** Indian PAN (Permanent Account Number) — 5 letters, 4 digits, 1 letter, uppercase. */
export const PAN: RegExp;
/** TAN (Tax Deduction Account Number) — 4 letters, 5 digits, 1 letter, uppercase. */
export const TAN: RegExp;
/** GST SAC — 6 digits starting 99. */
export const SAC_CODE: RegExp;
/** Characters of a tax invoice serial number: letters, numerals, hyphen and slash. */
export const INVOICE_SERIAL_CHARS: RegExp;
/** The name on a bank account: words of letters, one space apart. */
export const ACCOUNT_HOLDER_NAME: RegExp;
/** Aadhaar number shape — 12 digits, first 2–9. Use isAadhaar for the checksum too. */
export const AADHAAR: RegExp;
/** Indian driving licence, separators removed — `MH0220080012345` (state, RTO, year, serial). */
export const DRIVING_LICENCE: RegExp;
/** Voter ID (EPIC) — 3 letters, 7 digits. */
export const VOTER_ID: RegExp;
/** Indian passport number — a letter (not Q/X/Z) and 7 digits, first and last not 0. */
export const PASSPORT_NUMBER: RegExp;
/** Electricity consumer / account number — 6–20 letters and digits, separators removed. */
export const ELECTRICITY_CONSUMER_NUMBER: RegExp;
/** EPFO UAN (Universal Account Number) — exactly 12 digits. */
export const UAN: RegExp;
/** FSSAI licence / registration number — exactly 14 digits. */
export const FSSAI_NUMBER: RegExp;
/** A product's barcode value — 1 to 64 printable characters, no spaces. */
export const BARCODE: RegExp;
/**
 * A YouTube video link (watch, shorts, embed, live or youtu.be). Group 1 is
 * the 11-character video id.
 */
export const YOUTUBE_URL: RegExp;
/**
 * A Google Meet meeting link — https://meet.google.com/abc-defg-hij, with an
 * optional query and no fragment: the only kind the note taker bot joins.
 */
export const GOOGLE_MEET_URL: RegExp;
/**
 * A human name: letters, spaces, apostrophes (straight or typographic) and
 * periods, starting with a letter. Rejects digits, underscores and emoji.
 */
export const PERSON_NAME: RegExp;
/** A Duncit referral code — `DUN-` and six uppercase hex characters. */
export const REFERRAL_CODE: RegExp;
/**
 * A coupon code as it is stored: 3–30 characters of `A-Z`, `0-9`, `-` and `_`,
 * starting on a letter or digit. Case-sensitive — upper-case the input first.
 */
export const COUPON_CODE: RegExp;
/**
 * A printed gift card's number — 9 digits, the first one 1–9. Applied to the
 * digits-only value: strip spaces and dashes with {@link toDigits} first.
 */
export const PHYSICAL_GIFT_CARD_NUMBER: RegExp;
/**
 * The passcode under a printed card's scratch panel — 16 digits, printed as
 * `XXXX-XXXX-XXXX-XXXX`. Applied to the digits-only value.
 */
export const PHYSICAL_GIFT_CARD_PASSCODE: RegExp;
/** A GA4 measurement id — `G-` and the stream's alphanumeric suffix (G-XXXXXXXXXX). */
export const GA_MEASUREMENT_ID: RegExp;
/** A Meta Pixel (dataset) ID: digits only. */
export const META_PIXEL_ID: RegExp;
/** One DNS label: letters, digits and inner hyphens, 1–63 characters, no leading or trailing hyphen. */
export const HOSTNAME_LABEL: RegExp;

export function isPhoneNumber(value: string): boolean;
export function isPincode(value: string): boolean;
export function isEmail(value: string): boolean;
export function isOtp(value: string): boolean;
export function isPhoneIntl(value: string): boolean;
export function isPhoneE164(value: string): boolean;
export function isPincodeLoose(value: string): boolean;
export function isIfsc(value: string): boolean;
export function isUpiId(value: string): boolean;
export function isBankAccountNumber(value: string): boolean;
/** Strict GSTIN check — see the {@link GSTIN} note before using it at checkout. */
export function isGstin(value: string): boolean;
/** PAN shape check — uppercase, 10 characters. */
export function isPan(value: string): boolean;
/** TAN shape check — uppercase, 10 characters. */
export function isTan(value: string): boolean;
/** Aadhaar check — 12-digit shape and a valid Verhoeff checksum. */
export function isAadhaar(value: string): boolean;
/** Driving licence check — clean with toIdNumber first. */
export function isDrivingLicence(value: string): boolean;
/** Voter ID (EPIC) check — clean with toIdNumber first. */
export function isVoterId(value: string): boolean;
/** Passport number check — clean with toIdNumber first. */
export function isPassportNumber(value: string): boolean;
/** Electricity consumer number check — clean with toIdNumber first. */
export function isElectricityConsumerNumber(value: string): boolean;
/** UAN shape check — 12 digits. */
export function isUan(value: string): boolean;
/** FSSAI number shape check — 14 digits. */
export function isFssaiNumber(value: string): boolean;
/** Barcode value shape check — 1 to 64 printable characters, no spaces. */
export function isBarcode(value: string): boolean;
/** True for a YouTube video link the players can embed. */
export function isYoutubeUrl(value: string): boolean;
/** True for a Google Meet meeting link the note taker can join. */
export function isGoogleMeetUrl(value: string): boolean;
/** Person-name shape check — letters, spaces, apostrophes and periods only. */
export function isPersonName(value: string): boolean;
/** Referral-code shape check. Case-sensitive: upper-case before calling it. */
export function isReferralCode(value: string): boolean;
/** Coupon-code shape check. Case-sensitive: upper-case before calling it. */
export function isCouponCode(value: string): boolean;
/** Printed gift card number check. Every non-digit is dropped first ({@link toDigits}). */
export function isPhysicalGiftCardNumber(value: string): boolean;
/** Printed gift card passcode check. Every non-digit is dropped first ({@link toDigits}). */
export function isPhysicalGiftCardPasscode(value: string): boolean;
/**
 * A Duncit @handle: lowercase letters, digits and single hyphens, 3–30
 * characters, starting and ending on an alphanumeric. It goes into
 * `duncit.com/u/<username>`, so anything needing percent-encoding is rejected.
 */
export const USERNAME: RegExp;
/** Handle shape check. Lower-case before calling it — the pattern is strict. */
export function isUsername(value: string): boolean;
/**
 * A URL slug such as `summer-meetups-2026`: lowercase letters, digits and
 * single inner hyphens, any length.
 */
export const URL_SLUG: RegExp;
/** Slug shape check. Lower-case before calling it — the pattern is strict. */
export function isUrlSlug(value: string): boolean;
/** A Vobiz voice application's name: letters, digits, `-` and `_`, 1 to 64 long. */
export const VOBIZ_APP_NAME: RegExp;
/** Vobiz application name check. */
export function isVobizAppName(value: string): boolean;
/** A hex colour: `#rgb` or `#rrggbb`, case-insensitive. */
export const HEX_COLOR: RegExp;
/** Hex colour check. */
export function isHexColor(value: string): boolean;
/** SVG path data: only path commands, numbers and separators. */
export const SVG_PATH_DATA: RegExp;
/** Path-data shape check. */
export function isSvgPathData(value: string): boolean;
/**
 * A social-network handle such as `duncit.events`, stored without the `@` or
 * the site's address: letters, digits, `.`, `_` and `-`, 1–100 characters.
 */
export const SOCIAL_HANDLE: RegExp;
/** Social handle shape check. Strip a leading `@` first. */
export function isSocialHandle(value: string): boolean;
/**
 * An Instagram username without the `@`: letters, digits, `_` and `.`, 1–30
 * characters, no leading, trailing or doubled dot — what the Instagram API
 * accepts as a post collaborator.
 */
export const INSTAGRAM_HANDLE: RegExp;
/** Instagram username check. Strip a leading `@` first. */
export function isInstagramHandle(value: string): boolean;
/**
 * An Instagram hashtag without the `#`: letters of any script, digits and
 * `_`, 1–100 characters, not digits alone.
 */
export const INSTAGRAM_HASHTAG: RegExp;
/** Instagram hashtag check. Strip a leading `#` first. */
export function isInstagramHashtag(value: string): boolean;
/**
 * A handle of lowercase letters, digits and inner underscores, 3–30 characters,
 * starting and ending with a letter or digit — `run_club`.
 */
export const UNDERSCORE_HANDLE: RegExp;
/** Underscore handle shape check. Lower-case before calling it. */
export function isUnderscoreHandle(value: string): boolean;
/**
 * A website page path: `/` alone, or slug-shaped segments joined by single
 * slashes — `/about`, `/safety/tools`. No trailing slash, query or `..`.
 */
export const SITE_PATH: RegExp;
/** Page-path shape check. */
export function isSitePath(value: string): boolean;
/** A design token's name: a CSS custom property like `--color-primary`. */
export const CSS_VARIABLE: RegExp;
/** Design-token name shape check. */
export function isCssVariable(value: string): boolean;
/** A font family name like `Plus Jakarta Sans`: letters, digits, spaces and hyphens, 80 max. */
export const FONT_FAMILY: RegExp;
/** Font-family name shape check. */
export function isFontFamily(value: string): boolean;
/** An HTML `<meta>` name or property like `og:locale`: a letter, then letters, digits, `_ : . -`, 80 max. */
export const META_NAME: RegExp;
/** Meta name/property shape check. */
export function isMetaName(value: string): boolean;
/**
 * A payment transaction reference as a buyer copies it — a Razorpay `pay_…` id,
 * a bank UTR or an RRN: 6–40 letters, digits, `_` or `-`.
 */
export const PAYMENT_TRANSACTION_ID: RegExp;
/** Payment transaction-reference shape check. Trim before calling it. */
export function isPaymentTransactionId(value: string): boolean;
/** An Apple Developer Team ID, e.g. `A1B2C3D4E5`: exactly 10 upper-case letters or digits. */
export const APPLE_TEAM_ID: RegExp;
/** Apple Team ID shape check. Trim before calling it. */
export function isAppleTeamId(value: string): boolean;
/** A Media Manager folder path: `/` or `/Reports/2026`, up to 8 segments of 1–60 letters, digits, spaces, `.`, `_` or `-`. Segments cannot contain `/`, so the bounded repeats cannot overlap and the match is linear. */
export const FOLDER_PATH: RegExp;
/** FOLDER_PATH shape check. Trim before calling it. */
export function isFolderPath(value: string): boolean;
/** An AI provider model id such as `gpt-4o-mini` or `text-embedding-3-small`: 1–80 letters, digits, `.`, `_`, `:` or `-`. One class, bounded count — linear. */
export const AI_MODEL_ID: RegExp;
/** AI_MODEL_ID shape check. Trim before calling it. */
export function isAiModelId(value: string): boolean;
/** A GitHub owner or repository name, e.g. `duncit-all`: 1–100 letters, digits, `.`, `_` or `-`. One class, bounded count — linear. */
export const GITHUB_NAME: RegExp;
/** GITHUB_NAME shape check. Trim before calling it. */
export function isGithubName(value: string): boolean;
/** A git branch name such as `staging` or `feature/intel`: 1–200 letters, digits, `.`, `_`, `/` or `-`. One class, bounded count — linear. */
export const GIT_BRANCH: RegExp;
/** GIT_BRANCH shape check. Trim before calling it. */
export function isGitBranch(value: string): boolean;
/** A MongoDB collection name Duncit Intel may read, e.g. `pods`: 1–120 letters, digits, `.`, `_` or `-`, never a `system.` collection. One class, bounded count — linear. */
export const MONGO_COLLECTION: RegExp;
/** MONGO_COLLECTION shape check. Trim before calling it. */
export function isMongoCollection(value: string): boolean;
/** A MongoDB database name, e.g. `duncit`: 1–64 letters, digits, `_` or `-`. One class, bounded count — linear. */
export const MONGO_DATABASE: RegExp;
/** MONGO_DATABASE shape check. Trim before calling it. */
export function isMongoDatabase(value: string): boolean;
/** A MongoDB connection string — `mongodb+srv://…` (Atlas) or `mongodb://…`: the scheme, then 3–2000 non-whitespace characters. One class, bounded count — linear. */
export const MONGO_URI: RegExp;
/** MONGO_URI shape check. Trim before calling it. */
export function isMongoUri(value: string): boolean;
/** A database host — a DNS name, a Docker service name such as `duncit-mongo` or an IPv4 address: 1–253 letters, digits, `.` or `-`. One class, bounded count — linear. */
export const DB_HOST: RegExp;
/** DB_HOST shape check. Trim before calling it. */
export function isDbHost(value: string): boolean;
/** A leave type's short code such as `CL` or `SICK_2`: a capital letter, then up to 11 capitals, digits or `_`. One class, bounded count — linear. */
export const LEAVE_CODE: RegExp;
/** LEAVE_CODE shape check. Upper-case and trim before calling it. */
export function isLeaveCode(value: string): boolean;
/** A calendar month as `YYYY-MM`, month 01–12, e.g. `2026-11` (payroll and calendar months). Fixed length — linear. */
export const MONTH_KEY: RegExp;
/** MONTH_KEY shape check. */
export function isMonthKey(value: string): boolean;
/** A managed Google Play Organization ID such as `LC0123abcd`: a capital letter, then 5-19 letters or digits. */
export const PLAY_ORGANIZATION_ID: RegExp;
/** PLAY_ORGANIZATION_ID shape check. Trim before calling it. */
export function isPlayOrganizationId(value: string): boolean;
/** An Apple Business Organization ID: 4-20 letters or digits (no dots, no dashes). */
export const APPLE_ORGANIZATION_ID: RegExp;
/** APPLE_ORGANIZATION_ID shape check. Trim before calling it. */
export function isAppleOrganizationId(value: string): boolean;
/** A WhatsApp chat: a full number with country code (optional `+`) or a JID — `@c.us` / `@s.whatsapp.net`, `@g.us`, `@lid`, `@newsletter`, `@broadcast`. Case-insensitive, linear. */
export const WHATSAPP_CHAT_ID: RegExp;
/** WHATSAPP_CHAT_ID shape check. Trim before calling it. */
export function isWhatsappChatId(value: string): boolean;
/** An AiSensy Project ID: the 24 hex characters in the AiSensy dashboard URL, never the project name. */
export const AISENSY_PROJECT_ID: RegExp;
/** AISENSY_PROJECT_ID shape check. Trim before calling it. */
export function isAisensyProjectId(value: string): boolean;
/** A WhatsApp number: country code + number, 8–15 digits, never a leading zero, optional leading `+`. */
export const WHATSAPP_NUMBER: RegExp;
/** WHATSAPP_NUMBER shape check. Trim before calling it. */
export function isWhatsappNumber(value: string): boolean;
/** A variable an automation step stores: a letter or underscore, then up to 63 word characters (`ai_reply`). */
export const FLOW_VARIABLE_NAME: RegExp;
/** FLOW_VARIABLE_NAME shape check. Trim before calling it. */
export function isFlowVariableName(value: string): boolean;
/** A whole field that is one `{{variable}}` token, dotted paths included (`{{contact.photo}}`). */
export const FLOW_VARIABLE_TOKEN: RegExp;
/** FLOW_VARIABLE_TOKEN shape check. Trim before calling it. */
export function isFlowVariableToken(value: string): boolean;
/** Something left in a message to fill in: `[event date]`, `{name}`, `<link>`, `____` or `XXXX`. Unanchored. */
export const PLACEHOLDER: RegExp;
/** Whether a message still has something to fill in. */
export function hasPlaceholder(value: string): boolean;
/**
 * A fully-qualified hostname such as `ns1.example.com`: at least two labels,
 * each a {@link HOSTNAME_LABEL}, 253 characters at most. A trailing dot (the
 * root) is accepted. Case-insensitive, as DNS is.
 */
export function isHostname(value: string): boolean;
/** An ISO 3166-1 alpha-2 country code, upper case (`IN`). Upper-case before calling it. */
export const ISO_COUNTRY_CODE: RegExp;
/** Country-code shape check. */
export function isIsoCountryCode(value: string): boolean;
/** An ISO 4217 currency code, upper case (`INR`). Upper-case before calling it. */
export const ISO_CURRENCY_CODE: RegExp;
/** Currency-code shape check. */
export function isIsoCurrencyCode(value: string): boolean;
/** A time of day on a 24-hour clock, `00:00` to `23:59`, always two digits each side. */
export const CLOCK_TIME: RegExp;
/** Time-of-day shape check. */
export function isClockTime(value: string): boolean;
/** A Slack channel to post to: its id (`C0123ABCD`) or its name with or without the `#`; letters, digits, `.`, `_`, `-`, 80 at most. */
export const SLACK_CHANNEL: RegExp;
/** Slack-channel shape check. Trim before calling it. */
export function isSlackChannel(value: string): boolean;
/** A Venue Smart table's name (`T1`, `Patio 2`): letters, digits, spaces, `-`, `_`; starts with a letter or digit. Trim first; cap 12 separately. */
export const VENUE_TABLE_LABEL: RegExp;
/** Table-name shape check. */
export function isVenueTableLabel(value: string): boolean;

/** The name of a copy of a database: small letters, digits and `_`, 40 at most, starting with a letter or digit. */
export const DATABASE_COPY_NAME: RegExp;
/** Copy-name shape check. Trim before calling it. */
export function isDatabaseCopyName(value: string): boolean;

/**
 * What separates one word from the next in any script: everything that is not a letter,
 * a combining mark or a digit. For `split`, so a slug keeps Hindi and accented words whole.
 */
export const WORD_SEPARATORS: RegExp;

/** The weight written in a pack size's label — `400 g`, `1.5 kg`, `Maroon 3KG`. Group 1 is the number, group 2 the unit. Bounded — linear. */
export const PACK_WEIGHT: RegExp;
