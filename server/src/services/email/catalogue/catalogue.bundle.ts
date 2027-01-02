/**
 * The English copy for every email the catalogue builds (CLAUDE.md rule 38).
 *
 * Spread into `EMAIL_FALLBACK` rather than typed into it: two hundred keys
 * inside the file that also holds the translation runtime would bury the
 * runtime, and this half is edited for a completely different reason — a
 * sentence changes, not a cache. Downstream nothing notices: the seeder and
 * `serverTranslationSeed` both read `EMAIL_FALLBACK`, which still contains
 * every one of these.
 *
 * Shape: `email.<template>.title` is the heading, `email.<template>.body` the
 * paragraph under the greeting. Field labels, buttons, footers and closing
 * sentences are SHARED (`email.field.*`, `email.cta.*`, `email.footer.*`,
 * `email.help.*`) — sixty templates naming "Date" is one key, not sixty
 * (rule 34), and it is the difference between one row to translate and sixty.
 */
export const CATALOGUE_FALLBACK: Record<string, string> = {
  // --- Shared field labels -------------------------------------------------
  'email.field.pod': 'Pod',
  'email.field.challenge': 'Challenge',
  'email.field.podTitle': 'Pod',
  'email.field.date': 'Date',
  'email.field.time': 'Time',
  'email.field.venue': 'Venue',
  'email.field.host': 'Host',
  'email.field.hostContact': 'Host contact',
  'email.field.venueContact': 'Venue contact',
  'email.field.clubAdmin': 'Club admin',
  'email.field.club': 'Club',
  'email.field.amount': 'Amount',
  'email.field.reason': 'Reason',
  'email.field.refund': 'Refund',
  'email.field.refundDays': 'Reaches you in',
  'email.field.brand': 'Brand',
  'email.field.product': 'Product',
  'email.field.quantity': 'Quantity added',
  'email.field.available': 'Units left',
  'email.field.paymentId': 'Reference',
  'email.field.invoiceNo': 'Invoice',
  'email.field.items': 'Items',
  'email.field.recipient': 'For',
  'email.field.category': 'Category',
  'email.field.subject': 'Subject',
  'email.field.ticketNo': 'Ticket',
  'email.field.meetingLink': 'Meeting link',
  'email.field.email': 'Account',
  'email.field.spots': 'Spots booked',
  'email.field.hours': 'Time left',
  'email.field.device': 'Device',
  'email.field.place': 'Location',
  'email.field.when': 'When',
  'email.field.orderNo': 'Order',
  'email.field.notes': 'Notes',
  'email.field.campaign': 'Placement',
  'email.field.resolution': 'Our response',
  'email.field.status': 'Status',
  'email.field.courier': 'Courier',
  'email.field.trackingNo': 'Tracking number',
  'email.field.returnNo': 'Return',
  'email.field.autoshipEvery': 'Every (weeks)',
  'email.field.eachDelivery': 'Each delivery',
  'email.field.nextOrderOn': 'Order goes out on',
  'email.field.totalToday': 'Total at today’s price',

  // --- Shared callout captions --------------------------------------------
  'email.label.pod': 'Pod',
  'email.label.venue': 'Venue',
  'email.label.brand': 'Brand',
  'email.label.product': 'Product',
  'email.label.account': 'Account',
  'email.label.payout': 'Payout',
  'email.label.meeting': 'Meeting',
  'email.label.ticket': 'Ticket',
  'email.label.application': 'Application',
  'email.label.category': 'Category',
  'email.label.ad': 'Ad',
  'email.label.refund': 'Refund',
  'email.label.order': 'Order',
  'email.label.giftCard': 'Gift card',
  'email.label.signIn': 'Sign-in',
  'email.label.grievance': 'Grievance',
  'email.label.storeGrievance': 'Complaint number',
  'email.label.report': 'Report',
  'email.label.club': 'Club',

  // --- Shared buttons ------------------------------------------------------
  'email.cta.viewPod': 'View the pod',
  'email.cta.viewChallenge': 'Watch the live challenge',
  'email.cta.viewChallengeResult': 'View final scores',
  'email.cta.openApp': 'Open Duncit',
  'email.cta.openPartners': 'Open the Partners console',
  'email.cta.giveFeedback': 'Leave your feedback',
  'email.cta.reviewRequest': 'Review the request',
  'email.cta.openTicket': 'Open your ticket',
  'email.cta.joinMeeting': 'Join the meeting',
  'email.cta.viewPayout': 'View your payouts',
  'email.cta.manageStock': 'Manage your stock',
  'email.cta.manageAutoship': 'Skip or cancel',
  'email.cta.viewOrder': 'View your order',
  'email.cta.viewGiftCard': 'View your gift cards',
  'email.cta.retryPayment': 'Try booking again',
  'email.cta.viewAd': 'View your ad',
  'email.cta.completePod': 'Complete the pod',
  'email.cta.reviewSlot': 'Decide on the request',
  'email.cta.secureAccount': 'Review your account security',
  'email.cta.contactSupport': 'Contact support',
  'email.cta.shopNow': 'Shop now',
  'email.cta.viewCart': 'Return to your cart',
  'email.cta.orderNow': 'Order this delivery',

  // --- Shared footer sentences ---------------------------------------------
  'email.footer.account':
    "You're receiving this because it concerns your Duncit account.",
  'email.footer.podJoined': "You're receiving this because you joined this pod on Duncit.",
  'email.footer.purchase': "You're receiving this because you paid for this on Duncit.",
  'email.footer.podHosted': "You're receiving this because you host this pod on Duncit.",
  'email.footer.podVenue': "You're receiving this because this pod is booked at your venue.",
  'email.footer.podClub': "You're receiving this because you are the club admin for this pod.",
  'email.footer.onboarding':
    "You're receiving this because you applied to partner with Duncit.",
  'email.footer.payout': "You're receiving this because you are paid through Duncit.",
  'email.footer.support': 'This message is part of your support conversation with Duncit.',
  'email.footer.brand': "You're receiving this because you run a brand on Duncit.",
  'email.footer.venue': "You're receiving this because you list a venue on Duncit.",
  'email.footer.host': "You're receiving this because you host on Duncit.",
  'email.footer.clubAdmin': "You're receiving this because you are a Duncit club admin.",
  'email.footer.autoPod': "You're receiving this because you enrolled in this Auto Pod on Duncit.",
  'email.footer.ads': "You're receiving this because you advertise on Duncit.",
  'email.footer.security':
    "You're receiving this because it affects the security of your Duncit account. Security notices cannot be switched off.",
  'email.footer.grievance': "You're receiving this because you raised a grievance with Duncit.",
  'email.footer.storeGrievance': "You're receiving this because you raised a complaint with the Duncit pet store.",

  // --- Shared closing sentences --------------------------------------------
  'email.help.refundTiming':
    'Refunds go back to the method you paid with. Your bank decides exactly when it appears — if it has not by then, reply to this email and we will trace it.',
  'email.help.noAction': 'Nothing is needed from you — this is just so you know.',
  'email.help.invoiceAttached':
    'Your invoice is attached to this email as a PDF. Keep it — it is the document you claim against, and we cannot re-issue it with different details later.',
  'email.help.onboardingNext':
    'We will confirm the call and send you the link. If the time no longer works, reply to this email and we will move it.',
  'email.help.meetingMoved':
    'Your earlier slot has been released, so this new one is the time to keep. If it does not work either, reply to this email and we will move it again.',
  'email.help.accountPaused':
    'Nothing has been deleted. Reply to this email if you think this is a mistake, or if you want it switched back on.',
  'email.help.accountLive':
    'Nothing changed while it was paused — everything is exactly as you left it.',
  'email.help.feedbackWhy':
    'It takes under a minute, and it is what decides who gets to host, list and sell on Duncit next.',
  'email.help.payoutTiming':
    'Approved payouts settle into your Duncit wallet, and withdrawals reach your bank on the next cycle.',
  'email.help.supportReply':
    'Reply to this email and it lands straight on the ticket — no need to open anything.',
  'email.help.slotDecision':
    'A slot only holds while the request is open. If nobody decides, the host has to find another room.',
  'email.help.changeRequestOffer':
    'Nothing changes until you answer. Passing costs you nothing and simply sends the pod to the next partner on the list.',
  'email.help.stockWhy':
    'A product with no stock stops being sellable and drops out of the pod product picker until you restock it.',

  // --- Member: pod cancelled, by whoever cancelled it ----------------------
  'email.userPodCancelledHost.title': 'This pod has been cancelled',
  'email.userPodCancelledHost.body':
    'The host has cancelled the pod below, so your spot is gone and your payment is being refunded. We are sorry — this is not the message we want to be sending you.',
  'email.userPodCancelledVenue.title': 'This pod has been cancelled',
  'email.userPodCancelledVenue.body':
    'The venue has withdrawn the room for the pod below, so it cannot go ahead and your payment is being refunded. Your host is looking for another slot.',
  'email.userPodCancelledDuncit.title': 'This pod has been cancelled',
  // No "in full": the auto-cancel sweep sends this too, and its refund follows
  // the venue's cancellation policy — the figure in the rows is the promise.
  'email.userPodCancelledDuncit.body':
    'We have had to cancel the pod below. The refund due to you is shown here, and you do not need to do anything to claim it.',

  // --- Member: the rest ----------------------------------------------------
  'email.userChallengeLive.title': 'Your challenge is now live',
  'email.userChallengeLive.body':
    'The challenge below has just started at your pod. Follow the live scores, and take part where the host has opened voting.',
  'email.userChallengeResult.title': 'The results are in',
  'email.userChallengeResult.body':
    'The final result of the challenge below has been published. See the winners and the full leaderboard.',
  'email.userPodReminder.title': 'Your pod is coming up',
  'email.userPodReminder.body':
    'This is your reminder for the pod below. Bring what you need, get there a few minutes early, and your host will check you in on the door.',
  'email.userPaymentFailed.title': 'That payment did not go through',
  'email.userPaymentFailed.body':
    'Your bank did not complete the payment, so no spot is being held for you and nothing has been charged. The pod is still open — try again and the seat is yours.',
  'email.userReplacementNotFound.title': 'No replacement was found',
  'email.userReplacementNotFound.body':
    'Nobody took the spot you released before the pod started, so it stayed empty and no refund is due on it. Releasing a spot earlier gives it the best chance of being taken.',
  'email.userPodFeedback.title': 'How was it?',
  'email.userPodFeedback.body':
    'You were at the pod below. A rating from you tells the next person whether to book it — and tells the host what to keep doing.',
  'email.userAccountSuspended.title': 'Your account has been suspended',
  'email.userAccountSuspended.body':
    'Your Duncit account has been suspended, so you cannot book or join pods for now. Bookings you have already paid for are unaffected.',
  'email.userAccountReactivated.title': 'Your account is active again',
  'email.userAccountReactivated.body':
    'Your Duncit account has been restored. You can book and join pods again, and everything you had before is still there.',

  // --- Host onboarding ------------------------------------------------------
  'email.hostOnboardingBooked.title': 'Your host interview is booked',
  'email.hostOnboardingBooked.body':
    'Thanks for applying to host on Duncit. We have your interview slot below — it is a short call about what you want to run and where.',
  'email.hostOnboardingScheduled.title': 'Your host interview is confirmed',
  'email.hostOnboardingScheduled.body':
    'Your host interview is confirmed for the time below. The call link is in this email, so keep it handy.',
  'email.hostOnboardingRescheduled.title': 'Your host interview has moved',
  'email.hostOnboardingRescheduled.body':
    'Your host interview has been moved. The new slot is below — nothing else about your application changes, and we will see you then.',
  'email.hostOnboardingApproved.title': 'You are a Duncit host',
  'email.hostOnboardingApproved.body':
    'Your host application is approved. Sign in to the Partners console with the account below and you can create your first pod straight away.',
  'email.hostOnboardingRejected.title': 'About your host application',
  'email.hostOnboardingRejected.body':
    'We reviewed your application to host on Duncit and are not able to approve it this time. The reason is below, and you are welcome to apply again.',

  // --- Venue onboarding -----------------------------------------------------
  'email.venueOnboardingBooked.title': 'Your venue interview is booked',
  'email.venueOnboardingBooked.body':
    'Thanks for offering your space to Duncit. We have your interview slot below — it is a short call about your rooms, your hours and your rates.',
  'email.venueOnboardingScheduled.title': 'Your venue interview is confirmed',
  'email.venueOnboardingScheduled.body':
    'Your venue interview is confirmed for the time below. The call link is in this email, so keep it handy.',
  'email.venueOnboardingRescheduled.title': 'Your venue interview has moved',
  'email.venueOnboardingRescheduled.body':
    'Your venue interview has been moved. The new slot is below — nothing else about your application changes, and we will see you then.',
  'email.venueOnboardingApproved.title': 'Your venue is approved',
  'email.venueOnboardingApproved.body':
    'Your venue application is approved. Sign in to the Partners console with the account below to add your rooms and open your availability.',
  'email.venueOnboardingRejected.title': 'About your venue application',
  'email.venueOnboardingRejected.body':
    'We reviewed your application to list a venue on Duncit and are not able to approve it this time. The reason is below, and you are welcome to apply again.',

  // --- Brand onboarding -----------------------------------------------------
  'email.ecommOnboardingBooked.title': 'Your brand interview is booked',
  'email.ecommOnboardingBooked.body':
    'Thanks for wanting to sell through Duncit. We have your interview slot below — it is a short call about your products, your stock and your fulfilment.',
  'email.ecommOnboardingScheduled.title': 'Your brand interview is confirmed',
  'email.ecommOnboardingScheduled.body':
    'Your brand interview is confirmed for the time below. The call link is in this email, so keep it handy.',
  'email.ecommOnboardingRescheduled.title': 'Your brand interview has moved',
  'email.ecommOnboardingRescheduled.body':
    'Your brand interview has been moved. The new slot is below — nothing else about your application changes, and we will see you then.',
  'email.ecommOnboardingApproved.title': 'Your brand is approved',
  'email.ecommOnboardingApproved.body':
    'Your brand application is approved. Sign in to the Partners console with the account below to list your first products and set your stock.',
  'email.ecommOnboardingRejected.title': 'About your brand application',
  'email.ecommOnboardingRejected.body':
    'We reviewed your application to sell on Duncit and are not able to approve it this time. The reason is below, and you are welcome to apply again.',

  // --- Freelancer onboarding (no approved email: clearing drafts nothing) ---
  'email.freelancerOnboardingBooked.title': 'Your freelancer interview is booked',
  'email.freelancerOnboardingBooked.body':
    'Thanks for wanting to freelance with Duncit. We have your interview slot below — it is a short call about your skills and the work you want to take on.',
  'email.freelancerOnboardingScheduled.title': 'Your freelancer interview is confirmed',
  'email.freelancerOnboardingScheduled.body':
    'Your freelancer interview is confirmed for the time below. The call link is in this email, so keep it handy.',
  'email.freelancerOnboardingRescheduled.title': 'Your freelancer interview has moved',
  'email.freelancerOnboardingRescheduled.body':
    'Your freelancer interview has been moved. The new slot is below — nothing else about your application changes, and we will see you then.',
  'email.freelancerOnboardingRejected.title': 'About your freelancer application',
  'email.freelancerOnboardingRejected.body':
    'We reviewed your application to freelance with Duncit and are not able to take it forward this time. The reason is below, and you are welcome to apply again.',

  // --- Club admin onboarding and account -----------------------------------
  'email.clubAdminOnboardingBooked.title': 'Your club admin interview is booked',
  'email.clubAdminOnboardingBooked.body':
    'Thanks for applying to run a club on Duncit. We have your interview slot below — it is a short call about the club you want to look after.',
  'email.clubAdminOnboardingScheduled.title': 'Your club admin interview is confirmed',
  'email.clubAdminOnboardingScheduled.body':
    'Your club admin interview is confirmed for the time below. The call link is in this email, so keep it handy.',
  'email.clubAdminOnboardingRescheduled.title': 'Your club admin interview has moved',
  'email.clubAdminOnboardingRescheduled.body':
    'Your club admin interview has been moved. The new slot is below — nothing else about your application changes, and we will see you then.',
  'email.clubAdminOnboardingApproved.title': 'You are a Duncit club admin',
  'email.clubAdminOnboardingApproved.body':
    'Your club admin application is approved. Sign in to the Partners console with the account below to see the pods you now look after.',
  'email.clubAdminOnboardingRejected.title': 'About your club admin application',
  'email.clubAdminOnboardingRejected.body':
    'We reviewed your application to be a Duncit club admin and are not able to approve it this time. The reason is below, and you are welcome to apply again.',
  'email.clubAdminAccountSuspended.title': 'Your club admin access has been suspended',
  'email.clubAdminAccountSuspended.body':
    'Your club admin access has been suspended, so the pods you looked after have been handed to somebody else for now.',
  'email.clubAdminAccountReactivated.title': 'Your club admin access is active again',
  'email.clubAdminAccountReactivated.body':
    'Your club admin access has been restored. The pods assigned to you are back in your console.',

  // --- Host, running ---------------------------------------------------------
  'email.hostSlotApproved.title': 'Your slot was approved',
  'email.hostSlotApproved.body':
    'The venue has approved the slot you asked for, so the pod below can go ahead at that time. Nothing else is needed from you.',
  'email.hostSlotRejected.title': 'Your slot was not approved',
  'email.hostSlotRejected.body':
    'The venue could not give you the slot you asked for. Pick another time or another venue and the pod can still run.',
  'email.hostSlotExpired.title': 'Time ran out on your slot request',
  'email.hostSlotExpired.body':
    'Your request was cancelled automatically because the time to answer ran out. Pick this venue again or another one and the pod can still run.',
  'email.hostPodPublished.title': 'Your pod is live',
  'email.hostPodPublished.body':
    'The pod below is published and taking bookings. Your club admin is named here — they are who to reach on the day.',
  'email.hostPodFull.title': 'Your pod is full',
  'email.hostPodFull.body':
    'Every spot on the pod below is booked. Mark attendance on the day: your payout is worked out on exactly who is marked present.',
  'email.hostPodCancellationRequested.title': 'Your cancellation is in',
  'email.hostPodCancellationRequested.body':
    'We have your request to cancel the pod below. Everyone who had booked is being told and refunded, and the venue slot is released.',
  'email.hostPodAutoCancelled.title': 'Your pod has been cancelled',
  'email.hostPodAutoCancelled.body':
    'The pod below could not cover its venue cost, so it has been cancelled automatically. Everyone who had booked is being told and refunded under the venue’s cancellation policy, and the venue slot is released.',
  'email.autoPodReleased.title': 'This Auto Pod has been released',
  'email.autoPodReleased.body':
    'The Auto Pod below was not fully assigned within its window, so it has been released. Whatever you had enrolled — your venue slot, yourself as host, or your club — is released with it.',
  'email.autoPodReleased.window': 'Assignment window',
  'email.autoPodReleased.hoursUnit': 'hours',
  'email.autoPodReleased.missing': 'Not completed by',
  'email.autoPodReleased.yourPart': 'Your part',
  'email.hostCompletePodReminder.title': 'This pod still needs completing',
  'email.hostCompletePodReminder.body':
    'The pod below has finished but is not marked complete, and nobody is paid until it is. Completing it also locks the attendance, so check the roster first. Miss the deadline and you can no longer mark attendance for this pod, and your share of it is nil.',
  'email.hostCompletePodReminder.deadline': 'Complete it before',
  'email.hostPodCancellationRisk.title': 'Your pod is at risk of being cancelled',
  'email.hostPodCancellationRisk.body':
    'The bookings on the pod below do not yet cover the venue’s booked slot price. If that is still true when the auto-cancel deadline arrives, the pod is cancelled automatically and everyone who booked is refunded. The figures are below, and so is what closes the gap.',
  'email.clubAdminPodCancellationRisk.title': 'A pod in your club is at risk of being cancelled',
  'email.clubAdminPodCancellationRisk.body':
    'The bookings on the pod below do not yet cover the venue’s booked slot price. If that is still true when the auto-cancel deadline arrives, the pod is cancelled automatically and everyone who booked is refunded. The host has been told too; the figures and what closes the gap are below.',
  // Shared by both cancellation-risk emails, and the "bookings needed" phrase
  // is also what the WhatsApp message carries — it is resolved per recipient.
  'email.podCancellationRisk.collected': 'Collected so far',
  'email.podCancellationRisk.venueCost': 'Venue cost',
  'email.podCancellationRisk.shortfall': 'Short by',
  'email.podCancellationRisk.bookingsNeeded': 'Bookings needed',
  'email.podCancellationRisk.cancelDeadline': 'Cancelled automatically on',
  'email.podCancellationRisk.bookingsNeededCount': '{{count}} more bookings at the current ticket price',
  'email.podCancellationRisk.cannotCover':
    'More than the pod can hold — change the venue slot or the ticket price',
  'email.podCancellationRisk.howToFixHost':
    'To fix it: share the pod link and fill the spots before the deadline, or ask your Club Admin to move the pod to a cheaper slot or change the ticket price. You will be alerted again while the pod stays at risk.',
  'email.podCancellationRisk.howToFixClubAdmin':
    'To fix it: help the host fill the spots before the deadline, move the pod to a cheaper venue slot, or change the ticket price. You will be alerted again while the pod stays at risk.',
  'email.hostPodFeedback.title': 'How did your pod go?',
  'email.hostPodFeedback.body':
    'You ran the pod below. Tell us how the venue, the turnout and the day itself went — it is what decides where we book you next.',

  // --- Venue, running --------------------------------------------------------
  'email.venueNewAdded.title': 'Your venue has been added',
  'email.venueNewAdded.body':
    'We have your new venue and it is with our team for review. Once it is approved, hosts can start asking for your slots.',
  'email.venueSlotPendingReminder.title': 'A slot request is still waiting',
  'email.venueSlotPendingReminder.body':
    'A host is waiting on your decision for the slot below, and the pod is close. Approving or declining takes one tap.',
  'email.venueChangeRequestOffer.title': 'A pod needs a venue',
  'email.venueChangeRequestOffer.body':
    'The venue currently holding this pod has asked Duncit to move it. If you can take it, approve the slot below and the pod moves to you — the seats already sold come with it. If you cannot, pass and we will ask somebody else.',
  'email.hostChangeRequestOffer.title': 'A pod needs a host',
  'email.hostChangeRequestOffer.body':
    'The host running this pod has asked Duncit to hand it over. If you can run it, approve below and it becomes yours — the venue, the date and everyone who has already booked stay exactly as they are. If you cannot, pass and we will ask somebody else.',
  'email.clubAdminChangeRequestOffer.title': 'A club needs an admin',
  'email.clubAdminChangeRequestOffer.body':
    'The admin of this club has asked Duncit to hand it over. If you can take it on, approve below and you become the club’s admin — its pods, its members and its payouts come with it. If you cannot, pass and we will ask somebody else.',
  'email.venueSlotApproved.title': 'You approved a slot',
  'email.venueSlotApproved.body':
    'You approved the slot below, so it is now blocked in your calendar and the pod can go live.',
  'email.venueSlotRejected.title': 'You declined a slot',
  'email.venueSlotRejected.body':
    'You declined the slot below. It is back in your availability and the host has been told to find another time.',
  'email.venuePodPublished.title': 'A pod is live at your venue',
  'email.venuePodPublished.body':
    'The pod below is published and taking bookings at your venue. The club admin named here is who to reach on the day.',

  // --- Brand, running --------------------------------------------------------
  'email.ecommBrandSubmitted.title': 'Your brand is under review',
  'email.ecommBrandSubmitted.body':
    'Thanks — the brand below is with our Products team. They verify the business details, documents and both your ShipRocket and Razorpay connections, and you will hear from us once it is approved. You can follow its status in the Partners console.',
  'email.ecommBrandRejected.title': 'We could not approve your brand yet',
  'email.ecommBrandRejected.body':
    'The brand below was not approved this time. The reason from our reviewer is beneath it. Update the brand in the Partners console and submit it again whenever you are ready.',
  'email.ecommBrandDeleted.title': 'Your brand has been removed',
  'email.ecommBrandDeleted.body':
    'The brand below has been removed from Duncit, along with its pickup addresses. Orders already placed are not affected. You can register a new brand from the Partners console at any time.',
  'email.ecommBrandReviewRequested.title': 'A brand is waiting for review',
  'email.ecommBrandReviewRequested.body':
    'A partner has submitted the brand below. Open Brands Review, check every section — business, documents, integrations and the signed consent — and approve or reject it.',
  'email.ecommBrandAdded.title': 'Your brand has been added',
  'email.ecommBrandAdded.body':
    'We have your new brand and it is with our team for review. Once it is approved you can list products against it.',
  'email.ecommProductAdded.title': 'Your product is listed',
  'email.ecommProductAdded.body':
    'The product below is now listed with the stock you set. Hosts can add it to their pods and shoppers can find it in the Pod Shop.',
  'email.ecommStockLow.title': 'This product is running low',
  'email.ecommStockLow.body':
    'The product below has dropped to the low-stock mark you set. Restock it before it runs out and stops selling.',
  'email.ecommStockOut.title': 'This product is out of stock',
  'email.ecommStockOut.body':
    'The product below has run out. It is no longer sellable and has dropped out of the pod product picker until you restock it.',
  'email.ecommOrderFeedback.title': 'How did that order go?',
  'email.ecommOrderFeedback.body':
    'A pod carrying your product has finished. Tell us how the order went — fulfilment, packaging, anything that slowed it down.',

  // --- Club admin, running ---------------------------------------------------
  'email.clubAdminHostHelp.title': 'A host needs your help',
  'email.clubAdminHostHelp.body':
    'The host of the pod below has asked for help. Their contact is here so you can reach them directly.',
  'email.clubAdminVenueHelp.title': 'A venue needs your help',
  'email.clubAdminVenueHelp.body':
    'The venue for the pod below has asked for help. Their contact is here so you can reach them directly.',
  'email.clubAdminVenueSlotsNeeded.title': 'Your club has no open venue slots',
  'email.clubAdminVenueSlotsNeeded.body':
    'A host tried to create a pod in the club below, but none of its venues has an open slot right now, so the pod could not be planned. Please speak to the venues of this club and ask them to publish available slots. The host’s contact is here if you would like to reach them directly.',

  // --- Support ----------------------------------------------------------------
  'email.supportTicketCreated.title': 'We have your request',
  'email.supportTicketCreated.body':
    'Your support request is in and has the reference below. Quote it in anything you send us about this, and we will come back to you shortly.',
  'email.supportTicketInProgress.title': 'Someone is on it',
  'email.supportTicketInProgress.body':
    'One of our agents has picked up your ticket and is looking into it now.',
  'email.supportTicketUpdated.title': 'There is a new reply',
  'email.supportTicketUpdated.body':
    'An agent has replied on your ticket. Open it to read the whole thread, or just reply to this email.',
  'email.supportTicketResolved.title': 'This ticket is resolved',
  'email.supportTicketResolved.body':
    'We have marked your ticket resolved. If it is not sorted, reopen it from the link below and it goes straight back to the same agent.',
  'email.supportTicketReopened.title': 'This ticket is open again',
  'email.supportTicketReopened.body':
    'Your ticket has been reopened and is back with our team. Nothing from the original thread has been lost.',
  'email.supportFeedback.title': 'How did we do?',
  'email.supportFeedback.body':
    'Your ticket is closed. Tell us how the support itself went — it is the only way we find out where we are slow.',

  // --- Grievance: each status Legal moves it to --------------------------------
  'email.grievanceInReview.title': 'Your grievance is in review',
  'email.grievanceInReview.body':
    'Our Grievance Officer has picked up your grievance and is looking into it now. We will write again as soon as there is an outcome.',
  'email.grievanceResolved.title': 'Your grievance is resolved',
  'email.grievanceResolved.body':
    'Our Grievance Officer has resolved your grievance. What we did about it is below.',
  'email.grievanceRejected.title': 'About your grievance',
  'email.grievanceRejected.body':
    'Our Grievance Officer has reviewed your grievance and closed it without action. The reason is below.',

  // --- Pet store complaints: the store's own team, never Duncit Legal ----------
  'email.storeGrievanceReceived.title': 'We have your complaint',
  'email.storeGrievanceReceived.body':
    'The pet store has recorded your complaint. A copy of what you told us is below. We will give you a decision within one month of receiving it, usually sooner.',
  'email.storeGrievanceInReview.title': 'We are looking into your complaint',
  'email.storeGrievanceInReview.body': 'The pet store team has started on your complaint and will write again with a decision.',
  'email.storeGrievanceResolved.title': 'Your complaint is resolved',
  'email.storeGrievanceResolved.body': 'The pet store team has resolved your complaint. What we did is below.',
  'email.storeGrievanceRejected.title': 'About your complaint',
  'email.storeGrievanceRejected.body':
    'The pet store team has reviewed your complaint and closed it without action. The reason is below.',
  'email.storeGrievance.footer':
    'Reply to this email if you have anything to add. If you are not satisfied, you can also call the National Consumer Helpline on 1915 or use consumerhelpline.gov.in.',

  // --- Content reports: a Legal reviewer writing about one ---------------------
  'email.contentReportMessage.title': 'About a content report',
  'email.contentReportMessage.body':
    'Our Legal team is writing to you about content that was reported on Duncit. Their message is below.',
  'email.contentReportReceived.title': 'We have your report',
  'email.contentReportReceived.body':
    'Thanks for telling us. Our Legal team reviews every report, and we will email you again when we have decided what to do.',
  'email.contentReportReceived.help':
    'You do not need to report the same content again. If you report it twice, we update your first report.',
  'email.contentReportActioned.title': 'We removed the content you reported',
  'email.contentReportActioned.body':
    'Our Legal team reviewed your report and took the content down. Thank you for helping keep Duncit safe.',
  'email.contentReportActioned.help': 'Reply to this email if you want to tell us more, and quote the report reference.',
  'email.contentReportDismissed.title': 'We reviewed the content you reported',
  'email.contentReportDismissed.body':
    'Our Legal team reviewed your report and found that the content does not break our community guidelines, so it stays up.',
  'email.contentReportDismissed.help':
    'If you think we missed something, reply to this email with the report reference and tell us more.',
  'email.contentRemovedOwner.title': 'We removed content you shared',
  'email.contentRemovedOwner.body':
    'Our Legal team reviewed a report about content you shared on Duncit and took it down, because it breaks our community guidelines.',
  'email.contentRemovedOwner.help':
    'If you think this was a mistake, reply to this email with the report reference and we will look at it again.',
  'email.contentReport.footerReporter': "You're receiving this because you reported content on Duncit.",
  'email.contentReport.footerOwner': "You're receiving this because it concerns content you shared on Duncit.",
  'email.contentReportMessage.help':
    'Reply to this email if you want to tell us more, and quote the report reference so we can find it.',
  'email.profileBlocked.title': 'You blocked an account',
  'email.profileBlocked.body':
    'They can no longer follow you or see your posts and stories, and you will not see theirs. They have not been told.',
  'email.profileBlocked.help':
    'Changed your mind? Open their profile, tap the three dots and choose Unblock. If they are harassing you, report the profile too so our Legal team can look into it.',

  // --- Security ----------------------------------------------------------------
  'email.recentAccountLogin.title': 'A new sign-in to your account',
  'email.recentAccountLogin.body':
    'Your Duncit account was just signed in to from a device we have not seen before. If that was you, there is nothing to do. If it was not, change your password now.',
  'email.passwordChanged.title': 'Your password was changed',
  'email.passwordChanged.body':
    'The password on your Duncit account has been changed. If you did not do this, reset it immediately and write to us — somebody else has access.',

  // --- Ads ------------------------------------------------------------------------
  'email.adInReview.title': 'Your ad is in review',
  'email.adInReview.body':
    'We have your ad and it is with our team. We check the creative and the placement before anything goes live, and we will write again either way.',
  'email.adLive.title': 'Your ad is live',
  'email.adLive.body':
    'Your ad is approved and now showing in the placement below. Its performance is in the Ads console from the moment it starts.',
  'email.adRejected.title': 'About your ad',
  'email.adRejected.body':
    'We reviewed your ad and cannot run it as it stands. The reason is below — fix it and resubmit, and we will look again.',

  // --- Receipts: one per thing a checkout can buy ------------------------------------
  'email.paymentReceiptPod.title': 'Your pod booking is paid',
  'email.paymentReceiptPod.body':
    'Your spot is held and paid for. Everything you need on the day is below, and your ticket arrives in its own email.',
  'email.paymentReceiptProduct.title': 'Your order is paid',
  'email.paymentReceiptProduct.body':
    'We have your payment and your order is being prepared. We will write again the moment it ships or is ready to collect.',
  'email.paymentReceiptGiftCard.title': 'Your gift card is paid',
  'email.paymentReceiptGiftCard.body':
    'The card is bought and on its way. The code itself goes to whoever the card is for, in an email of its own — this one is your record of the purchase.',

  // --- Shop refunds ------------------------------------------------------------------
  'email.orderRefund.title': 'Your refund is on its way',
  'email.orderRefund.body':
    'We have refunded the order below. Nothing is needed from you — the money goes back to the method you paid with.',

  // --- Pet store (ecomm.duncit.com) --------------------------------------------------
  'email.storeOrderCod.title': 'Your order is confirmed',
  'email.storeOrderCod.body':
    'Thank you for your order. You pay when it arrives — keep the amount below ready for the courier. We will write again when it ships.',
  'email.storeOrderUpdate.title': 'An update on your order',
  'email.storeOrderUpdate.body':
    'Your pet store order has moved along. Where it is now is below, and the button opens its full tracking.',
  'email.storeReturnUpdate.title': 'An update on your return',
  'email.storeReturnUpdate.body':
    'We have looked at your return request. Its status and anything we need from you are below.',
  'email.storeBackInStock.title': 'It is back in stock',
  'email.storeBackInStock.body':
    'You asked us to tell you when this was back. It is on the shelf again — stock is limited, so do not wait too long.',
  'email.storeAutoshipDue.title': 'Your next delivery is due',
  'email.storeAutoshipDue.body':
    'Your Autoship subscription says it is time for the next one. Order it in one tap — your autoship discount is applied at checkout.',
  'email.storeAutoshipUpcoming.title': 'Your next order is coming up',
  'email.storeAutoshipUpcoming.body':
    'Your Autoship places the next order by itself on the date below, and you pay when it arrives. The total includes delivery and fees. If you do not want it, skip or cancel it before that date. It takes one tap.',
  'email.storeTicketReceived.title': 'We have your message',
  'email.storeTicketReceived.body':
    'Thank you for writing to the Duncit Pet Store. Our team will reply by email, and your ticket number is below.',
  'email.storeTicketReply.title': 'We have replied',
  'email.storeTicketReply.body':
    'The Duncit Pet Store team has answered your ticket. The reply is below, and you can write back from the store.',
  'email.storeTicketResolved.title': 'Your ticket is resolved',
  'email.storeTicketResolved.body':
    'We have marked your pet store ticket as resolved. If something is still not right, write to us from the store.',
  'email.storeCartReminder.title': 'You left something in your cart',
  'email.storeCartReminder.body':
    'Your pet store cart is saved and waiting. Pick up where you left off whenever you are ready.',
  // --- Pod Shop orders after checkout (catalogue.podShopOrders) ---------------
  'email.podShopOrderCancelled.title': 'We are sorry — your order was cancelled',
  'email.podShopOrderCancelled.body':
    'We had to cancel your Pod Shop order, and we are really sorry for the trouble. Your money is on its way back in full: to the payment you used (banks usually take 5–7 working days), and any Duncit Coins you spent are already back in your balance.',
  'email.podShopOrderCancelled.footer':
    'Questions about this refund? Reply to this email or reach us from Help in the app — quote your order number.',
  'email.podShopReturnUpdate.title': 'An update on your return',
  'email.podShopReturnUpdate.body': 'Here is where your return stands. We will write again at the next step.',
  'email.ecommReturnRequested.title': 'A return is waiting for you',
  'email.ecommReturnRequested.body':
    'A buyer has asked to return goods from the order below. Please approve or reject the return in the Partners console.',
  'email.ecommReturnRequested.pushTitle': 'Return requested on order {order_no}',
  'email.ecommReturnRequested.pushBody': 'Return {return_no} is waiting for your decision.',
  'email.catalogDeletionUpdate.title': 'An update on your deletion request',
  'email.catalogDeletionUpdate.body':
    'The Duncit Products team has updated the deletion request you raised. You can follow it, or withdraw it while it is still open, from the partner portal.',
  'email.productCartReminder.title': 'Your cart is calling',
  'email.productCartReminder.body':
    'You left a few things in your Pod Shop cart. They are saved and waiting — check out before they sell out.',
  // --- Automation message (catalogue.automation) ------------------------------
  'email.automationMessage.title': 'A message from {{app_name}}',
  'email.automationMessage.footer':
    "You're receiving this because you wrote to Duncit, or asked to hear from us.",
  // --- Analytics reports (catalogue.analytics) --------------------------------
  'email.analyticsReport.title': 'Your analytics report',
  'email.analyticsReport.body':
    'Here are the numbers from the Duncit Analytics dashboards you follow, each beside the period before. The full report, rankings included, is attached as a PDF.',
  'email.analyticsReport.periodLabel': 'Period',
  'email.analyticsReport.periodValue': 'Last {days} days · {from} – {to}',
  'email.analyticsReport.dailyTitle': 'Daily analytics report',
  'email.analyticsReport.weeklyTitle': 'Weekly analytics report',
  'email.analyticsReport.openDashboard': 'Open this dashboard',
  'email.analyticsReport.openAnalytics': 'Open Analytics',
  'email.analyticsReport.pdfNote':
    'The attached PDF carries every figure above and each dashboard’s ranking. The dashboards themselves are live: open them for the charts, or to read another period.',
  'email.analyticsReport.pdfHeading': 'ANALYTICS REPORT',
  'email.analyticsReport.generatedLabel': 'Generated',
  'email.analyticsReport.preparedFor': 'Prepared for',
  'email.analyticsReport.nameColumn': 'Name',
  'email.analyticsReport.aiHeading': 'What stands out',
  'email.analyticsReport.aiHighlights': 'Going well',
  'email.analyticsReport.aiConcerns': 'Needs attention',
  'email.analyticsReport.aiWatch': 'Keep an eye on',
  'email.analyticsReport.aiNote': 'Written by AI from the numbers below. Check the figures before acting on it.',
  'email.analyticsReport.pdfClosing': 'Open the live dashboards for the charts, and to read any other period:',
  'email.analyticsReport.footer':
    'You are receiving this because an Analytics manager subscribed you to Duncit analytics reports. Ask them to change or stop it.',
  'email.analyticsSubscribed.title': 'You’re subscribed to Duncit analytics',
  'email.analyticsSubscribed.body':
    'An Analytics manager has added you to the Duncit analytics reports. Each report brings the dashboards below to your inbox, with a PDF of the full numbers attached.',
  'email.analyticsSubscribed.scheduleLabel': 'When it arrives',
  'email.analyticsSubscribed.scheduleDaily': 'Every day at {time} ({zone})',
  'email.analyticsSubscribed.scheduleWeekly': 'Every {day} at {time} ({zone})',
  'email.analyticsSubscribed.schedulePaused': 'Sending is paused for now. Your first report arrives once it is switched on.',
  'email.analyticsSubscribed.dashboardsLabel': 'Dashboards',
  'email.analyticsSubscribed.periodLabel': 'Each report covers',
  'email.analyticsSubscribed.periodValue': 'The last {days} days',
  'email.analyticsSubscribed.help': 'Not expecting this? Write to {{support_email}} and you will be taken off the list.',
  'email.analyticsAlert.title': 'An analytics alert tripped',
  'email.analyticsAlert.body': 'The tile this alert watches has crossed the line you set. The number and the rule are below, with a link to the records behind it.',
  'email.analyticsAlert.valueLabel': 'The number now',
  'email.analyticsAlert.nameLabel': 'Alert',
  'email.analyticsAlert.tileLabel': 'Tile',
  'email.analyticsAlert.ruleLabel': 'Alert when it',
  'email.analyticsAlert.changeLabel': 'Against the period before',
  'email.analyticsAlert.periodLabel': 'Period',
  'email.analyticsAlert.openDetails': 'See the details',
  'email.analyticsAlert.help': 'While the number stays past the line you will hear once a day. Change or pause the alert in Analytics > Settings > Alerts.',
  'email.analyticsAlert.footer': 'You are receiving this because you are on an alert in the Duncit Analytics console.',
  'email.analyticsAlert.subject': 'Analytics alert: {name}',
  'email.analyticsAlert.tile': '{tile} · {dashboard}',
  'email.analyticsAlert.ruleAbove': 'Goes above {threshold}',
  'email.analyticsAlert.ruleBelow': 'Drops below {threshold}',
  'email.analyticsAlert.ruleRisesBy': 'Rises by {threshold} or more against the period before',
  'email.analyticsAlert.ruleFallsBy': 'Falls by {threshold} or more against the period before',
  'email.analyticsAlert.change': '{change} against the period before',
  'email.analyticsAlert.noChange': 'No earlier period to compare with',
  'email.analyticsAlert.slack': 'Analytics alert — *{name}*: {tile} is {value} ({rule}; {period}). {url}',

  // --- Tech > App Builds > Releases ----------------------------------------
  'email.storeReleaseRejected.title': 'A release was rejected',
  'email.storeReleaseRejected.body':
    'The store refused a version of the app. The facts are below, with what to do about it and how to avoid it next time. Open Releases to see the full reason, add the reviewer’s message, and submit the latest build.',
  'email.storeReleaseApproved.title': 'A release is approved and waiting',
  'email.storeReleaseApproved.body':
    'Apple has approved this version. It is not live yet — it waits for someone to press release in App Store Connect.',
  'email.storeReleaseReminder.title': 'A release still needs you',
  'email.storeReleaseReminder.body':
    'This has been open for {hours_open} hours and nothing has changed at the store. Open Releases to act on it, or mark it resolved to stop these reminders.',
  'email.storeRelease.stateLabel': 'Store status',
  'email.storeRelease.storeLabel': 'Store',
  'email.storeRelease.versionLabel': 'Version',
  'email.storeRelease.buildLabel': 'Build',
  'email.storeRelease.detectedLabel': 'First seen',
  'email.storeRelease.reviewerLabel': 'Reviewer said',
  'email.storeRelease.adviceLabel': 'What to do',
  'email.storeRelease.causesLabel': 'Likely causes',
  'email.storeRelease.stepsLabel': 'Steps now',
  'email.storeRelease.nextTimeLabel': 'Next time',
  'email.storeRelease.openReleases': 'Open Releases',
  'email.storeRelease.help':
    'Notices go to the addresses and the Slack channel set on Tech > Mobile Applications > Settings > Notifications.',
  'email.storeRelease.footer': 'You are receiving this because you are a release contact on the Duncit Tech console.',
  'email.storeRelease.storeAppStore': 'App Store',
  'email.storeRelease.storeGooglePlay': 'Google Play',
  'email.storeRelease.noReviewerMessage': 'Not added yet — paste it on the Releases page to sharpen the advice.',
  'email.storeRelease.noAdvice': 'No advice was written for this issue.',
  'email.storeRelease.meaningRejected':
    'App Review refused the app itself — behaviour, a crash, a missing feature or a guideline the build does not meet. The reviewer’s message is in App Store Connect > Resolution Center.',
  'email.storeRelease.meaningMetadataRejected':
    'App Review refused the listing — text, screenshots, review notes or the demo account — not the binary. Fix the listing and resubmit the same build.',
  'email.storeRelease.meaningInvalidBinary':
    'Apple could not accept the uploaded build: a signing, entitlement, SDK or packaging problem named in the mail from App Store Connect.',
  'email.storeRelease.meaningDeveloperRejected': 'Someone on our side withdrew this version from review.',
  'email.storeRelease.meaningPendingDeveloperRelease':
    'Apple approved the version. It goes live only when someone presses Release this version in App Store Connect.',
  'email.storeRelease.meaningManual': 'Logged by hand from the store’s mail or console.',
  'email.storeRelease.meaningOther': 'The store reports this version as {state}.',
  'email.storeRelease.subjectRejected': '{store} rejected version {version}',
  'email.storeRelease.subjectApproved': '{store} approved version {version} — release it',
  'email.storeRelease.subjectReminder': 'Still open: {store} version {version}',
  'email.storeRelease.slackRejected':
    ':red_circle: *{store}* rejected *v{version}* (build {build}) — {state}.\n*Suggestion:* {suggestion}\n{url}',
  'email.storeRelease.slackApproved':
    ':large_green_circle: *{store}* approved *v{version}* (build {build}) — waiting for release.\n{url}',
  'email.storeRelease.slackReminder':
    ':alarm_clock: Still open after {hours} h: *{store}* *v{version}* (build {build}) — {state}.\n*Suggestion:* {suggestion}\n{url}',
};
