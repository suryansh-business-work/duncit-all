import { describe, expect, it } from 'vitest';
import {
  BANK_ACCOUNT_NUMBER,
  COUPON_CODE,
  isCouponCode,
  PHYSICAL_GIFT_CARD_NUMBER,
  PHYSICAL_GIFT_CARD_PASSCODE,
  isPhysicalGiftCardNumber,
  isPhysicalGiftCardPasscode,
  DIAL_CODE,
  DIGITS,
  EMAIL,
  GSTIN,
  HOSTNAME_LABEL,
  IFSC,
  isBankAccountNumber,
  isEmail,
  isGstin,
  isHostname,
  isIfsc,
  isPersonName,
  isOtp,
  isPhoneIntl,
  isPhoneNumber,
  isPincode,
  isPincodeLoose,
  isUpiId,
  OTP_6,
  PERSON_NAME,
  PAN,
  TAN,
  SAC_CODE,
  isTan,
  ACCOUNT_HOLDER_NAME,
  isPan,
  AADHAAR,
  isAadhaar,
  UAN,
  isUan,
  PHONE_INTL,
  PHONE_INTL_PLUS,
  PHONE_E164,
  isPhoneE164,
  PHONE_NUMBER,
  PHONE_NUMBER_IN,
  PINCODE,
  PINCODE_LOOSE,
  toDigits,
  UPI_ID,
  HTTPS_URL,
  RICH_TEXT_LINK,
  YEAR_4,
  BRAND_UPI_ID,
  HSN_CODE,
  URL_SLUG,
  isUrlSlug,
  VOBIZ_APP_NAME,
  isVobizAppName,
  ISO_COUNTRY_CODE,
  isIsoCountryCode,
  ISO_CURRENCY_CODE,
  isIsoCurrencyCode,
  CLOCK_TIME,
  isClockTime,
  SLACK_CHANNEL,
  isSlackChannel,
  VENUE_TABLE_LABEL,
  isVenueTableLabel,
  DATABASE_COPY_NAME,
  isDatabaseCopyName,
  HEX_COLOR,
  isHexColor,
  SVG_PATH_DATA,
  isSvgPathData,
  SOCIAL_HANDLE,
  isSocialHandle,
  INSTAGRAM_HANDLE,
  isInstagramHandle,
  INSTAGRAM_HASHTAG,
  isInstagramHashtag,
  UNDERSCORE_HANDLE,
  isUnderscoreHandle,
  SITE_PATH,
  isSitePath,
  CSS_VARIABLE,
  isCssVariable,
  FONT_FAMILY,
  isFontFamily,
  META_NAME,
  isMetaName,
  PAYMENT_TRANSACTION_ID,
  isPaymentTransactionId,
  APPLE_TEAM_ID,
  isAppleTeamId,
  FSSAI_NUMBER,
  isFssaiNumber,
  BARCODE,
  isBarcode,
  YOUTUBE_URL,
  isYoutubeUrl,
  GOOGLE_MEET_URL,
  isGoogleMeetUrl,
} from '../regex.mjs';

describe('PHONE_NUMBER (bare 10 digits)', () => {
  it('accepts exactly ten digits', () => {
    expect(PHONE_NUMBER.test('1234567890')).toBe(true);
    expect(PHONE_NUMBER.test('0000000000')).toBe(true);
  });

  it('rejects wrong length or non-digits', () => {
    expect(PHONE_NUMBER.test('123456789')).toBe(false);
    expect(PHONE_NUMBER.test('12345678901')).toBe(false);
    expect(PHONE_NUMBER.test('123456789a')).toBe(false);
    expect(PHONE_NUMBER.test('')).toBe(false);
    expect(PHONE_NUMBER.test('12345 6789')).toBe(false);
  });
});

describe('PHONE_NUMBER_IN (Indian mobile 6-9)', () => {
  it('accepts a 10-digit number starting 6–9', () => {
    expect(PHONE_NUMBER_IN.test('9876543210')).toBe(true);
    expect(PHONE_NUMBER_IN.test('6000000000')).toBe(true);
  });

  it('rejects a leading digit below 6 or wrong length', () => {
    expect(PHONE_NUMBER_IN.test('5876543210')).toBe(false);
    expect(PHONE_NUMBER_IN.test('987654321')).toBe(false);
    expect(PHONE_NUMBER_IN.test('98765432101')).toBe(false);
  });
});

describe('DIAL_CODE', () => {
  it('accepts an optional + and 1–4 digits', () => {
    expect(DIAL_CODE.test('+91')).toBe(true);
    expect(DIAL_CODE.test('91')).toBe(true);
    expect(DIAL_CODE.test('1')).toBe(true);
    expect(DIAL_CODE.test('1234')).toBe(true);
  });

  it('rejects a bare +, too many digits, or junk', () => {
    expect(DIAL_CODE.test('+')).toBe(false);
    expect(DIAL_CODE.test('12345')).toBe(false);
    expect(DIAL_CODE.test('++91')).toBe(false);
    expect(DIAL_CODE.test('abc')).toBe(false);
  });
});

describe('PINCODE', () => {
  it('accepts a 6-digit code whose first digit is 1–9', () => {
    expect(PINCODE.test('110001')).toBe(true);
    expect(PINCODE.test('560103')).toBe(true);
  });

  it('rejects a leading zero, wrong length, or letters', () => {
    expect(PINCODE.test('011001')).toBe(false);
    expect(PINCODE.test('12345')).toBe(false);
    expect(PINCODE.test('1234567')).toBe(false);
    expect(PINCODE.test('abcdef')).toBe(false);
  });
});

describe('OTP_6', () => {
  it('accepts exactly six digits', () => {
    expect(OTP_6.test('123456')).toBe(true);
    expect(OTP_6.test('000000')).toBe(true);
  });

  it('rejects wrong length or non-digits', () => {
    expect(OTP_6.test('12345')).toBe(false);
    expect(OTP_6.test('1234567')).toBe(false);
    expect(OTP_6.test('12a456')).toBe(false);
  });
});

describe('DIGITS', () => {
  it('accepts one or more digits', () => {
    expect(DIGITS.test('0')).toBe(true);
    expect(DIGITS.test('1234567890123')).toBe(true);
  });

  it('rejects empty, decimals, or mixed content', () => {
    expect(DIGITS.test('')).toBe(false);
    expect(DIGITS.test('1.2')).toBe(false);
    expect(DIGITS.test('12a')).toBe(false);
  });
});

