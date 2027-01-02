import type { NestedCatalogue } from '../catalogue';

/**
 * The grievance form's copy — a namespace of its own, like the media picker's.
 *
 * The same form is raised from mWeb, the native app AND the main website, so
 * its sentences belong to no single surface: MWEB_BUNDLE plus WEBSITE_BUNDLE
 * would be two hand-kept copies of a legally-published sentence, which is the
 * drift rule 27 exists to stop. One namespace, compiled into whichever build
 * imports it.
 *
 * Field labels are keyed `grievance.field.<name>` so `grievanceFieldLabelKey`
 * in @duncit/utils can name them from the shared spec.
 */
export const GRIEVANCE_BUNDLE: NestedCatalogue = {
  grievance: {
    title: 'Raise a grievance',
    subtitle: 'Tell us what went wrong and our Grievance Officer will look into it.',
    field: {
      name: 'Full name',
      email: 'Email',
      phone: 'Phone',
      address: 'Address',
      support_ticket_ref: 'Support ticket',
      subject: 'Subject',
      description: 'What happened?',
    },
    optional: 'Optional',
    /** Under a name, email, phone or address the account already answered — the
     *  field is shown, not asked again, so the person the officer writes back
     *  to is the one signed in. */
    fromAccount: 'From your Duncit account',
    descriptionHint: 'Include dates, pod names or order numbers if you have them.',
    submit: 'Submit grievance',
    submitting: 'Submitting…',
    successTitle: 'Grievance received',
    successBody: 'We have emailed you a copy. Quote this reference if you follow up.',
    referenceLabel: 'Reference number',
    raiseAnother: 'Raise another',
    failed: 'We could not submit your grievance. Please try again.',
    officerTitle: 'Grievance Officer',
    officerEmpty: 'Our Grievance Officer details will be published here shortly.',
    officerName: 'Name',
    officerDesignation: 'Designation',
    officerEmail: 'Email',
    officerPhone: 'Phone',
    officerAddress: 'Address',
    errorRequired: '{field} is required',
    errorEmail: 'Enter a valid email address',
    errorPhone: 'Enter a valid phone number',
    errorTooLong: '{field} is too long',
    /**
     * What happens to a grievance, as a numbered timeline above every form. The
     * two limits are the server's own (redress clock): 48 hours, 15 days.
     */
    escalationTitle: 'What happens to your grievance',
    escalationWarning:
      'You do not need a support ticket to raise a grievance. Support is often faster, but you can write to the Grievance Officer at any time.',
    step: {
      raise: {
        title: 'You raise it',
        body: 'You get a reference number straight away and a copy by email.',
      },
      wait: {
        title: 'We confirm it within 48 hours',
        body: 'The email tells you who is looking at it and the date you will have an answer by.',
      },
      escalate: {
        title: 'We decide it within 15 days',
        body: 'You are emailed what was decided and why. If you do not agree, you can take it to the National Consumer Helpline on 1915.',
      },
    },
    ticketSelectHint: 'Optional. If you already have a support ticket about this, pick it so the officer can read it.',
    ticketRefHint:
      'Optional. If you already have a support ticket about this, enter its number so the officer can read it.',
    ticketNonePlaceholder: 'No support ticket',
    // The website types the number in rather than picking it, so "Select…"
    // would be describing a control that is not on the page.
    ticketRefPlaceholder: 'e.g. ST-A1B2C3',
    company: {
      title: 'Who runs Duncit',
      empty: 'Our company details will be published here shortly.',
      legalName: 'Legal name',
      entityType: 'Type of business',
      registrationNo: 'Registration number',
      gstin: 'GSTIN',
      registeredAddress: 'Registered address',
      businessAddress: 'Place of business',
      supportEmail: 'Customer support email',
      supportPhone: 'Customer support phone',
    },
    status: {
      received: 'Received',
      inReview: 'Being looked into',
      resolved: 'Resolved',
      rejected: 'Not upheld',
    },
    track: {
      title: 'Follow a grievance',
      hint: 'Enter the reference number we gave you and the email you used.',
      submit: 'Check',
      notFound: 'No grievance matches that number and email. Please check both.',
      failed: 'We could not check just now. Please try again.',
    },
    mineTitle: 'Your grievances',
    raisedOn: '{number} · raised on {date}',
    decideBy: 'You will have an answer by {date}.',
    helpline: 'You can also contact the National Consumer Helpline on 1915 or at consumerhelpline.gov.in, whatever we decide.',
    audit: {
      title: 'Dark-pattern self-audit certificate',
      body: '{name} was audited for dark patterns on {date}, under the consumer protection guidelines, and was found free of them.',
      signedBy: 'Certified by {person}',
    },
  },
};
