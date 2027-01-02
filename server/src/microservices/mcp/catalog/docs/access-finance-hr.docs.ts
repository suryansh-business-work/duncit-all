import { EXPENSE_PAYMENT_METHODS } from '@modules/finance/expense/expense.model';
import { EXPENSE_OPTION_KINDS } from '@modules/finance/expenseOption/expenseOption.model';
import { REFUND_PROCESSING_DAYS_RANGE } from '@modules/finance/finance/finance.model';
import { MIN_SHORTFALL_FUNDING_NOTE } from '@modules/finance/finance/paymentRelease.service';
import { EXPENSE_BEARERS, POD_CALCULATOR_KINDS } from '@modules/finance/podCalculator/podCalculator.model';
import { POD_EXPENSE_CATEGORIES } from '@modules/finance/podExpense/podExpense.model';
import { HR_LEAVE_LIMITS } from '@modules/hr/leave/leave.rules';
import { PAYROLL_SETTING_BOUNDS } from '@modules/hr/payroll/payroll.settings';
import type { ArgDoc, FieldDocs } from '../field-docs';

/** Roles and users, finance settings, expenses, withdrawals, coupons, calculators, payouts, refunds, and HR team structure, payroll and leave. */

type Args = Record<string, string | ArgDoc>;

const list = (values: readonly string[]) => values.join(', ');
const pct = (text: string, maximum = 100): ArgDoc => ({ text, minimum: 0, maximum });

// ---------------------------------------------------------------- users & roles

const USER_ID = 'The account: user_id from users_users_table.';
const ROLE_ID = 'The role: its id from users_roles_table (not its key).';
const ROLE_KEY = 'A role key from users_roles, e.g. HOST or FINANCE_MANAGER. Upper-cased; it is not checked against the list, so copy it exactly.';
const ROLE_WRITE_EFFECTS =
  'Takes effect on their next request (cached roles are dropped). Removing HOST, VENUE_OWNER, ECOMM_MANAGER or CLUB_ADMIN un-approves that onboarding record; granting a partner role emails and notifies them, and SUPER_ADMIN changes are emailed. Written to the user change log.';

const USER_FIELDS: Args = {
  'input.first_name': 'First name, 1 to 60 characters.',
  'input.last_name': 'Last name, 1 to 60 characters.',
  'input.email': 'Email address. Must not belong to another account.',
  'input.phone_number': 'Phone number, 6 to 15 digits, without the country code.',
  'input.phone_extension': 'Country code, e.g. +91.',
  'input.dob': 'Date of birth (YYYY-MM-DD), not in the future.',
  'input.city': "The member's own city. A City or Zonal Admin may only use their own city or zone.",
  'input.zone': "The member's own zone.",
  'input.roles': 'Role keys from users_roles. Only a Super Admin may give or change roles; anyone else sends the current roles unchanged.',
  'input.assigned_city': 'CITY_ADMIN only: the city they administer.',
  'input.assigned_zones': 'ZONAL_ADMIN only: the zones they administer.',
};

// ---------------------------------------------------------------- expenses

const EXPENSE_ID = 'The expense: its id from finance_expenses_table (not expense_id).';
const OPTION_KEY = (kind: string) => `A key from finance_expense_options with kind ${kind}. An unknown key is stored as sent, upper-cased.`;

const EXPENSE_INPUT: Args = {
  input: 'The whole expense. Send every field: one left out is blanked or set to its default, not kept from before.',
  'input.date': 'When the money was spent, as an ISO date.',
  'input.category': `${OPTION_KEY('CATEGORY')} Default MISCELLANEOUS.`,
  'input.amount': 'What was spent, in rupees. More than 0.',
  'input.description': 'What it was for.',
  'input.vendor_name': 'Who was paid.',
  'input.payment_method': `${OPTION_KEY('PAYMENT_METHOD')} Default BANK_TRANSFER.`,
  'input.reference': 'Transaction or invoice reference.',
  'input.attachment_url': 'Link to the uploaded receipt or bill (image or PDF).',
  'input.related_from_type': 'What it is attributed to: a key from finance_expense_options with kind RELATED_FROM_TYPE. Leave out for unattributed.',
  'input.related_from_id': "The entity's id from finance_expense_related_entities for that type. Its name is read by the server; an id it cannot find is refused.",
  'input.paid_by': 'Who actually paid it out (a person or account name).',
  'input.compensation_method': `How the payer is paid back: ${OPTION_KEY('COMPENSATION_METHOD')}`,
  'input.compensated_amount': 'How much of it has been paid back to the payer, in rupees. Capped at the amount; the status (PENDING, PARTIAL, FULL) follows from it.',
  'input.compensation_date': 'When it was paid back, as an ISO date.',
  'input.compensation_reference': 'Reference of the pay-back transfer.',
  'input.compensation_rejected': 'true when the pay-back was refused: the status becomes REJECTED whatever the amount.',
};

const POD_EXPENSE_INPUT: Args = {
  input: 'The whole pod expense. Send every field: one left out is blanked or set to its default, not kept from before.',
  'input.date': 'When the money was spent, as an ISO date.',
  'input.category': `One of ${list(POD_EXPENSE_CATEGORIES)}. Anything else is stored as OTHER.`,
  'input.amount': 'What Duncit spent on the pod, in rupees. More than 0.',
  'input.description': 'What it was for.',
  'input.vendor_name': 'Who was paid.',
  'input.payment_method': `One of ${list(EXPENSE_PAYMENT_METHODS)}. Anything else is stored as BANK_TRANSFER.`,
  'input.reference': 'Transaction reference.',
  'input.bill_number': "The supplier bill's number.",
  'input.bill_url': 'Link to the uploaded supplier bill. Pods without one show as missing a bill.',
};
const POD_EXPENSE_ID = 'The pod expense: its id from finance_pod_expenses_table.';