describe('EMAIL (hardened)', () => {
  it('accepts simple and multi-dot domains', () => {
    expect(EMAIL.test('a@b.com')).toBe(true);
    expect(EMAIL.test('john.doe@example.co.in')).toBe(true);
    expect(EMAIL.test('x+y@sub.domain.org')).toBe(true);
    expect(EMAIL.test('user_name@mail.server.io')).toBe(true);
  });

  it('rejects a domain with no dot', () => {
    expect(EMAIL.test('a@b')).toBe(false);
    expect(EMAIL.test('user@localhost')).toBe(false);
  });

  it('rejects empty/adjacent domain labels around dots', () => {
    expect(EMAIL.test('a@.com')).toBe(false);
    expect(EMAIL.test('a@b.')).toBe(false);
    expect(EMAIL.test('a@b..com')).toBe(false);
  });

  it('rejects leading/trailing junk and whitespace', () => {
    expect(EMAIL.test(' a@b.com')).toBe(false);
    expect(EMAIL.test('a@b.com ')).toBe(false);
    expect(EMAIL.test('a b@c.com')).toBe(false);
    expect(EMAIL.test('a@b c.com')).toBe(false);
  });

  it('rejects a missing local part, missing @, or a double @', () => {
    expect(EMAIL.test('@b.com')).toBe(false);
    expect(EMAIL.test('ab.com')).toBe(false);
    expect(EMAIL.test('a@@b.com')).toBe(false);
  });
});

describe('PHONE_E164 (strict international number)', () => {
  it('accepts a + with 7 to 15 digits that do not start with 0', () => {
    expect(PHONE_E164.test('+14155552671')).toBe(true);
    expect(PHONE_E164.test('+919876543210')).toBe(true);
    expect(PHONE_E164.test('+1234567')).toBe(true);
    expect(PHONE_E164.test('+123456789012345')).toBe(true);
    expect(isPhoneE164('+447911123456')).toBe(true);
  });

  it('rejects a missing +, a leading 0, too few or too many digits, and spaces', () => {
    expect(PHONE_E164.test('14155552671')).toBe(false);
    expect(PHONE_E164.test('+04155552671')).toBe(false);
    expect(PHONE_E164.test('+123456')).toBe(false);
    expect(PHONE_E164.test('+1234567890123456')).toBe(false);
    expect(PHONE_E164.test('+1 415 555 2671')).toBe(false);
    expect(isPhoneE164('')).toBe(false);
  });
});

describe('PHONE_INTL (6–15 digits, no dial code)', () => {
  it('accepts the shortest and longest allowed lengths', () => {
    expect(PHONE_INTL.test('123456')).toBe(true);
    expect(PHONE_INTL.test('123456789012345')).toBe(true);
  });

  it('rejects too short, too long, a `+`, or separators', () => {
    expect(PHONE_INTL.test('12345')).toBe(false);
    expect(PHONE_INTL.test('1234567890123456')).toBe(false);
    expect(PHONE_INTL.test('+919876543210')).toBe(false);
    expect(PHONE_INTL.test('98765 43210')).toBe(false);
  });

  it('still accepts an Indian mobile, so checkout keeps working', () => {
    expect(PHONE_INTL.test('9876543210')).toBe(true);
  });
});

describe('PHONE_INTL_PLUS', () => {
  it('accepts the same numbers with or without a leading +', () => {
    expect(PHONE_INTL_PLUS.test('+919876543210')).toBe(true);
    expect(PHONE_INTL_PLUS.test('919876543210')).toBe(true);
  });

  it('rejects a bare +, a trailing +, or a double +', () => {
    expect(PHONE_INTL_PLUS.test('+')).toBe(false);
    expect(PHONE_INTL_PLUS.test('919876543210+')).toBe(false);
    expect(PHONE_INTL_PLUS.test('++919876543210')).toBe(false);
  });
});

describe('PINCODE_LOOSE (4–10 digits)', () => {
  it('accepts non-Indian postal codes and a leading zero', () => {
    expect(PINCODE_LOOSE.test('1234')).toBe(true);
    expect(PINCODE_LOOSE.test('0123456789')).toBe(true);
  });

  it('rejects too short, too long, or alphanumeric codes', () => {
    expect(PINCODE_LOOSE.test('123')).toBe(false);
    expect(PINCODE_LOOSE.test('01234567891')).toBe(false);
    expect(PINCODE_LOOSE.test('SW1A1AA')).toBe(false);
  });

  it('is strictly looser than the Indian PINCODE it must not replace', () => {
    expect(PINCODE.test('012345')).toBe(false);
    expect(PINCODE_LOOSE.test('012345')).toBe(true);
  });
});

describe('IFSC', () => {
  it('accepts 4 letters, a literal 0, then 6 alphanumerics', () => {
    expect(IFSC.test('HDFC0001234')).toBe(true);
    expect(IFSC.test('SBIN0ABCDEF')).toBe(true);
  });

  it('rejects a lowercase bank code, a non-zero 5th char, or wrong length', () => {
    expect(IFSC.test('hdfc0001234')).toBe(false);
    expect(IFSC.test('HDFC1001234')).toBe(false);
    expect(IFSC.test('HDFC000123')).toBe(false);
    expect(IFSC.test('HDFC00012345')).toBe(false);
  });
});

describe('ACCOUNT_HOLDER_NAME', () => {
  it('takes one or more words of letters', () => {
    expect(ACCOUNT_HOLDER_NAME.test('Asha')).toBe(true);
    expect(ACCOUNT_HOLDER_NAME.test('Asha Devi Rao')).toBe(true);
  });

  it('refuses digits, dots, doubled or outer spaces and a blank', () => {
    for (const name of ['Asha 2', 'A. Rao', 'Asha  Rao', ' Asha', 'Asha ', '']) {
      expect(ACCOUNT_HOLDER_NAME.test(name)).toBe(false);
    }
  });
});

