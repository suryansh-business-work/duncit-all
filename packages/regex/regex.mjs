// @duncit/regex — shared regex patterns + validators. Framework-agnostic.
// Keep this file in exact sync with regex.cjs and regex.d.ts.
// None of these patterns use the `g` flag, so `.test()` is safe to reuse.

/** Exactly 10 digits — an Indian mobile number WITHOUT the country/dial code. */
export const PHONE_NUMBER = /^\d{10}$/;
/** Stricter Indian mobile: 10 digits starting 6–9. */
export const PHONE_NUMBER_IN = /^[6-9]\d{9}$/;
/** Country/dial code such as `+91` (optional `+`, 1–4 digits). */
export const DIAL_CODE = /^\+?\d{1,4}$/;
/** Indian 6-digit PIN code (first digit 1–9). */
export const PINCODE = /^[1-9]\d{5}$/;
/** 6-digit numeric OTP. */
export const OTP_6 = /^\d{6}$/;
/** Pragmatic email pattern (no spaces, one `@`, a dotted domain). Domain labels
 * exclude `.` so the `\.` separator never overlaps a label — linear, no ReDoS. */
export const EMAIL = /^[^\s@]+@[^\s@.]+(?:\.[^\s@.]+)+$/;
/** One or more digits, nothing else. */
export const DIGITS = /^\d+$/;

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