const EXPENSE_OPTION_INPUT: Args = {
  input: 'The option.',
  'input.key': 'CONSTANT_CASE code expenses store. Needed on create (made from the label when left out), ignored on update: a key never changes.',
  'input.label': 'What people read in the dropdown. Rewording it relabels every expense that uses it.',
  'input.entity_source': 'RELATED_FROM_TYPE only: which entity list its picker searches, one of finance_expense_entity_sources.',
  'input.sort_order': 'Position in the dropdown, lowest first. On create the option always goes last.',
  'input.is_active': 'false hides it from the form; expenses that use it keep their label.',
};

// ---------------------------------------------------------------- finance settings

const INVOICE_TEMPLATE = (party: string): Args => ({
  [`input.invoice_templates.${party}`]: `What the ${party} invoice says. Only the fields sent change.`,
  [`input.invoice_templates.${party}.label`]: "The invoice's title.",
  [`input.invoice_templates.${party}.terms`]: 'Terms printed on it.',
  [`input.invoice_templates.${party}.footer`]: 'Footer line.',
  [`input.invoice_templates.${party}.note`]: 'Note printed on it.',
});

// ---------------------------------------------------------------- coupons

const COUPON_INPUT: Args = {
  input: 'The coupon.',
  'input.code': 'What members type: 3 to 30 characters, A-Z, 0-9, - or _. Upper-cased; must be unique.',
  'input.description': 'What it is for, at most 300 characters.',
  'input.discount_pct': { text: 'Percent off the order, 1 to 100.', minimum: 1, maximum: 100 },
  'input.scope': 'GLOBAL for every pod, POD for one pod (pod_id), STORE for pet-store checkouts only.',
  'input.pod_id': 'POD scope only, and then required: the pod id from pods_pods_table.',
  'input.valid_from': 'When it starts working, as an ISO date. Leave out to start now.',
  'input.valid_until': 'When it stops working, as an ISO date. Leave out for no end.',
  'input.max_uses': { text: 'How many times it can be used in all, at least 1. Leave out for no limit.', minimum: 1 },
  'input.per_user_limit': { text: 'How many times one member can use it, at least 1. Leave out for no limit.', minimum: 1 },
  'input.min_order_amount': { text: 'Smallest order it applies to, in rupees. 0 = any.', minimum: 0 },
  'input.is_active': 'false switches it off. Default true.',
  'input.product_ids': 'STORE coupons only: the products it is limited to.',
};
const COUPON_ID = 'The coupon: its id from finance_coupons_table.';

// ---------------------------------------------------------------- pod calculator

const CALCULATOR_INPUT: Args = {
  input: 'The whole calculation: name and every pod row. Numbers are clamped (percents to 0-100, money to 0 or more), never refused.',
  'input.name': 'Name of the calculation. Required.',
  'input.kind': `${list(POD_CALCULATOR_KINDS)}. Read on create only; anything else is MULTI.`,
  'input.pods': 'The pod rows compared, in order. Rows past the server cap are dropped.',
  'input.pods[].pod_key': 'Any id unique within the calculation.',
  'input.pods[].name': 'Row name.',
  'input.pods[].pod_amount': 'Ticket price per spot in rupees.',
  'input.pods[].no_of_spots': 'Spots per pod.',
  'input.pods[].pod_count': 'How many identical pods this row stands for (the projection multiplier), at least 1.',
  'input.pods[].gst_percent': 'GST percent on the ticket. GST is government tax, never Duncit revenue.',
  'input.pods[].platform_fee_percent': "Duncit's platform fee percent.",
  'input.pods[].venue_amount': 'What the venue is paid per pod, in rupees.',
  'input.pods[].host_commission_percent': "Duncit's commission on the host's share, percent.",
  'input.pods[].venue_commission_percent': "Duncit's commission on the venue's share, percent.",
  'input.pods[].club_admin_percent': "The club admin's cut, percent.",
  'input.pods[].expenses': 'Costs against ONE pod.',
  'input.pods[].expenses[].expense_key': 'Any id unique within the pod row.',
  'input.pods[].expenses[].label': 'What the cost is.',
  'input.pods[].expenses[].amount': 'Cost for one pod in rupees; pod_count multiplies it.',
  'input.pods[].expenses[].borne_by': `Who carries it: ${list(EXPENSE_BEARERS)}. Anything else is stored as DUNCIT.`,
};
const CALCULATOR_ID = 'The calculation: its id from finance_pod_calculators.';

// ---------------------------------------------------------------- HR

const PAYROLL_LINE_ID = 'One salary in a payroll run: its id from hr_hr_payroll_lines_table.';
const DRAFT_ONLY = 'Only while the run is a draft, and never on your own salary. Recorded in the run history.';