describe('UPI_ID', () => {
  it('accepts a normal VPA and one with dots, dashes and underscores', () => {
    expect(UPI_ID.test('john@okhdfcbank')).toBe(true);
    expect(UPI_ID.test('john.doe_1-2@ok.axis')).toBe(true);
  });

  it('rejects a missing handle, a numeric-leading handle, or a too-short side', () => {
    expect(UPI_ID.test('john@')).toBe(false);
    expect(UPI_ID.test('john@1bank')).toBe(false);
    expect(UPI_ID.test('j@okhdfcbank')).toBe(false);
    expect(UPI_ID.test('john@ok')).toBe(false);
  });
});

describe('HSN_CODE', () => {
  it('accepts 4 to 8 digits', () => {
    expect(HSN_CODE.test('2309')).toBe(true);
    expect(HSN_CODE.test('95030010')).toBe(true);
  });

  it('rejects too few or too many digits and any non-digit', () => {
    expect(HSN_CODE.test('230')).toBe(false);
    expect(HSN_CODE.test('123456789')).toBe(false);
    expect(HSN_CODE.test('23O9')).toBe(false);
    expect(HSN_CODE.test(' 2309')).toBe(false);
  });
});

describe('BRAND_UPI_ID', () => {
  it('accepts what the brand wizard has always taken, single-letter handles and numeric suffixes too', () => {
    expect(BRAND_UPI_ID.test('paws.store@okhdfc')).toBe(true);
    expect(BRAND_UPI_ID.test('j@ok')).toBe(true);
    expect(BRAND_UPI_ID.test('shop_1-2@1bank')).toBe(true);
  });

  it('rejects a missing side, a second @ and a dotted suffix', () => {
    expect(BRAND_UPI_ID.test('paws-store')).toBe(false);
    expect(BRAND_UPI_ID.test('@okhdfc')).toBe(false);
    expect(BRAND_UPI_ID.test('paws@')).toBe(false);
    expect(BRAND_UPI_ID.test('a@b@c')).toBe(false);
    expect(BRAND_UPI_ID.test('paws@ok.axis')).toBe(false);
  });
});

describe('RICH_TEXT_LINK', () => {
  it.each(['https://duncit.com/a?b=1', 'http://x.in', 'HTTPS://X.in', 'mailto:a@b.co', 'tel:+911234'])(
    'takes %s',
    (link) => expect(RICH_TEXT_LINK.test(link)).toBe(true),
  );
  it.each(['duncit.com', 'https://', 'https:///x', 'mailto:', 'javascript:alert(1)', 'data:text/html,x', 'https://a b'])(
    'refuses %s',
    (link) => expect(RICH_TEXT_LINK.test(link)).toBe(false),
  );
});

describe('HTTPS_URL', () => {
  it('accepts a secure link in any case, and nothing else', () => {
    expect(HTTPS_URL.test('https://api-sandbox.shiprocket.in')).toBe(true);
    expect(HTTPS_URL.test('HTTPS://Example.com/path')).toBe(true);
    expect(HTTPS_URL.test('http://example.com')).toBe(false);
    expect(HTTPS_URL.test('https://')).toBe(false);
    expect(HTTPS_URL.test('https://exa mple.com')).toBe(false);
  });
});

describe('YEAR_4', () => {
  it('takes exactly four digits', () => {
    expect(YEAR_4.test('2019')).toBe(true);
    expect(YEAR_4.test('19')).toBe(false);
    expect(YEAR_4.test('20190')).toBe(false);
    expect(YEAR_4.test('20a9')).toBe(false);
  });
});

describe('BANK_ACCOUNT_NUMBER', () => {
  it('accepts 6–18 digits', () => {
    expect(BANK_ACCOUNT_NUMBER.test('123456')).toBe(true);
    expect(BANK_ACCOUNT_NUMBER.test('123456789012345678')).toBe(true);
  });

  it('rejects too short, too long, or non-digits', () => {
    expect(BANK_ACCOUNT_NUMBER.test('12345')).toBe(false);
    expect(BANK_ACCOUNT_NUMBER.test('1234567890123456789')).toBe(false);
    expect(BANK_ACCOUNT_NUMBER.test('1234-5678')).toBe(false);
  });
});

describe('PAN', () => {
  it('accepts a 10-character uppercase PAN', () => {
    expect(PAN.test('ABCDE1234F')).toBe(true);
    expect(isPan('AAACS1234K')).toBe(true);
  });

  it('rejects lowercase, a misplaced digit or the wrong length', () => {
    expect(isPan('abcde1234f')).toBe(false);
    expect(isPan('ABCD12345F')).toBe(false);
    expect(isPan('ABCDE1234')).toBe(false);
    expect(isPan('ABCDE1234FG')).toBe(false);
    expect(isPan('ABCDE 1234F')).toBe(false);
  });
});

describe('AADHAAR', () => {
  it('accepts 12-digit numbers with a valid Verhoeff check digit', () => {
    expect(isAadhaar('499118665246')).toBe(true);
    expect(isAadhaar('234123412346')).toBe(true);
  });

  it('rejects a single mistyped digit even though the shape is right', () => {
    expect(AADHAAR.test('234123412345')).toBe(true);
    expect(isAadhaar('234123412345')).toBe(false);
    expect(isAadhaar('499118665247')).toBe(false);
  });

  it('rejects numbers UIDAI never issues, the wrong length and separators', () => {
    expect(isAadhaar('023412341234')).toBe(false);
    expect(isAadhaar('123412341234')).toBe(false);
    expect(isAadhaar('23412341234')).toBe(false);
    expect(isAadhaar('2341234123461')).toBe(false);
    expect(isAadhaar('2341 2341 2346')).toBe(false);
    expect(isAadhaar('')).toBe(false);
  });
});

describe('UAN', () => {
  it('accepts exactly 12 digits', () => {
    expect(UAN.test('100123456789')).toBe(true);
    expect(isUan('000000000001')).toBe(true);
  });

  it('rejects 11 or 13 digits and anything that is not a digit', () => {
    expect(isUan('10012345678')).toBe(false);
    expect(isUan('1001234567890')).toBe(false);
    expect(isUan('10012345678A')).toBe(false);
    expect(isUan('')).toBe(false);
  });
});

describe('TAN', () => {
  it('accepts 4 letters, 5 digits and a letter', () => {
    expect(TAN.test('DELA12345B')).toBe(true);
    expect(isTan('LKNE00001A')).toBe(true);
  });

  it('rejects a PAN, lowercase and the wrong length', () => {
    expect(isTan('ABCDE1234F')).toBe(false);
    expect(isTan('dela12345b')).toBe(false);
    expect(isTan('DELA1234B')).toBe(false);
    expect(isTan('')).toBe(false);
  });
});

