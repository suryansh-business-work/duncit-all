import type { NestedCatalogue } from '../catalogue';

/**
 * Copy for the shared pod form.
 *
 * Its own namespace rather than a host surface's, because the package renders
 * inside more than one build and a second copy of these sentences is exactly
 * the drift rule 40 exists to stop.
 */
export const POD_FORM_BUNDLE: NestedCatalogue = {
  podForm: {
    /** The form in Auto Pod mode: no club, venue or host — a category instead. */
    autoPod: {
      categoryLegend: 'Pod category',
      categoryHint:
        'Hosts approved in this sub-category and clubs carrying it are the ones offered the pod.',
      categoryRequired: 'Select a category',
      categoryLocked: 'Locked — a host or club has already enrolled on this category.',
      // The same picker, used to NARROW the club list on an ordinary pod rather
      // than to stand in for a club on a template.
      filterHint:
        'Pick the category first — the club list below is narrowed to it. Leave blank to see every club.',
      noClubs:
        'No clubs in this category yet. Clear the category, or create a club for it first.',
      // The template's own rules, mirroring the server's validateTemplate. The
      // price hint is the ordinary Payment section's — the template itself
      // carries no price: the host sets it when they assign themselves.
      priceHint: 'GROSS price per person (incl. fee and any tax). 1 – 1999 — an Auto Pod is never free.',
      mediaRequired: 'At least one image is required',
      // The three steps of the template stepper, and its buttons.
      stepCategory: 'Pod category',
      stepDetails: 'Pod details',
      stepReview: 'Review & roll out',
      next: 'Next',
      back: 'Back',
      rollOut: 'Roll out Auto Pod',
      saveChanges: 'Save changes',
      saving: 'Saving…',
      fixErrors: 'Fix the highlighted fields before continuing.',
      // Step 1: who could enrol in the chosen category.
      audienceTitle: 'Who can enrol',
      audienceHint:
        'Counted for the category above. Every count must be above zero before the pod can be rolled out — click one to see who is behind it.',
      audienceVenues: 'Venues',
      audienceHosts: 'Hosts',
      audienceClubAdmins: 'Club admins',
      audienceRoleVenues: 'venues',
      audienceRoleHosts: 'hosts',
      audienceRoleClubAdmins: 'club admins',
      audienceLoading: 'Counting…',
      audienceError: 'Could not count the partners for this category.',
      audienceBlocked:
        'This category has no {roles} yet — the pod could never go live. Pick another category, or onboard partners first.',
      drawerVenues: 'Venues in this category',
      drawerHosts: 'Hosts in this category',
      drawerClubAdmins: 'Club admins in this category',
      drawerClose: 'Close',
      drawerSearch: 'Search…',
      drawerEmpty: 'Nobody yet.',
      colVenue: 'Venue',
      colCity: 'City',
      colLocality: 'Locality',
      colOwner: 'Owner',
      colName: 'Name',
      colEmail: 'Email',
      colPhone: 'Phone',
      colClubs: 'Clubs',
      // Step 2: physical or virtual, chosen above the sections. A new key
      // rather than a reworded `modeHint`: "Import app keys" never overwrites.
      modeLegend: 'Where the pod happens',
      modeHintHostBrings:
        'A physical pod waits for a venue to bring a slot. A virtual pod needs only a host and a club — the host sets the meeting link and the date when they assign themselves.',
      // Step 3: everything read back before it goes out.
      reviewHint:
        'Read it through once more. Rolling out sends this offer to every venue, host and club admin in the category.',
      reviewCategory: 'Category',
      reviewMode: 'Mode',
      reviewTitle: 'Title',
      reviewDescription: 'Description',
      reviewInfo: 'Pod info',
      reviewHashtags: 'Hashtags',
      reviewOffers: 'What this pod offers',
      reviewPerks: 'Available perks',
      reviewProducts: 'Approved products',
      reviewProductLine: '{name} × {quantity}',
      reviewMedia: 'Images & videos',
      reviewMediaCount: '{n} file(s)',
      reviewReel: 'Pod reel',
      reviewNone: '—',
    },
    /**
     * Under every field a host cannot change on their own live pod (the
     * server's HostUpdatePodInput), in the staff and club-admin editors only.
     */
    hostLock: {
      locked: 'Hosts can’t change this themselves. Your change goes live for the host and every guest as soon as you save.',
      schedule:
        'Hosts can’t move the date, time or place themselves: they ask through a change request. Saving a change here moves the pod, and every booked guest is told.',
      spotsUpOnly:
        'Hosts can only raise the spots, never lower them or go past the space’s capacity. Lowering them is a change only you can make.',
      details:
        'Hosts can change the title, description, photos and reel themselves. The rest of this page only you can change, and it goes live for the host and every guest as soon as you save.',
    },
    aboutSection: {
      logisticsWhatToBringParkingNotes: 'Logistics, what to bring, parking notes, etc.',
      podInfoAdditionalNotes: 'Pod info / additional notes',
    },
    basicSection: {
      club: 'Club',
      hashtagsSpaceOrCommaSeparated: 'Hashtags (space or comma separated)',
      physicalPod: 'Physical pod',
      podMode: 'Pod mode',
      podTitle: 'Pod title',
      virtualPod: 'Virtual pod',
    },
    common: {
      amount: 'Amount (₹)',
      // Offered on create only, and never for an Auto Pod.
      saveAsDraft: 'Save as Draft',
      availablePerks: 'Available perks',
      cancel: 'Cancel',
      description: 'Description',
      endDateAndTime: 'End date & time',
      paymentTerms: 'Payment terms',
      remove: 'Remove',
      startDateAndTime: 'Start date & time',
    },
    /** The free-text chip editor (hashtags, perks). */
    chipArrayField: {
      placeholder: 'Type and press Enter',
    },
    /** The read-only map beside the venue address. */
    mapPreview: {
      title: 'Map preview',
      openMap: 'Open Map',
      keyMissing: 'Add VITE_GOOGLE_MAP_API to preview the map here.',
    },
    hostsField: {
      hosts: 'Hosts',
      searchHosts: 'Search hosts…',
    },
    mediaField: {
      addImage: 'Add image',
      // `{action}` is the Add image button's own name, drawn in bold inside the
      // sentence — so the whole line stays ONE thing to translate rather than a
      // prefix and a suffix a translator cannot reorder.
      empty: 'No images yet. Click {action} to upload or pick from Pexels.',
    },
    mediaRow: {
      moveDown: 'Move down',
      moveUp: 'Move up',
      replace: 'Replace',
    },
    meetingSection: {
      autoGenerateMeetingLink: 'Auto-generate meeting link',
      meetingLink: 'Meeting link',
      meetingNotes: 'Meeting notes',
      meetingPlatform: 'Meeting platform',
      endRequired: 'A virtual pod needs an end date and time',
    },
    offersSection: {
      amenitiesAndFacilities: 'Amenities & facilities',
      eGFreeWifiParkingPet: 'e.g. Free WiFi, Parking, Pet Friendly',
      pressEnterToAddAChip: 'Press Enter to add a chip. Keep each chip short.',
    },
    // The named options the two pickers offer. The stored VALUE stays an
    // enum in @duncit/pod-form; only the words a person reads are here.
    occurrence: {
      alternateDay: 'Alternate day',
      biweekly: 'Every two weeks',
      daily: 'Daily',
      monthly: 'Monthly',
      oneTime: 'One time',
      weekends: 'Weekends only',
      weekly: 'Weekly',
    },
    podMode: {
      physical: 'Physical',
      virtual: 'Virtual',
    },
    // The server's PodType — a physical pod and a virtual one can each be either.
    podType: {
      free: 'Free',
      paid: 'Paid',
    },
    // Every message the form's Zod schema can raise. A validation error is the
    // sentence a person is stopped by, so it translates like any other.
    validation: {
      amountMax: 'Amount cannot exceed 1999',
      amountNegative: 'Amount cannot be negative',
      amountNumber: 'Amount must be a number',
      clubRequired: 'Select a club',
      descriptionRequired: 'Description required',
      descriptionShort: 'Add a longer description',
      endAfterStart: 'End must be after start',
      endRequiredVirtual: 'End date/time is required for a virtual pod',
      freeAmountZero: 'Free pods must have amount 0',
      freeVenueNeedsFreePod: 'A free venue booking is for a free pod. Pick Free.',
      hostRequired: 'Add at least one host',
      imageRequired: 'At least one image is required',
      labelRequired: 'Label required',
      meetingLinkInvalid: 'Meeting link must be a valid http(s) URL',
      meetingLinkRequired: 'Meeting link is required',
      meetingNotesMax: 'Meeting notes must be 1000 characters or fewer',
      meetingPlatformMax: 'Meeting platform must be 80 characters or fewer',
      modeRequired: 'Select pod mode',
      productRequired: 'Please select a product to continue.',
      quantityRequired: 'Quantity required',
      reelInvalid: 'Reel video must be a valid http(s) URL',
      singleHost: 'Select only one host',
      slotRequired: 'Pick an available slot',
      offerModelRequired: 'Pick how you will pay the venue',
      offerRateRequired: 'Enter the amount you offer the venue',
      spotsNumber: 'Spots must be a number',
      startInPast: 'Start date/time must be after current date/time',
      startRequired: 'Start date/time required',
      titleRequired: 'Title required',
      titleShort: 'Title is too short',
      venueRequired: 'Select a venue',
      virtualNoProducts: 'A virtual pod cannot carry products',
    },
    paymentSection: {
      // The spots control's hint. The numbers are the activity's own minimum
      // and the booked space's capacity, so they are passed in.
      boundsHintMin: 'This activity needs at least {min} people.',
      boundsHintRange: 'This activity needs at least {min}, and the space booked holds {max}.',
      noOfSpots: 'No. of spots',
      occurrence: 'Occurrence',
      optionalVenueSideChargesEntryTable: 'Charges guests pay at the venue (entry, table, etc.). Say who pays each one.',
      podType: 'Pod type',
      // Under the pod type when the venue is asked for free: Free is the only type.
      freeVenueTicket: 'The venue booking is free, so this pod is free too.',
      refundPolicyCancellationTaxInfo: 'Refund policy, cancellation, tax info.',
    },
    perksSection: {
      eGFreeDrinkEarlyEntry: 'e.g. Free Drink, Early Entry, VIP Access',
      perksAttendeesUnlockByJoining: 'Perks attendees unlock by joining.',
    },
    placeChargesField: {
      addCharge: 'Add charge',
      label: 'Label',
      note: 'Note',
      title: 'Place charges',
      whoPays: 'Who pays this charge?',
      everyone: 'Every guest must pay',
      onlyIfUsed: 'Only guests who use it',
      // The preview's price when every guest also pays at the venue.
      atVenue: '{amount} at venue',
      pricePlusAtVenue: '{price} + {amount} at venue',
    },
    podSections: {
      aboutThisPod: 'About this Pod',
      approvedProducts: 'Approved Products',
      availablePerks: 'Available Perks',
      basicInformation: 'Basic Information',
      collapseAll: 'Collapse all',
      collapseAllSections: 'Collapse all sections',
      coverImageFirstRestBecomeA: 'Cover image first; rest become a gallery.',
      expandAll: 'Expand all',
      expandAllSections: 'Expand all sections',
      imagesAndVideos: 'Images & videos',
      meetingDetails: 'Meeting Details',
      paymentAndCharges: 'Payment & Charges',
      whatThisPodOffers: 'What This Pod Offers',
      whenWhereAndMap: 'When, Where & Map',
    },
    preview: {
      aboutThisPod: 'About this pod',
      chargesAtTheVenue: 'Charges at the venue',
      goodToKnow: 'Good to know',
      inThePodList: 'In the pod list',
      memberPreview: 'Member preview',
      onThePodPage: 'On the pod page',
      price: 'Price',
      free: 'Free',
      spots: 'Spots',
      whatThisPodOffers: 'What this pod offers',
    },
    /** The admin editor's earnings projection — every figure is the server's
     * potentialPodEarnings waterfall; this copy only names the rows. */
    priceBreakdown: {
      title: 'Earnings projection',
      perPerson: '{price} per person × {spots} payable spots — the host’s own seat is free.',
      prompt: 'Enter a ticket price and at least 2 spots to project the payout.',
      loading: 'Projecting…',
      totalCollection: 'Total collection',
      clubAdminFee: 'Club Admin Fee @{pct}%',
      clubAdminFormula:
        'Set in Finance › Default Deductions — taken off the pool before the venue and the host are paid.',
      venueSlotPrice: 'Venue Slot Price',
      venuePending: 'Deducted once a venue enrols — its booked slot price comes off the pool before the host is paid.',
      venueNotPicked: 'Pick a venue slot — its price is deducted once for the whole pod.',
      productCost: 'Duncit product cost',
      productFormula: 'The products attached below, deducted from the host’s payout.',
      totalDeductions: 'Total deductions',
      hostReceives: 'Host receives',
      hostReceivesBeforeVenue: 'Host receives before the venue',
      finalPayout: 'Final payout',
      venueBudget: 'Venue budget',
      venueBudgetValue: 'up to {amount}',
      venueBudgetHint:
        'A venue can be enrolled with a slot price under {amount}. At or above it the host earns nothing and the enrolment is refused.',
      zeroEarnings:
        'The host earns nothing at this price — the save will be refused. Raise the ticket price or the number of spots.',
      estimateNote:
        'Projected at today’s Finance rates with every payable spot sold. A host’s or a venue’s own commission rate applies once they are on the pod.',
      // Why the server would refuse this paid pod (viability_reason), judged
      // with every spot filled; NO_EARNINGS with no working price falls back
      // to zeroEarnings. Save stays off until a fresh projection says it works.
      viability: {
        belowMinBusinessTitle: "Below the venue's minimum business",
        belowMinBusiness:
          "The venue's minimum business is {minimum}. With every spot filled, the ticket money minus Duncit's venue commission has to be more than that. The lowest ticket price that works is {price}.",
        belowMinBusinessNoPrice:
          "The venue's minimum business is {minimum}. With every spot filled, the ticket money minus Duncit's venue commission has to be more than that. Raise the ticket price or the number of spots.",
        venueNotCoveredTitle: 'The pod does not cover the venue',
        venueNotCovered:
          'With every spot filled, the ticket money is less than the venue costs. The lowest ticket price that works is {price}.',
        venueNotCoveredNoPrice:
          'With every spot filled, the ticket money is less than the venue costs. Raise the ticket price or the number of spots.',
        noEarningsTitle: 'The host earns nothing',
        noEarnings:
          'After any tax, fees, the venue and commissions the host earns nothing at this ticket price. The lowest ticket price that works is {price}.',
        checkFailed: 'Could not project the earnings for this price. Try again.',
        retry: 'Try again',
        saveBlocked: 'Save stays off until the earnings projection says this pod works.',
      },
    },
    reelField: {
      // Same shape as mediaField.empty — `{action}` is the Pick video button.
      empty: 'No reel yet. Click {action} to upload or pick from Pexels.',
      helper: 'Shows in Explore while the pod is live.',
      pickVideo: 'Pick video',
      removeReel: 'Remove reel',
      replaceVideo: 'Replace video',
      podReel: 'Pod Reel',
      reelVideoUrl: 'Reel video URL',
    },
    // The offer a physical pod sends its venue: a window the venue is open for
    // and how the venue is paid. The venue accepts, rejects or counters it.
    offer: {
      start: 'Start time',
      end: 'End time',
      endHint: 'Times the venue is free after your start',
      noEnd: 'No end time fits after this start. Pick another start.',
      modelLabel: 'How you pay the venue',
      modelHint: 'Per guest, per hour, or one flat price',
      rateLabel: 'Amount you offer',
      rateHint:
        "The venue's price rules and fees are added. Its GST and Duncit's fee are inside this amount or added on top — the price below shows which.",
      total: 'Venue cost with fees and GST: {amount}',
      // The parts the amount already holds (venue-offer pricing switches), under the total.
      includedTitle: 'Already in the total',
      taxesIncluded: 'GST ({pct}%), included',
      duncitFeeIncluded: 'Duncit fee ({pct}%), included',
      model: {
        perGuest: 'Per guest',
        perHour: 'Per hour',
        flat: 'Flat price',
        free: 'Free venue',
      },
      // One line under the picker on how the chosen option pays the venue.
      help: {
        perGuest:
          'A minimum order value per person: the venue is paid this for every guest who comes, never for fewer than its minimum guests.',
        perHour: 'Paid for every hour you book.',
        flat: 'One fixed price for the whole booking.',
        free:
          'The venue gives this time for free — only for initiatives, promotions or approved campaigns. The venue still accepts or declines, and nobody counters.',
      },
    },
    whenWhereSection: {
      // Under the slot picker, for a FREE pod on a slot the venue charges for.
      // Bookings are instant now, so there is no approval for the venue to hold back.
      freePodVenueNote:
        'This pod is free, so Duncit will not pay the venue for this slot. The host settles the venue’s charges with the venue directly.',
      venue: 'Venue',
      hostVenue:
        'This pod is at an external venue: {name}. Duncit has not onboarded it. Picking a venue below moves the pod there.',
    },
  },
};