export const ACCESS_FINANCE_HR_DOCS: FieldDocs = {
  // ---------------------------------------------------------------- roles
  'MUTATION:createRole': {
    summary: 'Super Admin: add a role to the role catalogue. It grants nothing by itself until it is given to people and a console checks for it.',
    args: {
      input: 'The role.',
      'input.key': 'Unique CONSTANT_CASE key, upper-cased by the server. A key that already exists is refused.',
      'input.name': 'Name shown in the role picker.',
      'input.description': 'What holding it gives access to.',
    },
  },
  'MUTATION:updateRole': {
    summary: 'Super Admin: rename a role or change its description. The key never changes, so nobody gains or loses access.',
    args: { role_id: ROLE_ID, input: 'Only the fields sent change.', 'input.name': 'New name.', 'input.description': 'New description.' },
  },
  'MUTATION:deleteRole': {
    summary: "Super Admin: delete a role from the catalogue. Built-in (system) roles are refused. People who hold the key keep it on their accounts; remove it from them with users_remove_user_role.",
    args: { role_id: ROLE_ID },
  },
  'MUTATION:assignUserRoles': {
    summary: `Super Admin: replace ALL of an account's roles with this list; any role left out is taken away. ${ROLE_WRITE_EFFECTS}`,
    args: { user_id: USER_ID, role_keys: 'The complete new role list, each a key from users_roles. An empty list removes every role.' },
  },
  'MUTATION:addUserRole': {
    summary: `Super Admin: give an account one more role, keeping the ones it has. ${ROLE_WRITE_EFFECTS}`,
    args: { user_id: USER_ID, role_key: ROLE_KEY },
  },
  'MUTATION:removeUserRole': {
    summary: `Super Admin: take one role away from an account, keeping the rest. ${ROLE_WRITE_EFFECTS}`,
    args: { user_id: USER_ID, role_key: ROLE_KEY },
  },
  'MUTATION:grantAdminAccess': {
    summary: 'Super Admin: make an account a Super Admin, which opens every Duncit console. They are emailed. Nothing happens if they already are one. Written to the user change log.',
    args: { user_id: USER_ID },
  },
  'MUTATION:revokeAdminAccess': {
    summary: 'Super Admin: take Super Admin away from an account; their other roles stay. They are emailed, and it applies on their next request. The root super admin is refused.',
    args: { user_id: USER_ID },
  },

  // ---------------------------------------------------------------- users
  'MUTATION:createUser': {
    summary:
      'Super, City or Zonal Admin: open an account with a password. A City or Zonal Admin creates plain members (role USER only) in their own city or zone; only a Super Admin gives other roles. The person gets the welcome email and WhatsApp; partner and admin roles send their own welcome too.',
    args: {
      input: 'The new account.',
      ...USER_FIELDS,
      'input.password': 'Their first password, at least 8 characters. Pass it on to them yourself; it is never sent.',
      'input.roles': 'Role keys from users_roles, at least one (USER for a plain member). Only a Super Admin may give anything but USER.',
    },
  },
  'MUTATION:updateUser': {
    summary:
      "Super, City or Zonal Admin: edit an account. Only the fields sent change. A City or Zonal Admin edits only their own city's or zones' accounts below their own admin level, never roles, host share or commission, and assigns only the place they hold. Changing status to or from ACTIVE emails and messages the person. Open sessions see the change; written to the user change log.",
    args: {
      user_id: USER_ID,
      input: 'Only the fields sent change.',
      ...USER_FIELDS,
      'input.email': 'New email address, changed at once with no code. Blank clears it. Must not belong to another account.',
      'input.phone_number': 'Phone number, 6 to 15 digits. Blank clears it together with phone_extension.',
      'input.phone_extension': 'Country code of phone_number, e.g. +91.',
      'input.whatsapp_number': 'WhatsApp number, 6 to 15 digits. Blank clears it together with whatsapp_extension.',
      'input.whatsapp_extension': 'Country code of whatsapp_number.',
      'input.state': 'Not saved by this tool.',
      'input.pincode': 'Not saved by this tool.',
      'input.bio': 'Profile bio, at most 500 characters.',
      'input.profile_photo': 'Link to the profile photo.',
      'input.status': 'ACTIVE can sign in; INACTIVE and SUSPENDED cannot.',
      'input.host_share_pct': pct('Legacy host share percent, 0 to 100. Super Admin only.'),
      'input.host_commission_pct': pct("Duncit's commission percent on this host, 0 to 100 (0 = the Finance default). Super Admin only."),
    },
  },
  'MUTATION:deleteUser': {
    summary:
      "Super or City Admin: delete an account. It is marked deleted and INACTIVE (cannot sign in), and its roles, saved pods, follows, interests and connections are removed for good. A City Admin deletes only their city's accounts below their level; deleting yourself answers false. Written to the user change log.",
    args: { user_id: USER_ID },
  },
  'MUTATION:recordUserContactAction': {
    summary: "Support and admins: log a call made or email sent to a member on their account's contact history. Records only; it does not call or send anything.",
    args: {
      input: 'The contact.',
      'input.user_id': USER_ID,
      'input.type': 'CALL or EMAIL.',
      'input.target': 'The number called or the address written to, 3 to 254 characters.',
      'input.subject': 'Email subject, at most 160 characters.',
      'input.notes': 'What was said, at most 2000 characters.',
      'input.status': 'Outcome in a word or two, at most 40 characters. Default LOGGED.',
      'input.duration_seconds': { text: 'Call length in whole seconds.', minimum: 0 },
      'input.recording_url': 'Link to a call recording, if there is one.',
    },
  },
  'MUTATION:startRecordedUserCall': {
    summary:
      "Support and admins: place a real, recorded phone call through Twilio. Twilio first rings the agent phone set in the Tech portal, then dials the member; both sides are recorded after a recording notice. Logged on the member's contact history. Ask before calling.",
    args: {
      input: 'The call.',
      'input.user_id': USER_ID,
      'input.target': "The member's number to dial, with country code, 3 to 64 characters.",
      'input.notes': 'Why you are calling, at most 2000 characters.',
    },
  },
  'MUTATION:deleteUserContactAction': {
    summary: "Support and admins: delete one entry from a member's contact history for good. A Twilio recording itself is not deleted.",
    args: { action_id: 'The entry: its id from users_user_contact_actions_table.' },
  },

  // ---------------------------------------------------------------- company expenses
  'MUTATION:createExpense': {
    summary: 'Finance (Super Admin, City Admin, Finance Manager): add a spend to the company expense ledger. Records only; no money moves.',
    args: EXPENSE_INPUT,
  },
  'MUTATION:updateExpense': {
    summary: 'Finance: rewrite an expense in the company ledger. The amount cannot go below the refunds already recorded on it.',
    args: { expense_doc_id: EXPENSE_ID, ...EXPENSE_INPUT },
  },
  'MUTATION:deleteExpense': {
    summary: 'Finance: delete an expense and its refunds from the company ledger for good.',
    args: { expense_doc_id: EXPENSE_ID },
  },
  'MUTATION:addExpenseRefund': {
    summary: "Finance: record money a vendor gave back on an expense. Lowers the expense's net amount; no money moves.",
    args: {
      expense_doc_id: EXPENSE_ID,
      input: 'The refund.',
      'input.date': 'When it came back, as an ISO date.',
      'input.amount': 'How much came back, in rupees: more than 0 and at most what is left of the expense after earlier refunds.',
      'input.note': 'Why, at most 300 characters.',
    },
  },
  'MUTATION:removeExpenseRefund': {
    summary: 'Finance: delete one recorded refund from an expense for good; its net amount goes back up.',
    args: { expense_doc_id: EXPENSE_ID, refund_id: "The refund: its refund_id in the expense's refunds." },
  },
  'MUTATION:createExpenseOption': {
    summary: 'Finance: add an option to one of the Expense form dropdowns (Finance › Settings › Expense Settings).',
    args: { kind: `Which dropdown: ${list(EXPENSE_OPTION_KINDS)}.`, ...EXPENSE_OPTION_INPUT },
  },
  'MUTATION:updateExpenseOption': {
    summary: 'Finance: reword, reorder, switch on or off an Expense dropdown option. Only the fields sent change; stored expenses keep their key.',
    args: { option_id: 'The option: its id from finance_expense_options_table.', ...EXPENSE_OPTION_INPUT },
  },

  // ---------------------------------------------------------------- finance settings and releases
  'MUTATION:updateGstSetup': {
    summary:
      "Super Admin or Finance Manager (not a City Admin): change Duncit's tax identity and the GST rate of each kind of payment. Only what is sent changes, and it applies to new bills only. A CA should confirm every rate; ask the user before changing any.",
    args: {
      input: 'Only the fields sent change. Never fill a number the user has not given.',
      'input.legal_name': "Duncit's registered legal name, at most 200 characters.",
      'input.gstin': "Duncit's 15-character GSTIN, or empty. Cannot be emptied while GST registration is on.",
      'input.tan': "Duncit's 10-character TAN (4 letters, 5 digits, 1 letter), or empty.",
      'input.address': 'Registered address, at most 500 characters. The same address invoices print.',
      'input.types': 'Payment types to change: each one sent replaces that type.',
      'input.types[].type': 'POD_BOOKING, VENUE_RENT, RESTAURANT_ORDER, SHOP_PRODUCT, PLATFORM_COMMISSION (the rate on commission invoices to sellers; input.commission_gst_on_top says whether the GST is inside the commission) or DELIVERY_FEE.',
      'input.types[].enabled': 'true: bill this payment at the rate below. false: bill it as before this setup.',
      'input.types[].rate': pct('GST percent, 0 to 50. RESTAURANT_ORDER takes a whole number up to 28.', 50),
      'input.event_rates': 'The event categories with their own rate. The list sent replaces the stored one.',
      'input.event_rates[].category_id': 'The event category id from the categories list.',
      'input.event_rates[].label': "The category's name, at most 80 characters.",
      'input.event_rates[].code': 'SAC: 6 digits starting 99, or empty.',
      'input.event_rates[].rate': pct('GST percent for this category, 0 to 50.', 50),
      'input.shop_rates': 'Shop goods rates by HSN. The list sent replaces the stored one.',
      'input.shop_rates[].category_id': 'Ignored for shop rows.',
      'input.shop_rates[].label': "The category's name, at most 80 characters.",
      'input.shop_rates[].code': 'HSN code, 4 to 8 digits; a product takes the longest row its HSN starts with.',
      'input.shop_rates[].rate': pct('GST percent for these goods, 0 to 50.', 50),
      'input.valid_slabs': 'The GST slabs a rate is checked against, 1 to 20 percents. The list sent replaces the stored one.',
      'input.shop_needs_tax_ids':
        'true: the pod shop is view only (no orders) until Duncit is GST-registered with a GSTIN and holds a TAN. false: the shop sells as normal.',
      'input.commission_sac':
        'SAC printed on Duncit’s commission invoices to sellers: 6 digits starting 99, or empty. No invoice is issued while it is empty. Use only a code the user or their CA gave.',
      'input.commission_gst_on_top':
        'false (default): the GST is inside the commission. true: it is charged on top and also taken from the seller’s payout, so sellers receive less. Applies to payouts approved from now on, only while PLATFORM_COMMISSION is on and Duncit is GST-registered with a SAC saved. Change it only when the user asks.',
      'input.specified_premises':
        'When the restaurant of a venue that declares itself a hotel is billed at its own rate. Both numbers are sent together.',
      'input.specified_premises.tariff_threshold': 'Rupees per room per day; a hotel above it is specified premises.',
      'input.specified_premises.restaurant_rate': pct('Food GST percent at specified premises, a whole number up to 28.', 28),
    },
  },
  'MUTATION:updateTaxDeductionSettings': {
    summary:
      "Super Admin or Finance Manager (not a City Admin): change TDS on e-commerce participants and GST TCS, which are held back from partner payouts. Only what is sent changes, and it applies to payouts approved afterwards. Both are off until a CA has confirmed the rules: never switch one on, or change a rate, without the user's own figures and confirmation.",
    args: {
      input: 'Only the fields sent change. Never fill a number or a confirmation the user has not given.',
      'input.tds_enabled': 'true: deduct TDS from payouts. Needs ca_confirmation and Duncit’s TAN on file.',
      'input.tds_rate_pct': pct('TDS percent of the sale, 0 to 5.', 5),
      'input.tds_no_pan_rate_pct': pct('TDS percent for a payee with no PAN on file, 0 to 20.', 20),
      'input.tds_threshold': {
        text: 'Rupees a financial year: an individual or HUF with a PAN has no TDS while their sales stay at or under it.',
        minimum: 0,
        maximum: 1_000_000_000,
      },
      'input.tds_catch_up': 'true: the payout that crosses the threshold also carries TDS on the year’s earlier sales.',
      'input.tds_payout_kinds': 'Which payouts carry TDS. The list sent replaces the stored one.',
      'input.tcs_enabled': 'true: collect TCS from payees with a GSTIN. Needs ca_confirmation and Duncit’s GSTIN on file.',
      'input.tcs_rate_pct': pct('TCS percent of the net taxable supply, 0 to 2.', 2),
      'input.tcs_payout_kinds': 'Which payouts carry TCS. The list sent replaces the stored one.',
      'input.host_base': 'HOST_SHARE: a host is taxed on their own share. TICKET_SALES: on all the ticket money before GST.',
      'input.ca_confirmation': 'Who confirmed these rules and when, 10 to 300 characters. Required while either tax is on.',
    },
  },
  'MUTATION:updateFoodTaxDefaults': {
    summary:
      'Finance roles: set the default tax mode and GST percent on venue food orders; venues that override it keep their own. While the RESTAURANT_ORDER type is switched on in updateGstSetup, its rate is charged instead of the percent saved here.',
  },
  'MUTATION:updateGstRegistration': {
    summary:
      'Super Admin or Finance Manager (not a City Admin): switch GST registration on or off. Off: no GST is charged on any new bill and invoices are plain invoices. On: needs a valid 15-character GSTIN and charges the configured GST percent. Affects new bookings only; ask the user before changing it.',
    args: {
      input: 'The switch and, to turn it on, the GSTIN.',
      'input.registered': 'true once Duncit has a GSTIN; false while it is not GST-registered.',
      'input.gstin': 'The 15-character GSTIN. Required to turn registration on; left out, the stored one is kept.',
      'input.gst_pct': pct(
        'GST percent on tickets, 0 to 50, charged while registered. Left out, the stored rate is kept. A kind of payment switched on in updateGstSetup is charged at its own rate instead.',
        50
      ),
    },
  },
  'MUTATION:updateFinanceSettings': {
    summary:
      'Super Admin or Finance Manager (not a City Admin): change the platform-wide finance settings: fees, GST, default commissions, payout cycle, refund days, invoice identity and templates. Only the fields sent change. They apply from the next checkout, settlement or payout; settled pods keep theirs.',
    args: {
      input: 'Only the fields sent change; null is ignored, except on default_own_venue_commission_pct.',
      'input.platform_fee_pct': pct("Duncit's platform fee percent on every ticket, 0 to 50.", 50),
      'input.gst_pct': pct(
        'GST percent on tickets, 0 to 50. Government tax, never Duncit revenue. Charged only while GST registration is on (updateGstRegistration). A kind of payment switched on in updateGstSetup is charged at its own rate instead.',
        50
      ),
      'input.default_host_share_pct': pct('Legacy, unused by settlement. 0 to 100.'),
      'input.default_host_commission_pct': pct("Duncit's commission percent on a host who has none of their own, 0 to 100."),
      'input.default_own_venue_commission_pct': pct(
        "Duncit's commission percent on a pod at the host's own venue, 0 to 100. null stops offering own-venue pods."
      ),
      'input.default_venue_share_pct': pct('Legacy, unused by settlement. 0 to 100.'),
      'input.default_venue_commission_pct': pct("Duncit's commission percent on a venue that has none of its own, 0 to 100."),
      'input.venue_gst_inclusive': "Default for venue offers: the offered price already holds the venue's GST. A venue's or host's own switch wins.",
      'input.venue_commission_inclusive': "Default for venue offers: Duncit's venue commission comes out of the offered price. A venue's or host's own switch wins.",
      'input.default_product_commission_pct': pct("Duncit's commission percent on product sales without their own, 0 to 100."),
      'input.default_club_admin_pct': pct("The club admin's cut percent of each pod, 0 to 10.", 10),
      'input.default_backout_deduction_pct': pct("Percent kept from a member's refund when they back out, 0 to 100."),
      'input.venue_payout_mode': 'When approved venue payouts go out: IMMEDIATE, WEEKLY (on payout_day_of_week) or MONTH_END.',
      'input.host_payout_mode': 'When approved host payouts go out: IMMEDIATE, WEEKLY or MONTH_END.',
      'input.payout_day_of_week': { text: 'WEEKLY payout day, 0 = Sunday to 6 = Saturday.', minimum: 0, maximum: 6 },
      'input.payout_time': 'Time the payout batch runs, HH:mm (24-hour).',
      'input.refund_processing_days': {
        text: `Working days a refund takes, as promised in every cancellation message: a whole number from ${REFUND_PROCESSING_DAYS_RANGE.min} to ${REFUND_PROCESSING_DAYS_RANGE.max}.`,
        minimum: REFUND_PROCESSING_DAYS_RANGE.min,
        maximum: REFUND_PROCESSING_DAYS_RANGE.max,
      },
      'input.currency_symbol': 'Currency symbol shown on screens and invoices.',
      'input.invoice_prefix': 'Prefix of new invoice numbers: a new one is at most 4 letters, numbers, hyphens or slashes (16-character limit on an invoice number).',
      'input.dummy_mode': 'true lets members check out through the test gateway WITHOUT paying. Change it only when the user explicitly asks.',
      'input.business_name': 'Legal business name on invoices.',
      'input.business_address': 'Business address on invoices.',
      'input.business_gstin': 'GSTIN on tax invoices: 15 characters, or blank. Cannot be blanked while GST registration is on.',
      'input.invoice_label': 'Title printed on member invoices.',
      'input.invoice_support_email': 'Support email printed on invoices.',
      'input.invoice_support_phone': 'Support phone printed on invoices.',
      'input.invoice_footer_note': 'Footer note on invoices.',
      'input.invoice_terms': 'Terms printed on invoices.',
      'input.invoice_logo_url': 'Link to the logo printed on invoices.',
      'input.invoice_templates': 'The invoices sent to venues, hosts and product sellers on pod completion. Only the fields sent change.',
      ...INVOICE_TEMPLATE('venue'),
      ...INVOICE_TEMPLATE('host'),
      ...INVOICE_TEMPLATE('product'),
    },
  },
  'MUTATION:createPaymentReleaseRequest': {
    summary:
      "Admins and Finance (in their city): ask Finance to release a venue's bill or a host's payment for a pod by hand. It also marks the pod completed if it was not. No money moves until Finance approves it with finance_review_payment_release_request. Free pods are refused, and so is a second request while the same person or venue has one for this pod that was not rejected. Completing a pod normally goes through finance_complete_pod_settlement instead.",
    args: {
      input: 'The request.',
      'input.pod_id': 'The pod: its id from pods_pods_table.',
      'input.kind': 'VENUE_BILLING or HOST_PAYMENT only; the other kinds are made by settlement and refused here.',
      'input.host_user_id': "HOST_PAYMENT: which of the pod's hosts is paid. Default: its first host.",
      'input.amount_requested': 'How much to release, in rupees. More than 0.',
      'input.bill_url': "Link to the venue's bill. Required for VENUE_BILLING.",
      'input.evidence_media': 'Photos or videos of the pod. At least one for HOST_PAYMENT.',
      'input.evidence_media[].url': 'Link to the uploaded photo or video.',
      'input.evidence_media[].type': 'Ignored: the server reads the type from the link.',
      'input.notes': 'Anything Finance should know.',
    },
  },
  'MUTATION:reviewPaymentReleaseRequest': {
    summary:
      "Finance (Super Admin, City Admin in their city, Finance Manager): approve or reject one pending payout release. Approving credits the beneficiary's Duncit wallet at once (venue owner, host, club admin or seller), marks the pod complete, and emails and WhatsApps them their statement; it cannot be undone. A seller release cannot be approved (CONFLICT, it stays PENDING) while a return window on the pod's goods is open, a return is open or the goods are not yet delivered; cancelled and refunded goods are never paid, so approve it partly. Show the request and get a yes first.",
    args: {
      request_id: 'The release: its id from finance_payment_release_requests_table. It must be PENDING.',
      input: 'The decision.',
      'input.status': 'APPROVED or REJECTED. PENDING is refused.',
      'input.approval_type': 'FULL pays the amount requested; PARTIAL pays approved_amount. Default FULL.',
      'input.approved_amount': 'PARTIAL only: rupees to pay, more than 0 and at most the amount requested.',
      'input.approval_reason': 'Why. Required to reject or to approve partly.',
      'input.shortfall_funding_note': `Who funds the release's funding_shortfall (money beyond what the pod took). Required, at least ${MIN_SHORTFALL_FUNDING_NOTE} characters, to approve one that has a shortfall.`,
    },
  },
  'MUTATION:setHostDeductions': {
    summary:
      "Finance and Onboarding Managers (a City Admin for their city's hosts): set Duncit's commission percent on one host. Pods settled from now on use it; settled pods keep theirs. Written to the user change log.",
    args: {
      user_id: "The host's user_id from users_users_table.",
      host_commission_pct: pct('Commission percent, 0 to 100. 0 = use the Finance default.'),
      own_venue_commission_pct: pct(
        "Commission percent on this host's own-venue pods, 0 to 100. null = the Finance default; left out = unchanged."
      ),
    },
  },

  // ---------------------------------------------------------------- wallet and withdrawals
  'MUTATION:requestWithdrawal': {
    summary:
      "The signed-in person withdraws from their OWN Duncit wallet to one of their VERIFIED accounts (finance_my_payout_accounts). An account that is not verified is refused: they verify it first with the ₹1 bank check. The amount leaves the wallet at once and is due on their payout cycle; Finance pays it, and a rejection puts it back. The minimum depends on their role (finance_withdrawal_minimums). Only on the person's own request.",
    args: {
      input: 'The withdrawal.',
      'input.amount': 'Rupees to withdraw: more than 0, at least their role minimum, at most the wallet balance.',
      'input.payout_method': 'UPI for a UPI account; IMPS or NEFT for a bank account.',
      'input.account_id': 'The id of one of their verified accounts from finance_my_payout_accounts. When given, the fields below are ignored.',
      'input.account_holder_name': 'Older apps only: name on the account. Accepted only when the details are one of their verified accounts.',
      'input.account_number': 'Older apps only: bank account number, for IMPS or NEFT.',
      'input.ifsc_code': 'Older apps only: IFSC of the branch, for IMPS or NEFT.',
      'input.upi_id': 'Older apps only: UPI id, for UPI.',
    },
  },
  'MUTATION:setMyPayoutCycle': {
    summary:
      "The signed-in person picks when their OWN withdrawal requests fall due: IMMEDIATE, WEEKLY or MONTH_END (Finance's day and time). Null goes back to Duncit's default for their role. It only dates their requests; no money moves without a request and Finance's approval. Saved in their change log.",
    args: { mode: 'IMMEDIATE, WEEKLY or MONTH_END; null for Duncit\'s default.' },
  },
  'MUTATION:setUserPayoutCycle': {
    summary:
      "Finance (Super Admin, Finance Manager, or a City Admin for people in their city) changes when a person's withdrawal requests fall due. Null puts them back on Duncit's default. The person's own choice is replaced; the reason and who changed it go in their change log.",
    args: {
      user_id: 'The person, from finance_user_payout_cycles_table.',
      mode: 'IMMEDIATE, WEEKLY or MONTH_END; null for Duncit\'s default.',
      reason: { text: 'Why the cycle is being changed, as the user said it. Required, up to 300 characters.', maxLength: 300 },
    },
  },
  'MUTATION:reviewWithdrawal': {
    summary:
      'Deprecated: use finance_decide_withdrawal, which approves, partly approves or rejects and pays through Razorpay. Finance: REJECTED refunds the wallet and tells the person; PAID only marks a withdrawal paid by hand and is refused once Razorpay payouts are set up.',
    args: {
      withdrawal_id: 'The withdrawal: its id from finance_withdrawal_requests_table. It must be PENDING.',
      input: 'The decision.',
      'input.status': 'PAID or REJECTED. PENDING is refused.',
      'input.reason': 'Why. Required to reject.',
    },
  },
  'MUTATION:updateWithdrawalMinimums': {
    summary: 'Super Admin or Finance Manager: set the smallest withdrawal for each role. Only the roles sent change. Applies to the next withdrawal request.',
    args: {
      input: 'Rupees per role; each 0 or more (0 = no minimum).',
      'input.host': { text: 'Minimum for hosts, in rupees.', minimum: 0 },
      'input.venue_owner': { text: 'Minimum for venue owners, in rupees.', minimum: 0 },
      'input.ecomm_manager': { text: 'Minimum for e-commerce brand sellers, in rupees.', minimum: 0 },
      'input.club_admin': { text: 'Minimum for club admins, in rupees.', minimum: 0 },
    },
  },

  // ---------------------------------------------------------------- coupons
  'MUTATION:createCoupon': {
    summary:
      "Loyalty, Finance, Marketing and city admins: create a discount code. A City or Zonal Admin makes POD coupons for their own city's pods only; GLOBAL and STORE codes need an unscoped role.",
    args: COUPON_INPUT,
  },
  'MUTATION:updateCoupon': {
    summary: 'Edit a discount code. Send every field: description, dates, limits, minimum order and is_active go back to their defaults when left out. Codes already used keep their redemptions.',
    args: { id: COUPON_ID, ...COUPON_INPUT },
  },
  'MUTATION:deleteCoupon': {
    summary: 'Delete a discount code for good; members can no longer use it. Payments that used it keep their discount. Switching it off (is_active false) keeps its history.',
    args: { id: COUPON_ID },
  },

  // ---------------------------------------------------------------- pod calculator
  'MUTATION:createPodCalculator': {
    summary: 'Finance: save a pod pricing calculation (what a pod would earn for Duncit, the host and the venue). A what-if only; no pod or money is touched.',
    args: CALCULATOR_INPUT,
  },
  'MUTATION:updatePodCalculator': {
    summary: 'Finance: replace the name and every pod row of a saved calculation. Its kind never changes.',
    args: { calculator_doc_id: CALCULATOR_ID, ...CALCULATOR_INPUT },
  },
  'MUTATION:deletePodCalculator': { summary: 'Finance: delete a saved calculation for good.', args: { calculator_doc_id: CALCULATOR_ID } },

  // ---------------------------------------------------------------- pod expenses
  'MUTATION:createPodExpense': {
    summary: "Finance (a City Admin for their city's pods): record what Duncit spent to run a pod, with its bill. Records only; no money moves. Cancelled pods are allowed.",
    args: { pod_doc_id: 'The pod: its id from finance_pod_expense_pods_table or pods_pods_table.', ...POD_EXPENSE_INPUT },
  },
  'MUTATION:updatePodExpense': {
    summary: "Finance (a City Admin for their city's pods): rewrite a pod expense.",
    args: { expense_doc_id: POD_EXPENSE_ID, ...POD_EXPENSE_INPUT },
  },
  'MUTATION:deletePodExpense': {
    summary: "Finance (a City Admin for their city's pods): delete a pod expense for good.",
    args: { expense_doc_id: POD_EXPENSE_ID },
  },

  // ---------------------------------------------------------------- gift cards
  'MUTATION:updateGiftCardDesign': {
    summary: 'Loyalty (Super Admin, Finance Manager, Loyalty Manager): edit a gift card design. Only the fields sent change. The default design (the one members buy) cannot be switched off; make another the default first.',
    args: {
      id: 'The design: its id from loyalty_gift_card_designs_table.',
      input: 'Only the fields sent change.',
      'input.name': 'Design name, not blank.',
      'input.category': 'Category, from loyalty_gift_card_design_categories or a new one.',
      'input.front_image_url': 'https link to the uploaded front artwork.',
      'input.back_image_url': 'https link to the uploaded back artwork.',
      'input.is_active': 'false takes it out of the catalogue. Refused for the default design.',
      'input.sort_order': 'Position in the list, lowest first.',
    },
  },

  // ---------------------------------------------------------------- payouts and refunds
  'MUTATION:retrySendMoneyTransfer': {
    summary:
      'Super Admin or Finance Manager: get a Send Money transfer moving again. A FAILED one is sent through RazorpayX as a new attempt, which moves real money; one in flight is re-sent or its status checked. A PAID one is refused. Audited.',
    args: { transfer_id: 'The transfer: its transfer_id (not id) from finance_send_money_transfers_table.' },
  },
  'MUTATION:refundPayment': {
    summary:
      "Finance (Super Admin, City Admin in their city, Finance Manager): refund a successful payment in full through the payment's own gateway (Razorpay); what a backout already returned is not sent again. Marks it REFUNDED and emails the buyer. Real money, cannot be undone: show it and get a yes first.",
    args: {
      payment_doc_id: 'The payment: its id from finance_payments_table. It must be SUCCESS.',
      reason: 'Why, kept on the payment and the refund. Default: Refunded by Finance.',
    },
  },

  // ---------------------------------------------------------------- HR team structure
  'MUTATION:saveTeamStructure': {
    summary: 'HR (Super Admin, HR Manager): create a team structure (org chart), or rename one. Add seats with hr_upsert_team_structure_node.',
    args: {
      id: 'Leave out to create; give an id from hr_team_structures to edit that one.',
      name: 'Name, at most 120 characters.',
      description: 'What it is for. Left out, it is cleared.',
      currency: 'Currency code the seats are paid in, e.g. INR. Left out, it stays as it is (INR for a new one).',
    },
  },
  'MUTATION:deleteTeamStructure': {
    summary: 'HR: delete a team structure with all its seats and share links for good. Live share links stop working.',
    args: { id: 'The structure: its id from hr_team_structures.' },
  },
  'MUTATION:createTeamStructureShare': {
    summary: 'HR: make a public link that shows a team structure to anyone who has it, without signing in. Pay and KPI/KRAs show only when allowed here.',
    args: {
      structure_id: 'The structure: its id from hr_team_structures.',
      label: 'Who the link is for, for your own list.',
      show_salary: 'true shows pay on the link. Default false.',
      show_kpi_kra: 'true shows KPIs and KRAs on the link. Default false.',
      expires_at: 'When the link stops working, an ISO date in the future. Leave out for no expiry.',
    },
  },
  'MUTATION:revokeTeamStructureShare': {
    summary: 'HR: switch a team structure share link off for good.',
    args: { id: 'The share link: its id from hr_team_structure_shares.' },
  },

  // ---------------------------------------------------------------- HR payroll
  'MUTATION:removeHrPayrollAdjustment': {
    summary: `HR (Super Admin, HR Manager): remove a one-off earning or deduction from a salary in a payroll draft; the net is worked out again. ${DRAFT_ONLY}`,
    args: { line_id: PAYROLL_LINE_ID, adjustment_id: "The adjustment: its id in the line's adjustments (hr_hr_payroll_line)." },
  },
  'MUTATION:unholdHrPayrollLine': {
    summary: `HR: put a held salary back into a payroll draft so it is paid with the run. ${DRAFT_ONLY}`,
    args: { line_id: PAYROLL_LINE_ID },
  },
  'MUTATION:updateHrPayrollSettings': {
    summary: 'HR: when salaries are paid and whether the monthly draft is prepared automatically. Send every field.',
    args: {
      input: 'Every setting.',
      'input.scheduler_enabled': 'true drafts each month’s payroll by itself, draft_lead_days before pay day.',
      'input.pay_timing': 'SAME_MONTH pays a month on its own pay_day; NEXT_MONTH on that day of the next month.',
      'input.pay_day': {
        text: 'Day of the month salaries are paid; past the month’s end means its last day.',
        minimum: PAYROLL_SETTING_BOUNDS.payDay.min,
        maximum: PAYROLL_SETTING_BOUNDS.payDay.max,
      },
      'input.draft_lead_days': {
        text: 'How many days before pay day the draft is prepared.',
        minimum: PAYROLL_SETTING_BOUNDS.leadDays.min,
        maximum: PAYROLL_SETTING_BOUNDS.leadDays.max,
      },
      'input.payout_mode': 'How RazorpayX sends bank payouts: IMPS or NEFT.',
    },
  },

  // ---------------------------------------------------------------- HR leave
  'MUTATION:updateHrLeaveSettings': {
    summary: 'HR: the weekly days off, when the leave year starts and how far back leave may be asked for. Send every field.',
    args: {
      input: 'Every setting.',
      'input.weekly_off_days': 'Days off every week; at least one day must stay a working day.',
      'input.weekly_off_days[]': { text: '0 = Sunday to 6 = Saturday.', minimum: 0, maximum: 6 },
      'input.leave_year_start_month': { text: 'Month the leave year starts: 1 = January, 4 = April.', minimum: 1, maximum: 12 },
      'input.backdate_days': {
        text: 'How many days back an employee may ask for leave already taken.',
        minimum: 0,
        maximum: HR_LEAVE_LIMITS.backdateMax,
      },
    },
  },
  'MUTATION:removeHrHoliday': {
    summary: 'HR: delete a company holiday for good. Requests already made keep the days they cost.',
    args: { id: 'The holiday: its id from hr_hr_holidays.' },
  },
};