describe('SAC_CODE', () => {
  it('accepts a six-digit code under chapter 99 only', () => {
    expect(SAC_CODE.test('996331')).toBe(true);
    expect(SAC_CODE.test('230900')).toBe(false);
    expect(SAC_CODE.test('9963')).toBe(false);
    expect(SAC_CODE.test('9963310')).toBe(false);
  });
});

describe('GSTIN', () => {
  it('accepts a real 15-character GSTIN', () => {
    expect(GSTIN.test('29ABCDE1234F1Z5')).toBe(true);
    expect(GSTIN.test('07AAACS1234K1ZW')).toBe(true);
  });

  it('requires the literal Z in position 14', () => {
    expect(GSTIN.test('29ABCDE1234F1A5')).toBe(false);
  });

  it('rejects lowercase, a non-digit state code, or the wrong length', () => {
    expect(GSTIN.test('29abcde1234f1z5')).toBe(false);
    expect(GSTIN.test('2AABCDE1234F1Z5')).toBe(false);
    expect(GSTIN.test('29ABCDE1234F1Z')).toBe(false);
    expect(GSTIN.test('29ABCDE1234F1Z55')).toBe(false);
  });

  it("rejects what mWeb checkout's 14-character pattern accepts — the live defect", () => {
    const mwebCheckoutPattern = /^\d{2}[A-Z]{5}\d{4}[A-Z][\dA-Z]{2}$/;
    const fourteenChars = '29ABCDE1234F1Z';
    expect(fourteenChars).toHaveLength(14);
    expect(mwebCheckoutPattern.test(fourteenChars)).toBe(true);
    expect(GSTIN.test(fourteenChars)).toBe(false);
    // ...and the converse: checkout rejects every genuine GSTIN.
    expect(mwebCheckoutPattern.test('29ABCDE1234F1Z5')).toBe(false);
  });
});

describe('PERSON_NAME', () => {
  it.each(["Jane Doe", "O'Brien", 'O’Brien', 'Anne Marie St. John', 'Rao'])(
    'accepts the human name %s',
    (name) => {
      expect(PERSON_NAME.test(name)).toBe(true);
    },
  );

  it.each(['Doe123', 'Doe_1', 'Doe 😀', 'Doe@', 'Doe-Smith', '  Doe', '1Doe', ''])(
    'rejects %s',
    (name) => {
      expect(PERSON_NAME.test(name)).toBe(false);
    },
  );

  it('rejects a name longer than 80 characters', () => {
    expect(PERSON_NAME.test('A'.repeat(80))).toBe(true);
    expect(PERSON_NAME.test('A'.repeat(81))).toBe(false);
  });
});

describe('toDigits', () => {
  it('keeps only the digits from a pasted, formatted phone number', () => {
    expect(toDigits('+91 98765-43210')).toBe('919876543210');
    expect(toDigits('(080) 2345 6789')).toBe('08023456789');
  });

  it('coerces non-string input the way a number field hands it over', () => {
    expect(toDigits(9876543210)).toBe('9876543210');
  });

  it('returns an empty string for null and undefined, not "null"', () => {
    expect(toDigits(null)).toBe('');
    expect(toDigits(undefined)).toBe('');
  });
});

describe('validators', () => {
  it('isPhoneNumber matches PHONE_NUMBER', () => {
    expect(isPhoneNumber('1234567890')).toBe(true);
    expect(isPhoneNumber('123')).toBe(false);
  });

  it('isPincode matches PINCODE', () => {
    expect(isPincode('110001')).toBe(true);
    expect(isPincode('011001')).toBe(false);
  });

  it('isEmail matches EMAIL', () => {
    expect(isEmail('a@b.com')).toBe(true);
    expect(isEmail('a@b')).toBe(false);
  });

  it('isOtp matches OTP_6', () => {
    expect(isOtp('123456')).toBe(true);
    expect(isOtp('12345')).toBe(false);
  });

  it('isPhoneIntl matches PHONE_INTL', () => {
    expect(isPhoneIntl('123456')).toBe(true);
    expect(isPhoneIntl('12345')).toBe(false);
  });

  it('isPincodeLoose matches PINCODE_LOOSE', () => {
    expect(isPincodeLoose('0123')).toBe(true);
    expect(isPincodeLoose('123')).toBe(false);
  });

  it('isIfsc matches IFSC', () => {
    expect(isIfsc('HDFC0001234')).toBe(true);
    expect(isIfsc('HDFC1001234')).toBe(false);
  });

  it('isUpiId matches UPI_ID', () => {
    expect(isUpiId('john@okhdfcbank')).toBe(true);
    expect(isUpiId('john@')).toBe(false);
  });

  it('isBankAccountNumber matches BANK_ACCOUNT_NUMBER', () => {
    expect(isBankAccountNumber('123456')).toBe(true);
    expect(isBankAccountNumber('12345')).toBe(false);
  });

  it('isPersonName matches PERSON_NAME', () => {
    expect(isPersonName('Jane Doe')).toBe(true);
    expect(isPersonName('Jane Doe 2')).toBe(false);
  });

  it('isGstin uses the STRICT pattern, not the loose one', () => {
    expect(isGstin('29ABCDE1234F1Z5')).toBe(true);
    expect(isGstin('29ABCDE1234F1A5')).toBe(false);
  });
});

describe('HOSTNAME_LABEL', () => {
  it('accepts letters, digits and inner hyphens in any case', () => {
    for (const label of ['ns1', 'a', 'NS-Cloud', 'x'.repeat(63)]) expect(HOSTNAME_LABEL.test(label)).toBe(true);
  });

  it('rejects edge hyphens, other characters and labels over 63 characters', () => {
    for (const label of ['-ns', 'ns-', 'ns_1', 'n s', '', 'x'.repeat(64)]) expect(HOSTNAME_LABEL.test(label)).toBe(false);
  });
});