/* What toIdNumber drops from an ID number as printed: spaces, slashes and dashes. Not exported, for the same `g` reason. */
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
export const PHONE_INTL = /^\d{6,15}$/;
/** {@link PHONE_INTL} tolerating a leading `+` for a pasted full number. */
export const PHONE_INTL_PLUS = /^\+?\d{6,15}$/;
/** A full international number in E.164: `+`, then 7–15 digits, never starting with 0 (`+14155552671`). */
export const PHONE_E164 = /^\+[1-9]\d{6,14}$/;
/** Postal code, 4–10 digits — non-Indian addresses included. */
export const PINCODE_LOOSE = /^\d{4,10}$/;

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
export const PERSON_NAME = /^[A-Za-z][A-Za-z .'’]{0,79}$/;

// ---------------------------------------------------------------------------
// Payout / tax identifiers.
// ---------------------------------------------------------------------------

/** Indian bank IFSC: 4 letters, a literal `0`, then 6 alphanumerics. */
export const IFSC = /^[A-Z]{4}0[A-Z0-9]{6}$/;
/** UPI VPA such as `name@bank`. Bounded on both sides — linear, no ReDoS. */
export const UPI_ID = /^[A-Za-z0-9._-]{2,256}@[A-Za-z][A-Za-z0-9.-]{2,64}$/;
/** Bank account number: 6–18 digits (covers every Indian bank's format). */
export const BANK_ACCOUNT_NUMBER = /^\d{6,18}$/;
/** A secure absolute link — what a vendor API address must be (ShipRocket's sandbox URL). */
export const HTTPS_URL = /^https:\/\/\S+$/i;

/** A link rich text may carry: a complete http, https, mailto or tel address. */
export const RICH_TEXT_LINK = /^(?:https?:\/\/|mailto:|tel:)[^\s/]\S*$/i;
/** A four-digit calendar year, as a brand types the year it was established. */
export const YEAR_4 = /^\d{4}$/;
/**
 * A brand's payout UPI id as the Partner brand wizard has always accepted it: a
 * handle, `@`, then the bank's suffix. Looser than UPI_ID on purpose, so no
 * saved brand starts failing. Linear — no nested quantifiers.
 */
export const BRAND_UPI_ID = /^[\w.-]+@[\w-]+$/;
/** A GST HSN code: 4 to 8 digits (pet food 2309, toys 9503) — what a product listing carries. */
export const HSN_CODE = /^\d{4,8}$/;

/**
 * GSTIN — 15 characters: 2 state digits, the 10-character PAN (5 letters,
 * 4 digits, 1 letter), the entity code, a literal `Z`, then the checksum.
 *
 * This is the ONLY correct pattern, and it is what onboarding, venue
 * registration and `@duncit/forms` already use. mWeb checkout carries a
 * different one — `/^\d{2}[A-Z]{5}\d{4}[A-Z][\dA-Z]{2}$/` — which is not a
 * looser variant but a 14-character pattern, one short of a GSTIN. It rejects
 * every valid GSTIN, so that field cannot be filled in today. Migrating
 * checkout to this export is a bug fix, not a refactor; it is deliberately not
 * done here so the change lands with its own test and release note.
 */
export const GSTIN = /^\d{2}[A-Z]{5}\d{4}[A-Z][A-Z0-9]Z[A-Z0-9]$/;

/** Indian PAN (Permanent Account Number) — 5 letters, 4 digits, 1 letter, uppercase. */
export const PAN = /^[A-Z]{5}\d{4}[A-Z]$/;

/** TAN (Tax Deduction Account Number) — 4 letters, 5 digits, 1 letter, uppercase. */
export const TAN = /^[A-Z]{4}\d{5}[A-Z]$/;

/** A GST SAC (Services Accounting Code): 6 digits starting 99 (restaurant 996331). */
export const SAC_CODE = /^99\d{4}$/;

/** What a tax invoice serial number may hold: letters, numerals, hyphens and slashes (CGST Rules, rule 46(b)). */
export const INVOICE_SERIAL_CHARS = /^[A-Za-z0-9/-]*$/;

/**
 * The name on a bank account, as a payout form takes it: words of letters, one space
 * apart. Stricter than PERSON_NAME on purpose: no dots, digits or apostrophes.
 */
export const ACCOUNT_HOLDER_NAME = /^[A-Za-z]+(?: [A-Za-z]+)*$/;

/**
 * Aadhaar number shape — 12 digits, never starting with 0 or 1 (UIDAI does not
 * issue those). The shape alone accepts a typo; {@link isAadhaar} also runs the
 * Verhoeff checksum every Aadhaar number carries in its last digit.
 */
export const AADHAAR = /^[2-9]\d{11}$/;

/**
 * Indian driving licence number (Sarathi format), separators removed: 2-letter
 * state, 2-digit RTO, 4-digit issue year (19xx/20xx), 7-digit serial —
 * `MH-02 2008 0012345` is `MH0220080012345`. Clean with {@link toIdNumber} first.
 */
export const DRIVING_LICENCE = /^[A-Z]{2}\d{2}(?:19|20)\d{9}$/;

/** Voter ID (EPIC) number — 3 letters then 7 digits, `ABC1234567`. */
export const VOTER_ID = /^[A-Z]{3}\d{7}$/;

/** Indian passport number — a letter (not Q, X or Z) then 7 digits, first and last not 0, `K1234567`. */
export const PASSPORT_NUMBER = /^[A-PR-WY][1-9]\d{5}[1-9]$/;

/**
 * Electricity bill consumer / account number — every DISCOM prints its own
 * shape, so only 6–20 letters and digits once {@link toIdNumber} has removed
 * the spaces, slashes and dashes.
 */
export const ELECTRICITY_CONSUMER_NUMBER = /^[A-Z0-9]{6,20}$/;

/** EPFO UAN (Universal Account Number) — exactly 12 digits. */
export const UAN = /^\d{12}$/;

/**
 * FSSAI licence / registration number — exactly 14 digits. Indian food law
 * makes a food business print it on its menu, so a venue that serves food
 * stores it and the public menu shows it.
 */
export const FSSAI_NUMBER = /^\d{14}$/;

/**
 * What a product's barcode reads as — 1 to 64 printable characters, no spaces:
 * EAN, UPC, Code 128 and Code 39 numbers, and short QR payloads.
 */
export const BARCODE = /^[!-~]{1,64}$/;

/**
 * A YouTube video link — `youtube.com/watch?v=`, `/shorts/`, `/embed/`,
 * `/live/` or `youtu.be/`, bare or on one subdomain (www, m). Group 1 is the
 * 11-character video id. Every repeat is bounded by a class that cannot match
 * the token after it, so the pattern stays linear (no ReDoS).
 */
const YOUTUBE_VIDEO_PATH = String.raw`(?:youtube\.com\/(?:watch\?(?:[\w%.=-]*&)?v=|(?:shorts|embed|live)\/)|youtu\.be\/)`;
export const YOUTUBE_URL = new RegExp(
  String.raw`^https?:\/\/(?:[a-z]+\.)?${YOUTUBE_VIDEO_PATH}([\w-]{11})(?:[?&#]\S*)?$`,
  'i',
);

/**
 * A Google Meet meeting link — `https://meet.google.com/abc-defg-hij`, with an
 * optional query (`?authuser=0`) and nothing else: the only kind of meeting
 * the Duncit note taker bot joins. The server's notetaker schedule input
 * checks the same pattern. Linear: every part is a bounded class.
 */
export const GOOGLE_MEET_URL = /^https:\/\/meet\.google\.com\/[a-z]{3}-[a-z]{4}-[a-z]{3}(\?[^\s#]*)?$/;

/**
 * A Duncit referral code — the `DUN-` prefix and six uppercase hex characters,
 * exactly what the server generates (referral.service `generateCode`).
 *
 * Shared because the signup box on mWeb and the one in the native app must
 * agree on it, and because a typed code is now the ONLY way one is redeemed:
 * catching the shape here turns a mistyped code into an inline hint instead of
 * a failed signup.
 */
export const REFERRAL_CODE = /^DUN-[0-9A-F]{6}$/;

/**
 * A coupon code as it is stored: 3–30 characters of `A-Z`, `0-9`, `-` and `_`,
 * starting on a letter or digit. The server keeps the same shape for a finance
 * coupon (finance/coupon `coupon.validator`) and for a venue's food coupon
 * (venues/venueFood), so whoever types one learns a single rule.
 *
 * Case-sensitive on purpose — a code is upper-cased before it is stored or
 * looked up, so upper-case the input before testing it.
 */
export const COUPON_CODE = /^[A-Z0-9][A-Z0-9_-]{2,29}$/;

/**
 * A printed Duncit gift card's number — the 9 digits printed in the open on
 * the card, the first one 1–9 (no card is minted starting on 0, so a leading
 * zero is a typo). The server keeps the same shape (finance/physicalGiftCard).
 *
 * Applied to the DIGITS-ONLY value: a card is read off cardboard and typed with
 * spaces or dashes, so strip with {@link toDigits} first — exactly what
 * {@link isPhysicalGiftCardNumber} does.
 */
export const PHYSICAL_GIFT_CARD_NUMBER = /^[1-9]\d{8}$/;

/**
 * The passcode under a printed card's scratch panel — 16 digits, printed in
 * four groups (`XXXX-XXXX-XXXX-XXXX`). Applied to the DIGITS-ONLY value, like
 * {@link PHYSICAL_GIFT_CARD_NUMBER}.
 */
export const PHYSICAL_GIFT_CARD_PASSCODE = /^\d{16}$/;

/**
 * A GA4 measurement id — `G-` and the data stream's alphanumeric suffix
 * (G-XXXXXXXXXX), as Google Analytics → Admin → Data streams shows it. The
 * server checks the same shape before Analytics → Google Analytics saves a tag.
 */
export const GA_MEASUREMENT_ID = /^G-[A-Z\d]{6,16}$/;

/**
 * A Meta Pixel (dataset) ID — the digits Meta Events Manager shows for it. The
 * pet store's console and server check it before the store loads the pixel.
 */
export const META_PIXEL_ID = /^\d{8,20}$/;

/**
 * One DNS label — letters, digits and inner hyphens, 1–63 characters, never
 * starting or ending on a hyphen. The hyphen rules sit in a lookahead and a
 * lookbehind so the body is one character class and the pattern can never
 * backtrack.
 */
export const HOSTNAME_LABEL = /^(?!-)[a-z\d-]{1,63}(?<!-)$/i;

/** The longest name DNS can carry, in characters. */
const MAX_HOSTNAME = 253;

/**
 * Only the characters a phone number is written with: digits, "+", spaces,
 * brackets and dashes. It says what somebody is typing into a box that takes a
 * number or an email, not whether the number is real (PHONE_INTL does that).
 */
export const PHONE_TYPING = /^[+\d\s()-]+$/;

/**
 * Keep only the digits in a string.
 *
 * The rule behind every number-only box: a phone field is typed into, pasted
 * into and autofilled, and the last two are how letters get in. Applied on
 * change, it makes "digits only" a property of the input rather than a message
 * shown after the fact.
 */
export const toDigits = (v) => String(v ?? '').replaceAll(NON_DIGITS, '');

/**
 * An ID document number as stored: upper case, without the spaces, slashes and
 * dashes it is printed with. Run it before the driving licence, voter ID,
 * passport and electricity consumer checks.
 */
export const toIdNumber = (v) => String(v ?? '').toUpperCase().replaceAll(ID_NUMBER_SEPARATORS, '');

export const isPhoneNumber = (v) => PHONE_NUMBER.test(v);
export const isPincode = (v) => PINCODE.test(v);
export const isEmail = (v) => EMAIL.test(v);
export const isOtp = (v) => OTP_6.test(v);
export const isPhoneIntl = (v) => PHONE_INTL.test(v);
export const isPhoneE164 = (v) => PHONE_E164.test(v);
export const isPincodeLoose = (v) => PINCODE_LOOSE.test(v);
export const isIfsc = (v) => IFSC.test(v);
export const isUpiId = (v) => UPI_ID.test(v);
export const isBankAccountNumber = (v) => BANK_ACCOUNT_NUMBER.test(v);
/** Strict GSTIN check — see the {@link GSTIN} note before using it at checkout. */
export const isGstin = (v) => GSTIN.test(v);
/** PAN shape check — uppercase, 10 characters. */
export const isPan = (v) => PAN.test(v);
/** TAN shape check — uppercase, 10 characters. */
export const isTan = (v) => TAN.test(v);
/**
 * Verhoeff check, the digit UIDAI puts last in an Aadhaar number. d is the
 * dihedral group D5's multiplication; p applies the base permutation i times.
 */
const verhoeffD = (j, k) => (j < 5 ? (j + k) % 5 + (k < 5 ? 0 : 5) : (j - k + 5) % 5 + (k < 5 ? 5 : 0));
const VERHOEFF_P1 = [1, 5, 7, 6, 2, 8, 3, 0, 9, 4];
const verhoeffP = (i, n) => Array.from({ length: i % 8 }).reduce((x) => VERHOEFF_P1[x], n);
const verhoeffValid = (digits) => [...digits].reverse().reduce((c, d, i) => verhoeffD(c, verhoeffP(i, Number(d))), 0) === 0;
/** Aadhaar check — the 12-digit shape AND a valid Verhoeff checksum. Spaces are not stripped: clean first. */
export const isAadhaar = (v) => AADHAAR.test(v) && verhoeffValid(v);
/** Driving licence check. Clean with {@link toIdNumber} first. */
export const isDrivingLicence = (v) => DRIVING_LICENCE.test(v);
/** Voter ID (EPIC) check. Clean with {@link toIdNumber} first. */
export const isVoterId = (v) => VOTER_ID.test(v);
/** Indian passport number check. Clean with {@link toIdNumber} first. */
export const isPassportNumber = (v) => PASSPORT_NUMBER.test(v);
/** Electricity consumer number check. Clean with {@link toIdNumber} first. */
export const isElectricityConsumerNumber = (v) => ELECTRICITY_CONSUMER_NUMBER.test(v);
/** UAN shape check — 12 digits. */
export const isUan = (v) => UAN.test(v);
/** FSSAI number shape check — 14 digits. */
export const isFssaiNumber = (v) => FSSAI_NUMBER.test(v);
/** Barcode value shape check — 1 to 64 printable characters, no spaces. */
export const isBarcode = (v) => BARCODE.test(v);
/** True for a YouTube video link the players can embed. */
export const isYoutubeUrl = (v) => YOUTUBE_URL.test(v);
/** True for a Google Meet meeting link the note taker can join. */
export const isGoogleMeetUrl = (v) => GOOGLE_MEET_URL.test(v);
/** Person-name shape check — letters, spaces, apostrophes and periods only. */
export const isPersonName = (v) => PERSON_NAME.test(v);
/** Referral-code shape check. Case-sensitive: upper-case before calling it. */
export const isReferralCode = (v) => REFERRAL_CODE.test(v);
/** Coupon-code shape check. Case-sensitive: upper-case before calling it. */
export const isCouponCode = (v) => COUPON_CODE.test(v);
/** Printed gift card number check. Every non-digit is dropped first ({@link toDigits}). */
export const isPhysicalGiftCardNumber = (v) => PHYSICAL_GIFT_CARD_NUMBER.test(toDigits(v));
/** Printed gift card passcode check. Every non-digit is dropped first ({@link toDigits}). */
export const isPhysicalGiftCardPasscode = (v) => PHYSICAL_GIFT_CARD_PASSCODE.test(toDigits(v));

/**
 * A Duncit @handle — the thing that stands in for a Mongo id in a profile URL.
 *
 * Lowercase letters, digits and single hyphens, 3–30 characters, starting and
 * ending on an alphanumeric. Deliberately narrower than a display name: this
 * string goes into `duncit.com/u/<username>`, so anything that would need
 * percent-encoding (spaces, dots, unicode) is rejected rather than escaped —
 * an escaped handle is neither readable nor shareable, which is the whole
 * point of having one.
 *
 * The length bound lives in the lookahead so ONE pattern answers the whole
 * question, and each `-` must be followed by an alphanumeric, so `a--b` and a
 * trailing `-` are rejected without the pattern ever becoming ambiguous.
 */
export const USERNAME = /^(?=.{3,30}$)[a-z0-9]+(?:-[a-z0-9]+)*$/;

/** Handle shape check. Lower-case before calling it — the pattern is strict. */
export const isUsername = (v) => USERNAME.test(v);

/**
 * A URL slug — the last segment of a page or post address, such as
 * `summer-meetups-2026`. Lowercase letters, digits and single inner hyphens,
 * any length; the same shape as {@link USERNAME} without its 3–30 bound. Every
 * `-` must be followed by an alphanumeric, so the pattern can never backtrack.
 */
export const URL_SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

/** Slug shape check. Lower-case before calling it — the pattern is strict. */
export const isUrlSlug = (v) => URL_SLUG.test(v);

/**
 * A voice application's name on Vobiz (`app_name`): letters, digits, hyphens and
 * underscores only, 1 to 64 characters, as Vobiz's Applications API accepts it.
 */
export const VOBIZ_APP_NAME = /^[A-Za-z0-9_-]{1,64}$/;

/** Vobiz application name check. */
export const isVobizAppName = (v) => VOBIZ_APP_NAME.test(v);

/**
 * A hex colour as design data stores it: `#rgb` or `#rrggbb` (case-insensitive).
 * No alpha form — a festive look fades colours itself — and no named colours.
 */
export const HEX_COLOR = /^#(?:[\da-fA-F]{3}|[\da-fA-F]{6})$/;

/** Hex colour check. */
export const isHexColor = (v) => HEX_COLOR.test(v);

/**
 * SVG path data (the `d` attribute): only path commands, numbers, signs,
 * exponents, separators and whitespace — nothing a renderer could fetch or run.
 * One character class, so it is linear.
 */
export const SVG_PATH_DATA = /^[MmLlHhVvCcSsQqTtAaZz\d\s.,eE+-]+$/;

/** Path-data shape check (it does not prove the path draws anything). */
export const isSvgPathData = (v) => SVG_PATH_DATA.test(v);

/**
 * A social-network handle as a profile stores it — `duncit.events`,
 * `run_club-delhi` — with the leading `@` and the site's own address already
 * dropped (the client shows them as fixed prefixes). Letters, digits, `.`, `_`
 * and `-`, 1–100 characters: no `/`, `?` or spaces, so a pasted full link is
 * refused rather than stored half-cleaned. One character class, so it is linear.
 */
export const SOCIAL_HANDLE = /^[A-Za-z0-9._-]{1,100}$/;

/** Social handle shape check. Strip a leading `@` first. */
export const isSocialHandle = (v) => SOCIAL_HANDLE.test(v);

/**
 * An Instagram username as Instagram allows it — `duncit.events`, `run_club` —
 * without the `@`: letters, digits, `_` and `.`, 1–30 characters, never
 * starting or ending on a dot and never two dots in a row. Stricter than
 * {@link SOCIAL_HANDLE}, which also takes hyphens and 100 characters; this is
 * the shape the Instagram API accepts for a post's collaborators. A dot is only
 * taken when a non-dot follows it, so the pattern needs no backtracking.
 */
export const INSTAGRAM_HANDLE = /^[A-Za-z0-9_](?:[A-Za-z0-9_]|\.(?=[A-Za-z0-9_])){0,29}$/;

/** Instagram username check. Strip a leading `@` first. */
export const isInstagramHandle = (v) => INSTAGRAM_HANDLE.test(v);

/**
 * An Instagram hashtag without the `#` — `runclub`, `लखनऊ`, `dog_walks_2026`:
 * letters of any script (with their marks), digits and `_`, 1–100
 * characters, and at least one that is not a digit (Instagram makes no tag of
 * `2026` alone). No spaces, dots, hyphens or emoji — Instagram ends a hashtag
 * at any of them. What the hashtag search of Social Intelligence accepts.
 */
export const INSTAGRAM_HASHTAG = /^(?=[\p{L}\p{M}\p{N}_]*[\p{L}\p{M}_])[\p{L}\p{M}\p{N}_]{1,100}$/u;

/** Instagram hashtag check. Strip a leading `#` first. */
export const isInstagramHashtag = (v) => INSTAGRAM_HASHTAG.test(v);

/**
 * A handle made of lowercase letters, digits and inner underscores, 3–30
 * characters — `run_club`, `asha_rao2` — for products whose handles use `_`
 * where {@link USERNAME} uses `-` (Duncit Lite). It starts and ends with a
 * letter or digit. The middle run is bounded, so the pattern stays linear.
 */
export const UNDERSCORE_HANDLE = /^[a-z0-9][a-z0-9_]{1,28}[a-z0-9]$/;

/** Underscore handle shape check. Lower-case before calling it — the pattern is strict. */
export const isUnderscoreHandle = (v) => UNDERSCORE_HANDLE.test(v);

/**
 * A website page path: `/` alone, or `/` followed by {@link URL_SLUG}-shaped
 * segments joined by single slashes — `/about`, `/safety/tools`. No trailing
 * slash, no query, no `..`: the CMS stores ONE spelling of each address.
 * Written as alphanumeric runs joined by ONE `-` or `/`, which accepts exactly
 * the same strings as "slugs joined by slashes" with half the complexity.
 */
export const SITE_PATH = /^\/(?:[a-z0-9]+(?:[-/][a-z0-9]+)*)?$/;

/** Page-path shape check. */
export const isSitePath = (v) => SITE_PATH.test(v);

/**
 * A design token's name: a CSS custom property such as `--color-primary` —
 * `--` then 1–60 lowercase letters, digits or hyphens. Kept narrow on purpose:
 * the name is written straight into a `:root{}` rule on a public page.
 */
export const CSS_VARIABLE = /^--[a-z0-9-]{1,60}$/;

/** Design-token name shape check. */
export const isCssVariable = (v) => CSS_VARIABLE.test(v);

/**
 * A font family name the Website CMS writes into css and into Google Fonts'
 * css2 URL — `Plus Jakarta Sans`, `Inter`. A letter or digit first, then up
 * to 79 letters, digits, spaces and hyphens: no quotes, commas or semicolons,
 * so it can never close the `font-family: "<name>"` it is written into.
 */
export const FONT_FAMILY = /^[A-Za-z0-9][A-Za-z0-9 -]{0,79}$/;

/** Font-family name shape check. */
export const isFontFamily = (v) => FONT_FAMILY.test(v);

/**
 * An HTML `<meta>` name or property the Website CMS writes into a page head —
 * `robots`, `og:locale`, `twitter:site`. A letter first, then up to 79 letters,
 * digits, `_`, `:`, `.` or `-`: no quotes, spaces or `>`, so it can never
 * close the attribute it is written into.
 */
export const META_NAME = /^[A-Za-z][\w:.-]{0,79}$/;

/** Meta name/property shape check. */
export const isMetaName = (v) => META_NAME.test(v);

/**
 * A payment's transaction reference as a buyer copies it out of their bank or
 * UPI app — a Razorpay payment id (`pay_29QQoUBi66xm2f`), a bank UTR or an
 * RRN: 6–40 letters, digits, `_` or `-`. No spaces or punctuation, so a
 * pasted sentence is refused rather than filed. One character class with a
 * bounded count, so it is linear. The server judges a deduction claim with the
 * same pattern.
 */
export const PAYMENT_TRANSACTION_ID = /^[A-Za-z0-9_-]{6,40}$/;

/** Payment transaction-reference shape check. Trim before calling it. */
export const isPaymentTransactionId = (v) => PAYMENT_TRANSACTION_ID.test(v);

/**
 * An Apple Developer Team ID (Membership details → Team ID), e.g. `A1B2C3D4E5`:
 * exactly 10 upper-case letters or digits. It prefixes the app id in
 * `apple-app-site-association`, so a wrong shape there means iOS never opens
 * the app. One character class with a fixed count, so it is linear.
 */
export const APPLE_TEAM_ID = /^[A-Z0-9]{10}$/;

/** Apple Team ID shape check. Trim before calling it. */
export const isAppleTeamId = (v) => APPLE_TEAM_ID.test(v);

/**
 * A Media Manager folder path: `/` or `/Reports/2026`, up to 8 segments of 1–60 letters, digits, spaces, `.`, `_` or `-`. Segments cannot contain `/`, so the bounded repeats cannot overlap and the match is linear.
 */
export const FOLDER_PATH = /^\/(?:[\w .-]{1,60}(?:\/[\w .-]{1,60}){0,7})?$/;

/** FOLDER_PATH shape check. Trim before calling it. */
export const isFolderPath = (v) => FOLDER_PATH.test(v);

/**
 * An AI provider model id such as `gpt-4o-mini` or `text-embedding-3-small`: 1–80 letters, digits, `.`, `_`, `:` or `-`. One class, bounded count — linear.
 */
export const AI_MODEL_ID = /^[A-Za-z0-9._:-]{1,80}$/;

/** AI_MODEL_ID shape check. Trim before calling it. */
export const isAiModelId = (v) => AI_MODEL_ID.test(v);

/**
 * A GitHub owner or repository name, e.g. `duncit-all`: 1–100 letters, digits, `.`, `_` or `-`. One class, bounded count — linear.
 */
export const GITHUB_NAME = /^[A-Za-z0-9_.-]{1,100}$/;

/** GITHUB_NAME shape check. Trim before calling it. */
export const isGithubName = (v) => GITHUB_NAME.test(v);

/**
 * A git branch name such as `staging` or `feature/intel`: 1–200 letters, digits, `.`, `_`, `/` or `-`. One class, bounded count — linear.
 */
export const GIT_BRANCH = /^[A-Za-z0-9._/-]{1,200}$/;

/** GIT_BRANCH shape check. Trim before calling it. */
export const isGitBranch = (v) => GIT_BRANCH.test(v);

/**
 * A MongoDB collection name Duncit Intel may read, e.g. `pods`: 1–120 letters, digits, `.`, `_` or `-`, never a `system.` collection. One class, bounded count — linear.
 */
export const MONGO_COLLECTION = /^(?!system\.)[A-Za-z0-9_.-]{1,120}$/;

/** MONGO_COLLECTION shape check. Trim before calling it. */
export const isMongoCollection = (v) => MONGO_COLLECTION.test(v);

/**
 * A MongoDB database name, e.g. `duncit`: 1–64 letters, digits, `_` or `-`. One class, bounded count — linear.
 */
export const MONGO_DATABASE = /^[A-Za-z0-9_-]{1,64}$/;

/** MONGO_DATABASE shape check. Trim before calling it. */
export const isMongoDatabase = (v) => MONGO_DATABASE.test(v);

/**
 * A MongoDB connection string such as `mongodb+srv://user:pass@cluster0.x.mongodb.net/`
 * (Atlas) or `mongodb://user:pass@host:27017/?authSource=admin`: the scheme, then
 * 3–2000 characters with no whitespace. One class, bounded count — linear.
 */
export const MONGO_URI = /^mongodb(?:\+srv)?:\/\/\S{3,2000}$/;

/** MONGO_URI shape check. Trim before calling it. */
export const isMongoUri = (v) => MONGO_URI.test(v);

/**
 * A database host: a DNS name, a Docker service name such as `duncit-mongo` or an
 * IPv4 address — 1–253 letters, digits, `.` or `-`. One class, bounded count — linear.
 */
export const DB_HOST = /^[A-Za-z0-9.-]{1,253}$/;

/** DB_HOST shape check. Trim before calling it. */
export const isDbHost = (v) => DB_HOST.test(v);

/** A leave type's short code such as `CL` or `SICK_2`: a capital letter, then up to 11 capitals, digits or `_`. One class, bounded count — linear. */
export const LEAVE_CODE = /^[A-Z][A-Z0-9_]{0,11}$/;

/** LEAVE_CODE shape check. Upper-case and trim before calling it. */
export const isLeaveCode = (v) => LEAVE_CODE.test(v);

/** A calendar month as `YYYY-MM`, month 01–12, e.g. `2026-11` (payroll and calendar months). Fixed length — linear. */
export const MONTH_KEY = /^\d{4}-(?:0[1-9]|1[0-2])$/;

/** MONTH_KEY shape check. */
export const isMonthKey = (v) => MONTH_KEY.test(v);

/**
 * A managed Google Play Organization ID such as `LC0123abcd`: a capital letter,
 * then 5 to 19 letters or digits. Digits alone (a Play Console developer account
 * ID) and anything dotted (a package name) are refused. One class, bounded — linear.
 */
export const PLAY_ORGANIZATION_ID = /^[A-Z][A-Za-z0-9]{5,19}$/;

/** PLAY_ORGANIZATION_ID shape check. Trim before calling it. */
export const isPlayOrganizationId = (v) => PLAY_ORGANIZATION_ID.test(v);

/**
 * An Apple Business Organization ID: 4 to 20 letters or digits. Apple publishes
 * no format, so this only refuses what it cannot be: a bundle ID (dots) or an
 * App Store Connect Issuer ID (a dashed UUID). One class, bounded — linear.
 */
export const APPLE_ORGANIZATION_ID = /^[A-Za-z0-9]{4,20}$/;

/** APPLE_ORGANIZATION_ID shape check. Trim before calling it. */
export const isAppleOrganizationId = (v) => APPLE_ORGANIZATION_ID.test(v);

/**
 * A WhatsApp chat as the OpenWA gateway names it: a full number with country
 * code (`919812345678`, `+919812345678`) or a JID — `<number>@c.us` /
 * `@s.whatsapp.net` for a person, `<id>@g.us` for a group or community,
 * `<id>@lid` for a privacy id, `<id>@newsletter` for a channel, `@broadcast`
 * (and `status@broadcast`). The id part never holds `@`, so it cannot overlap
 * the suffix — linear. The server still parses the value and has the last word.
 */
export const WHATSAPP_CHAT_ID = /^(?:\+?[1-9]\d{7,14}|[0-9a-z][\w.:-]{0,63}@(?:c\.us|s\.whatsapp\.net|g\.us|lid|newsletter|broadcast))$/i;

/** WHATSAPP_CHAT_ID shape check. Trim before calling it. */
export const isWhatsappChatId = (v) => WHATSAPP_CHAT_ID.test(v);

/**
 * An AiSensy Project ID: the 24 hex characters in the AiSensy dashboard URL,
 * never the project's name (Agents › AiSensy › Numbers). The server's
 * `AISENSY_PROJECT_ID_RE` is the same pattern and has the last word.
 */
export const AISENSY_PROJECT_ID = /^[\da-f]{24}$/i;

/** AISENSY_PROJECT_ID shape check. Trim before calling it. */
export const isAisensyProjectId = (v) => AISENSY_PROJECT_ID.test(v);

/**
 * A WhatsApp number as a person types it: country code + number, 8 to 15
 * digits, never a leading zero, a pasted `+` tolerated. The number half of
 * {@link WHATSAPP_CHAT_ID}, without the JIDs — what a bot's test numbers and a
 * test contact are. The server (`isWhatsappDestination`) has the last word.
 */
export const WHATSAPP_NUMBER = /^\+?[1-9]\d{7,14}$/;

/** WHATSAPP_NUMBER shape check. Trim before calling it. */
export const isWhatsappNumber = (v) => WHATSAPP_NUMBER.test(v);

/**
 * A variable an automation step stores: a letter or underscore, then up to 63
 * letters, digits or underscores (`ai_reply`, `intent`). The server's
 * `VARIABLE_NAME` in automation.graph.ts is the same pattern.
 */
export const FLOW_VARIABLE_NAME = /^[A-Za-z_]\w{0,63}$/;

/** FLOW_VARIABLE_NAME shape check. Trim before calling it. */
export const isFlowVariableName = (v) => FLOW_VARIABLE_NAME.test(v);

/**
 * A whole field that is one `{{variable}}` token, dotted paths included
 * (`{{contact.photo}}`) — what a send-media step accepts in place of a link.
 * One bounded class between fixed braces — linear.
 */
export const FLOW_VARIABLE_TOKEN = /^\{\{[\w.]+\}\}$/;

/** FLOW_VARIABLE_TOKEN shape check. Trim before calling it. */
export const isFlowVariableToken = (v) => FLOW_VARIABLE_TOKEN.test(v);

const BLANK_IN_BRACKETS = /\[(?!\d{1,4}\])[^[\]\n]{1,60}\]/;
const BLANK_IN_BRACES = /\{{1,2}[^{}\n]{1,60}\}{1,2}/;
const BLANK_IN_ANGLES = /<[A-Za-z][^<>\n]{0,59}>/;
const BLANK_RULE = /_{3,}|\bX{4,}\b/;

/**
 * Something left in a message for a person to fill in: `[event date]`,
 * `{name}`, `<link>`, `____` or `XXXX`. A footnote such as `[1]` is not one.
 * Unanchored on purpose: it finds one anywhere in the text. Every run is one
 * bounded class — linear.
 */
export const PLACEHOLDER = new RegExp([BLANK_IN_BRACKETS, BLANK_IN_BRACES, BLANK_IN_ANGLES, BLANK_RULE].map(({ source }) => source).join('|'));

/** Whether a message still has something to fill in. */
export const hasPlaceholder = (v) => PLACEHOLDER.test(v);

/**
 * A fully-qualified hostname such as `ns1.example.com`: at least two labels,
 * each a {@link HOSTNAME_LABEL}, 253 characters at most. A trailing dot (the
 * root) is accepted. Case-insensitive, as DNS is.
 */
export const isHostname = (v) => {
  const name = String(v ?? '').replace(/\.$/, '');
  const labels = name.split('.');
  return name.length <= MAX_HOSTNAME && labels.length >= 2 && labels.every((label) => HOSTNAME_LABEL.test(label));
};

/** An ISO 3166-1 alpha-2 country code, upper case (`IN`). Upper-case before calling it. */
export const ISO_COUNTRY_CODE = /^[A-Z]{2}$/;
/** Country-code shape check. */
export const isIsoCountryCode = (v) => ISO_COUNTRY_CODE.test(v);

/** An ISO 4217 currency code, upper case (`INR`). Upper-case before calling it. */
export const ISO_CURRENCY_CODE = /^[A-Z]{3}$/;
/** Currency-code shape check. */
export const isIsoCurrencyCode = (v) => ISO_CURRENCY_CODE.test(v);

/** A time of day on a 24-hour clock, `00:00` to `23:59`, always two digits each side. */
export const CLOCK_TIME = /^(?:[01]\d|2[0-3]):[0-5]\d$/;
/** Time-of-day shape check. */
export const isClockTime = (v) => CLOCK_TIME.test(v);

/**
 * A Slack channel to post to: its id (`C0123ABCD`) or its name with or without the `#` (`#sales-team`).
 * Starts with a letter or digit, then letters, digits, `.`, `_` or `-`, 80 at most. One bounded class — linear.
 */
export const SLACK_CHANNEL = /^#?[A-Za-z0-9][A-Za-z0-9._-]{0,79}$/;
/** Slack-channel shape check. Trim before calling it. */
export const isSlackChannel = (v) => SLACK_CHANNEL.test(v);

/**
 * A Venue Smart table's name as staff call it and guests see it on the QR:
 * `T1`, `Patio 2`, `Bar-3`. Starts with a letter or digit, then letters,
 * digits, spaces, `-` or `_`. Trim first; the length cap (12) is checked
 * separately so each gets its own message. One bounded class — linear.
 */
export const VENUE_TABLE_LABEL = /^[A-Za-z0-9][A-Za-z0-9 _-]*$/;
/** Table-name shape check. */
export const isVenueTableLabel = (v) => VENUE_TABLE_LABEL.test(v);

/**
 * The name a person gives a copy of a database: small letters, digits and `_`, 40 at
 * most, starting with a letter or digit. One bounded class — linear.
 */
export const DATABASE_COPY_NAME = /^[a-z0-9][a-z0-9_]{0,39}$/;
/** Copy-name shape check. Trim before calling it. */
export const isDatabaseCopyName = (v) => DATABASE_COPY_NAME.test(v);

/**
 * What separates one word from the next in any script: everything that is not a letter,
 * a combining mark or a digit. For `split`, so a slug keeps Hindi and accented words whole.
 */
export const WORD_SEPARATORS = /[^\p{L}\p{M}\p{N}]+/u;

/** The weight written in a pack size's label — `400 g`, `1.5 kg`, `Maroon 3KG`. Group 1 is the number, group 2 the unit. Bounded — linear. */
export const PACK_WEIGHT = /(\d{1,5}(?:\.\d{1,3})?) ?(kg|g)\b/i;