describe('isHostname', () => {
  it('accepts a fully-qualified name, with or without the root dot', () => {
    expect(isHostname('ns1.example.com')).toBe(true);
    expect(isHostname('Kate.NS.Cloudflare.com.')).toBe(true);
  });

  it('rejects a single label, an empty label or a bad label', () => {
    for (const name of ['localhost', 'a..com', '.example.com', '-a.example.com', 'ns_1.example.com']) {
      expect(isHostname(name)).toBe(false);
    }
  });

  it('rejects a name over 253 characters even when every label is valid', () => {
    const long = `${Array.from({ length: 4 }, () => 'a'.repeat(63)).join('.')}.com`;
    expect(long.length).toBeGreaterThan(253);
    expect(isHostname(long)).toBe(false);
  });

  it('treats null, undefined and empty input as not a hostname', () => {
    expect(isHostname(null)).toBe(false);
    expect(isHostname(undefined)).toBe(false);
    expect(isHostname('')).toBe(false);
  });
});

describe('HEX_COLOR / isHexColor', () => {
  it('accepts three- and six-digit hex in either case', () => {
    for (const color of ['#fff', '#FFD54F', '#1b6b3a', '#A0b']) {
      expect(isHexColor(color)).toBe(true);
      expect(HEX_COLOR.test(color)).toBe(true);
    }
  });

  it('rejects alpha forms, missing hashes, wrong lengths, named and functional colours', () => {
    for (const color of ['', 'fff', '#ffff', '#ffd54', '#FFD54F80', '#ggg', 'red', 'rgb(1,2,3)', ' #fff']) {
      expect(isHexColor(color)).toBe(false);
    }
  });
});

describe('SVG_PATH_DATA / isSvgPathData', () => {
  it('accepts path data with every command, decimals, signs, exponents and separators', () => {
    for (const path of ['M12 2l2.2 7.8L22 12z', 'M0,0 C1 2 3 4 5 6 S7 8 9 10 Q1 1 2 2 T3 3 A1 1 0 1 0 2 2 H4 V5 Z', 'M1e-3 -2.5E+2h.5v-.5']) {
      expect(isSvgPathData(path)).toBe(true);
      expect(SVG_PATH_DATA.test(path)).toBe(true);
    }
  });

  it('rejects anything that is not path data — markup, urls, words, an empty string', () => {
    for (const path of ['', 'M0 0<script>', 'url(#a)', 'M0 0;fill:red', 'hello', 'M0 0 "x"']) {
      expect(isSvgPathData(path)).toBe(false);
    }
  });
});

describe('URL_SLUG / isUrlSlug', () => {
  it('accepts lowercase words joined by single hyphens, of any length', () => {
    for (const slug of ['a', 'blog', 'summer-meetups-2026', '2026', 'a-b-c']) {
      expect(isUrlSlug(slug)).toBe(true);
      expect(URL_SLUG.test(slug)).toBe(true);
    }
  });

  it('rejects edge hyphens, doubled hyphens, capitals, spaces and other punctuation', () => {
    for (const slug of ['', '-a', 'a-', 'a--b', 'Blog', 'a b', 'a_b', 'a.b', 'a/b']) {
      expect(isUrlSlug(slug)).toBe(false);
    }
  });
});

describe('VOBIZ_APP_NAME / isVobizAppName', () => {
  it('accepts letters, digits, hyphens and underscores, 1 to 64 long', () => {
    for (const name of ['a', 'duncit-prod_crm-calls', 'Support2', 'x'.repeat(64)]) {
      expect(isVobizAppName(name)).toBe(true);
      expect(VOBIZ_APP_NAME.test(name)).toBe(true);
    }
  });

  it('rejects an empty name, spaces, dots, slashes and anything over 64', () => {
    for (const name of ['', 'crm calls', 'crm.calls', 'crm/calls', 'x'.repeat(65)]) {
      expect(isVobizAppName(name)).toBe(false);
    }
  });
});

describe('SOCIAL_HANDLE / isSocialHandle', () => {
  it('accepts letters, digits, dots, underscores and hyphens, 1 to 100 long', () => {
    for (const handle of ['a', 'duncit.events', 'run_club-delhi', 'Mixed.Case_42', 'x'.repeat(100)]) {
      expect(isSocialHandle(handle)).toBe(true);
      expect(SOCIAL_HANDLE.test(handle)).toBe(true);
    }
  });

  it('rejects an empty value, a leading @, a pasted link, spaces and anything over 100', () => {
    for (const handle of ['', '@duncit', 'instagram.com/duncit', 'https://x.com/duncit', 'two words', 'a?b', 'x'.repeat(101)]) {
      expect(isSocialHandle(handle)).toBe(false);
    }
  });
});

describe('INSTAGRAM_HANDLE / isInstagramHandle', () => {
  it('accepts letters, digits, underscores and inner single dots, 1 to 30 long', () => {
    for (const handle of ['a', '_', 'duncit.events', 'run_club', 'Mixed.Case_42', 'a.b.c', 'x'.repeat(30)]) {
      expect(isInstagramHandle(handle)).toBe(true);
      expect(INSTAGRAM_HANDLE.test(handle)).toBe(true);
    }
  });

  it('rejects an empty value, an @, hyphens, edge or doubled dots, spaces, links and anything over 30', () => {
    for (const handle of ['', '@duncit', 'run-club', '.duncit', 'duncit.', 'dun..cit', 'two words', 'instagram.com/duncit', 'x'.repeat(31)]) {
      expect(isInstagramHandle(handle)).toBe(false);
    }
  });

  it('answers a long run of dots and letters without backtracking blow-up', () => {
    expect(isInstagramHandle(`${'a.'.repeat(5000)}!`)).toBe(false);
  });
});

describe('INSTAGRAM_HASHTAG / isInstagramHashtag', () => {
  it('accepts letters of any script, digits and underscores, 1 to 100 long, with one non-digit', () => {
    for (const tag of ['runclub', 'RunClub', 'dog_walks_2026', '_', 'a', '2026lucknow', 'लखनऊ', 'café', 'x'.repeat(100)]) {
      expect(isInstagramHashtag(tag)).toBe(true);
      expect(INSTAGRAM_HASHTAG.test(tag)).toBe(true);
    }
  });

  it('rejects an empty value, a #, digits alone, spaces, dots, hyphens, emoji and anything over 100', () => {
    for (const tag of ['', '#runclub', '2026', 'run club', 'run.club', 'run-club', 'run🏃', 'x'.repeat(101)]) {
      expect(isInstagramHashtag(tag)).toBe(false);
    }
  });

  it('answers a long run of digits without backtracking blow-up', () => {
    expect(isInstagramHashtag('1'.repeat(5000))).toBe(false);
  });
});

describe('UNDERSCORE_HANDLE / isUnderscoreHandle', () => {
  it('accepts lowercase letters, digits and inner underscores, 3 to 30 long', () => {
    for (const handle of ['abc', 'run_club', 'asha_rao2', '9to5', 'a_b', 'x'.repeat(30)]) {
      expect(isUnderscoreHandle(handle)).toBe(true);
      expect(UNDERSCORE_HANDLE.test(handle)).toBe(true);
    }
  });

  it('rejects one or two characters, more than 30, edge underscores, capitals, hyphens and spaces', () => {
    for (const handle of ['', 'a', 'ab', 'x'.repeat(31), '_abc', 'abc_', 'Run_club', 'run-club', 'run club', '@run']) {
      expect(isUnderscoreHandle(handle)).toBe(false);
    }
  });
});

describe('SITE_PATH / isSitePath', () => {
  it('accepts the root and slug-shaped segments joined by single slashes', () => {
    for (const path of ['/', '/about', '/safety/tools', '/case-studies/acme-2026', '/1/2/3']) {
      expect(isSitePath(path)).toBe(true);
      expect(SITE_PATH.test(path)).toBe(true);
    }
  });

  it('rejects a missing leading slash, trailing or doubled slashes, and bad segments', () => {
    for (const path of ['', 'about', '/about/', '//', '/a//b', '/-a', '/a-', '/a/-b', '/a--b', '/About', '/a_b', '/../a', '/a?x=1']) {
      expect(isSitePath(path)).toBe(false);
    }
  });
});

describe('CSS_VARIABLE / isCssVariable', () => {
  it('accepts a custom property name: two dashes then lowercase words', () => {
    for (const name of ['--color-primary', '--radius-card', '--a', '--space-2']) {
      expect(isCssVariable(name)).toBe(true);
      expect(CSS_VARIABLE.test(name)).toBe(true);
    }
  });

  it('rejects a missing prefix, capitals, spaces, punctuation and an over-long name', () => {
    for (const name of ['', 'color', '-color', '--', '--Color', '--color primary', '--color;x', '--color{', `--${'a'.repeat(61)}`]) {
      expect(isCssVariable(name)).toBe(false);
    }
  });
});

describe('FONT_FAMILY / isFontFamily', () => {
  it('accepts family names of letters, digits, spaces and hyphens', () => {
    for (const name of ['Inter', 'Plus Jakarta Sans', 'Baloo 2', 'IBM Plex Sans-Condensed', '8bit Wonder']) {
      expect(isFontFamily(name)).toBe(true);
      expect(FONT_FAMILY.test(name)).toBe(true);
    }
  });

  it('rejects anything that could break out of a css string or a URL', () => {
    for (const name of ['', ' Inter', '-Inter', 'Inter"', "Inter'", 'Inter, Arial', 'Inter;', 'In<ter', 'Inter{', `I${'n'.repeat(80)}`]) {
      expect(isFontFamily(name)).toBe(false);
    }
  });
});

describe('META_NAME / isMetaName', () => {
  it('accepts meta names and Open Graph / Twitter properties', () => {
    for (const name of ['robots', 'og:locale', 'twitter:site', 'theme-color', 'article:published_time', 'a', `a${'b'.repeat(79)}`]) {
      expect(isMetaName(name)).toBe(true);
      expect(META_NAME.test(name)).toBe(true);
    }
  });

  it('rejects anything that could break out of the attribute it is written into', () => {
    for (const name of ['', '1robots', ':og', 'og locale', 'og"', "og'", 'og>', 'og<x', 'og=1', `a${'b'.repeat(80)}`]) {
      expect(isMetaName(name)).toBe(false);
    }
  });
});

describe('PAYMENT_TRANSACTION_ID / isPaymentTransactionId', () => {
  it('accepts a Razorpay payment id, a bank UTR and an RRN as a buyer copies them', () => {
    for (const ref of ['pay_29QQoUBi66xm2f', 'HDFCR52026112212345678', '432112345678', 'UPI-REF_2026', 'abc123', 'A'.repeat(40)]) {
      expect(isPaymentTransactionId(ref)).toBe(true);
      expect(PAYMENT_TRANSACTION_ID.test(ref)).toBe(true);
    }
  });

  it('refuses a reference shorter than 6 or longer than 40 characters', () => {
    for (const ref of ['', 'a', 'pay_1', 'A'.repeat(41)]) {
      expect(isPaymentTransactionId(ref)).toBe(false);
    }
  });

  it('refuses spaces, punctuation and anything that is not a single reference', () => {
    for (const ref of [' pay_29QQoUBi66xm2f', 'pay_29QQ oUBi66', 'pay.29QQoUBi66', 'UTR:43211234', 'pay_29QQ/oUBi', 'ref#123456', 'पे123456']) {
      expect(isPaymentTransactionId(ref)).toBe(false);
    }
  });
});

describe('APPLE_TEAM_ID / isAppleTeamId', () => {
  it('accepts exactly ten upper-case letters or digits', () => {
    for (const id of ['A1B2C3D4E5', 'ABCDEFGHIJ', '0123456789']) {
      expect(isAppleTeamId(id)).toBe(true);
      expect(APPLE_TEAM_ID.test(id)).toBe(true);
    }
  });

  it('refuses nine or eleven characters', () => {
    for (const id of ['', 'A1B2C3D4E', 'A1B2C3D4E5F']) {
      expect(isAppleTeamId(id)).toBe(false);
    }
  });

  it('refuses lower case, spaces and anything that is not a bare id', () => {
    for (const id of ['a1b2c3d4e5', ' A1B2C3D4E5', 'A1B2C3D4E5 ', 'A1B2-C3D4E', 'A1B2C3D4E5.com.duncit']) {
      expect(isAppleTeamId(id)).toBe(false);
    }
  });
});

describe('COUPON_CODE / isCouponCode', () => {
  it('accepts 3–30 upper-case letters, digits, hyphens and underscores', () => {
    for (const code of ['ABC', 'WELCOME10', '10OFF', 'DIWALI_2026', 'SAVE-10', 'A--', `A${'B'.repeat(29)}`]) {
      expect(isCouponCode(code)).toBe(true);
      expect(COUPON_CODE.test(code)).toBe(true);
    }
  });

  it('rejects a code that is too short or too long', () => {
    for (const code of ['', 'A', 'AB', `A${'B'.repeat(30)}`]) {
      expect(isCouponCode(code)).toBe(false);
    }
  });

  it('rejects a code that starts on a hyphen or an underscore', () => {
    expect(isCouponCode('-SAVE10')).toBe(false);
    expect(isCouponCode('_SAVE10')).toBe(false);
  });

  it('rejects lower case, spaces and anything outside the set', () => {
    for (const code of ['welcome10', 'Welcome10', 'SAVE 10', ' SAVE10', 'SAVE10 ', 'SAVE.10', 'SAVE10%', 'SAVE10\n']) {
      expect(isCouponCode(code)).toBe(false);
    }
  });
});

describe('PHYSICAL_GIFT_CARD_NUMBER / isPhysicalGiftCardNumber', () => {
  it('accepts the 9 digits printed on a card, first digit 1–9', () => {
    for (const number of ['123456789', '900000000', '100000001', '999999999']) {
      expect(PHYSICAL_GIFT_CARD_NUMBER.test(number)).toBe(true);
      expect(isPhysicalGiftCardNumber(number)).toBe(true);
    }
  });

  it('refuses a number starting on 0 — no card is minted that way', () => {
    expect(PHYSICAL_GIFT_CARD_NUMBER.test('012345678')).toBe(false);
    expect(isPhysicalGiftCardNumber('012345678')).toBe(false);
    expect(isPhysicalGiftCardNumber('0 1234 5678')).toBe(false);
  });

  it('refuses one digit short or one digit over', () => {
    for (const number of ['12345678', '1234567890', '1', '']) {
      expect(isPhysicalGiftCardNumber(number)).toBe(false);
    }
  });

  it('judges only the digits, so a number typed with spaces or dashes still passes', () => {
    for (const typed of ['123 456 789', '123-456-789', ' 123456789 ', '12 34-56 789']) {
      expect(isPhysicalGiftCardNumber(typed)).toBe(true);
    }
    // The pattern itself is digits-only: the separators are the validator's job.
    expect(PHYSICAL_GIFT_CARD_NUMBER.test('123-456-789')).toBe(false);
  });

  it('drops letters like any other non-digit, so they can never make up the count', () => {
    expect(isPhysicalGiftCardNumber('ABCDEFGHI')).toBe(false);
    // Letter O typed for a zero leaves 8 digits behind — short, not accepted.
    expect(isPhysicalGiftCardNumber('12345678O')).toBe(false);
    expect(PHYSICAL_GIFT_CARD_NUMBER.test('12345678A')).toBe(false);
  });

  it('answers false for an empty or missing value instead of throwing', () => {
    expect(isPhysicalGiftCardNumber('')).toBe(false);
    expect(isPhysicalGiftCardNumber(null)).toBe(false);
    expect(isPhysicalGiftCardNumber(undefined)).toBe(false);
  });
});

describe('PHYSICAL_GIFT_CARD_PASSCODE / isPhysicalGiftCardPasscode', () => {
  it('accepts the 16 digits under the scratch panel, leading zeros included', () => {
    for (const passcode of ['1234567890123456', '0000000000000000', '0123456789012345']) {
      expect(PHYSICAL_GIFT_CARD_PASSCODE.test(passcode)).toBe(true);
      expect(isPhysicalGiftCardPasscode(passcode)).toBe(true);
    }
  });

  it('accepts the passcode as it is printed, in four dashed groups, or spaced', () => {
    for (const typed of ['1234-5678-9012-3456', '1234 5678 9012 3456', ' 1234-5678 9012-3456 ']) {
      expect(isPhysicalGiftCardPasscode(typed)).toBe(true);
    }
    expect(PHYSICAL_GIFT_CARD_PASSCODE.test('1234-5678-9012-3456')).toBe(false);
  });

  it('refuses 15 or 17 digits', () => {
    for (const passcode of ['123456789012345', '12345678901234567', '1234-5678-9012-345', '1234-5678-9012-34567']) {
      expect(isPhysicalGiftCardPasscode(passcode)).toBe(false);
    }
  });

  it('drops letters, so a letter in place of a digit leaves the code short', () => {
    expect(isPhysicalGiftCardPasscode('ABCD-EFGH-IJKL-MNOP')).toBe(false);
    expect(isPhysicalGiftCardPasscode('1234-5678-9012-345O')).toBe(false);
    expect(PHYSICAL_GIFT_CARD_PASSCODE.test('123456789012345A')).toBe(false);
  });

  it('answers false for an empty or missing value instead of throwing', () => {
    expect(isPhysicalGiftCardPasscode('')).toBe(false);
    expect(isPhysicalGiftCardPasscode(null)).toBe(false);
    expect(isPhysicalGiftCardPasscode(undefined)).toBe(false);
  });
});

describe('BARCODE', () => {
  it('accepts what a scanner reads off a pack, up to 64 characters', () => {
    expect(BARCODE.test('8901234567890')).toBe(true);
    expect(isBarcode('ABC-12.3/4')).toBe(true);
    expect(isBarcode('9'.repeat(64))).toBe(true);
  });

  it('rejects nothing at all, a space, a letter outside ASCII and 65 characters', () => {
    expect(isBarcode('')).toBe(false);
    expect(isBarcode('890 123')).toBe(false);
    expect(isBarcode('चाय')).toBe(false);
    expect(isBarcode('9'.repeat(65))).toBe(false);
  });
});

describe('FSSAI_NUMBER', () => {
  it('accepts exactly 14 digits', () => {
    expect(FSSAI_NUMBER.test('12345678901234')).toBe(true);
    expect(isFssaiNumber('10020011000123')).toBe(true);
  });

  it('rejects a number one digit short or long, and anything not a digit', () => {
    for (const value of ['1234567890123', '123456789012345', '1234567890123A', ' 12345678901234', '1234 5678901234', '']) {
      expect(isFssaiNumber(value)).toBe(false);
    }
  });
});

describe('YOUTUBE_URL', () => {
  const id = 'dQw4w9WgXcQ';

  it('accepts every YouTube link shape and captures the video id', () => {
    for (const url of [
      `https://www.youtube.com/watch?v=${id}`,
      `https://youtube.com/watch?v=${id}&t=42s`,
      `https://m.youtube.com/watch?feature=share&v=${id}`,
      `https://youtu.be/${id}?si=abc`,
      `https://www.youtube.com/shorts/${id}`,
      `https://www.youtube.com/embed/${id}`,
      `http://www.youtube.com/live/${id}`,
    ]) {
      expect(YOUTUBE_URL.exec(url)?.[1]).toBe(id);
      expect(isYoutubeUrl(url)).toBe(true);
    }
  });

  it('rejects other hosts, look-alike domains and malformed ids', () => {
    for (const url of [
      'https://vimeo.com/123456',
      `https://youtube.com.evil.example/watch?v=${id}`,
      `https://notyoutube.com/watch?v=${id}`,
      'https://youtu.be/short',
      'https://www.youtube.com/channel/UC123',
      `youtube.com/watch?v=${id}`,
      `https://youtu.be/${id} extra`,
      '',
    ]) {
      expect(isYoutubeUrl(url)).toBe(false);
    }
  });
});

describe('CLOCK_TIME', () => {
  it('accepts every time of a 24-hour day', () => {
    for (const time of ['00:00', '06:00', '09:59', '12:30', '19:05', '20:00', '23:59']) {
      expect(isClockTime(time)).toBe(true);
      expect(CLOCK_TIME.test(time)).toBe(true);
    }
  });

  it('refuses a time that does not exist, one digit short, seconds, am/pm and blanks', () => {
    for (const time of ['', '24:00', '29:00', '12:60', '6:00', '06:0', '06:00:00', '06:00 AM', ' 06:00', '0600']) {
      expect(isClockTime(time)).toBe(false);
    }
  });
});

describe('SLACK_CHANNEL', () => {
  it('accepts a channel id and a name, with or without the hash', () => {
    for (const channel of ['C0123ABCD', '#sales', 'sales-team', '#team.ops_2', 'a', 'a'.repeat(80)]) {
      expect(isSlackChannel(channel)).toBe(true);
      expect(SLACK_CHANNEL.test(channel)).toBe(true);
    }
  });

  it('refuses a blank, spaces, a second hash, a leading dash, symbols and a name past 80 characters', () => {
    for (const channel of ['', '#', 'two words', '##sales', '-sales', '#sales!', 'sales@team', '#sales\n', 'a'.repeat(81)]) {
      expect(isSlackChannel(channel)).toBe(false);
    }
  });
});

describe('VENUE_TABLE_LABEL', () => {
  it('accepts the names staff give tables', () => {
    for (const name of ['T1', '1', 'Patio 2', 'Bar-3', 'window_4', 'VIP Booth']) {
      expect(isVenueTableLabel(name)).toBe(true);
      expect(VENUE_TABLE_LABEL.test(name)).toBe(true);
    }
  });

  it('refuses blanks, a leading space or symbol, and anything but letters, digits, spaces, - and _', () => {
    for (const name of ['', ' ', ' T1', '-T1', '_1', '#1', 'T1!', 'T/1', 'टेबल', 'T1\n']) {
      expect(isVenueTableLabel(name)).toBe(false);
    }
  });
});

describe('DATABASE_COPY_NAME', () => {
  it('accepts small letters, digits and _', () => {
    for (const name of ['a', '1', 'before_diwali', 'try_2', 'a'.repeat(40)]) {
      expect(isDatabaseCopyName(name)).toBe(true);
      expect(DATABASE_COPY_NAME.test(name)).toBe(true);
    }
  });

  it('refuses what could be more than a name in a statement, and what is too long', () => {
    for (const name of ['', '_a', 'A', 'a b', 'a-b', 'a;drop', 'a"', 'कॉपी', 'a\n', 'a'.repeat(41)]) {
      expect(isDatabaseCopyName(name)).toBe(false);
    }
  });
});

describe('ISO_COUNTRY_CODE / ISO_CURRENCY_CODE', () => {
  it('accepts two upper-case letters as a country and nothing else', () => {
    for (const code of ['IN', 'US', 'AE']) {
      expect(isIsoCountryCode(code)).toBe(true);
      expect(ISO_COUNTRY_CODE.test(code)).toBe(true);
    }
    for (const code of ['', 'I', 'IND', 'in', 'I1', ' IN']) {
      expect(isIsoCountryCode(code)).toBe(false);
    }
  });

  it('accepts three upper-case letters as a currency and nothing else', () => {
    for (const code of ['INR', 'USD', 'AED']) {
      expect(isIsoCurrencyCode(code)).toBe(true);
      expect(ISO_CURRENCY_CODE.test(code)).toBe(true);
    }
    for (const code of ['', 'IN', 'INRS', 'inr', 'IN1', 'INR ']) {
      expect(isIsoCurrencyCode(code)).toBe(false);
    }
  });
});

describe('GOOGLE_MEET_URL', () => {
  it('accepts a Meet meeting link, with or without a query', () => {
    for (const url of [
      'https://meet.google.com/abc-defg-hij',
      'https://meet.google.com/abc-defg-hij?authuser=0',
      'https://meet.google.com/xyz-abcd-pqr?pli=1&authuser=2',
    ]) {
      expect(GOOGLE_MEET_URL.test(url)).toBe(true);
      expect(isGoogleMeetUrl(url)).toBe(true);
    }
  });

  it('rejects other hosts, http, wrong code shapes, fragments and padding', () => {
    for (const url of [
      'http://meet.google.com/abc-defg-hij',
      'https://meet.google.com.evil.example/abc-defg-hij',
      'https://zoom.us/j/123456789',
      'https://meet.google.com/ABC-DEFG-HIJ',
      'https://meet.google.com/abcd-efg-hij',
      'https://meet.google.com/abc-defg-hij/extra',
      'https://meet.google.com/abc-defg-hij#frag',
      'https://meet.google.com/abc-defg-hij?a=b c',
      ' https://meet.google.com/abc-defg-hij',
      'meet.google.com/abc-defg-hij',
      '',
    ]) {
      expect(isGoogleMeetUrl(url)).toBe(false);
    }
  });
});
