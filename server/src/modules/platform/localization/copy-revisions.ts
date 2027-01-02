/**
 * English copy that was REWORDED in code for keys deployed databases already hold.
 *
 * `seedDefaults` only creates keys, so a reworded bundle string never reached an
 * environment that already had the key — its stored text kept winning over the
 * client fallback, and someone had to retype it in Admin > Localization.
 *
 * Each entry is a key and the English it USED to ship with. On boot a row still
 * carrying exactly one of those texts is moved to the key's current shipped
 * text. A row an operator edited no longer matches, so it is never overwritten.
 *
 * Append the OLD text whenever you reword a key (the `update-copy` skill does).
 * An applied entry matches nothing on the next boot, so entries never need pruning.
 */
export const COPY_REVISIONS: Readonly<Record<string, readonly string[]>> = {
  'ecommPortal.sections.headerLinksHint': ['Up to {max}. Empty: the menu aisles show automatically.'],
  // Revoke cancellation became Reopen pod: refunded bookings are removed and everyone is told.
  "admin.pods.revokeCancellation": ["Revoke cancellation"],
  "admin.pods.revokeCancellationTitle": ["Revoke this cancellation?"],
  "admin.pods.revokeCancellationBody": [
    "\"{title}\" becomes visible again and takes back its venue slot and its reserved product stock.",
  ],
  "admin.pods.revokeCancellationCaveat": [
    "Everyone who booked keeps their seat, but the refunds already paid to them are NOT reversed and nobody is told the pod is back on — contact them yourself.",
  ],
  "admin.pods.revokeCancellationConfirm": ["Revoke cancellation"],
  "admin.pods.revokeCancellationDone": ["Cancellation revoked — the pod is visible again."],
  // Duncit funds the coins a buyer spends: they settle like cash inside the collection.
  "finance.paymentRelease.coinsNote": [
    "Duncit Coins on this pod: {spent} spent by buyers (already deducted from Customer collected) · {earned} earned back.",
  ],
  // The Workflows console got its screens.
  "shell.portal.workflows.promoText": ["The home of Duncit’s workflows. Its first screens are on the way."],
  "shell.portal.workflows.tagline": ["Duncit workflows, in one place."],
  // The Engagement console got its partner screens.
  "shell.portal.engagement.promoText": ["The home of Duncit engagement. Its first screens are on the way."],
  "shell.portal.engagement.tagline": ["Duncit engagement, in one place."],
  // New message finds an Instagram person by username, in the Inbox or not.
  "marketing.inbox.newMessageRecipientHint": [
    "Their Instagram or Facebook ID (shown on their conversation), or the @username of someone already in the Inbox.",
  ],
  // Marketing > Status became Custom Status.
  "marketing.status.createStatus": ["Create status"],
  "marketing.status.deleteStatus": ["Delete status"],
  "marketing.status.editStatus": ["Edit status"],
  "marketing.status.intro": [
    "A Duncit status opens the status rail in the apps — an image or a short video, with an optional link to tap through.",
  ],
  "marketing.status.mediaPickerTitle": ["Status media"],
  "marketing.status.newStatus": ["New status"],
  "marketing.status.noStatusesYet": ["No statuses yet"],
  "marketing.status.statusCreated": ["Status created"],
  "marketing.status.statusUpdated": ["Status updated"],
  // Photo banners gained the live price in a line of their own.
  "ecommPortal.homePage.promoItemHint": ["Link a tile to a product and leave the rest blank: its photo, name and price fill in and stay up to date."],
  // Gift cards became one design (no category themes), with quantity and printed delivery.
  "mweb.giftCards.sidebarBuyCaption": ["For a category or the Pod Shop"],
  "mweb.giftCards.howStep1": ["Pick a theme — any category, or the Pod Shop — choose an amount, and pay."],
  "mweb.giftCards.howStep2": [
    "The card and its code go out by email, and you can share the link too. Keeping it for yourself works the same way.",
  ],
  // Booking offers moved into Fees & Minimum Spend and took the minimum spend in.
  "venueSettings.offers.title": ["Booking offers"],
  "venueSettings.offers.intro": [
    "How hosts book your venue: the fewest guests an offer may be for, and how long you and the host each have to answer an offer or a counter before it expires. Leave a value at 0 to use Duncit’s default.",
    "How hosts book your venue: the fewest guests an offer may be for, how long you and the host each have to answer an offer or a counter before it expires, and the least each booking must bring you. Leave guests or hours at 0 to use Duncit’s default.",
  ],
  "venuePricing.fees.title": ["Fees and minimum spend"],
  // Fees & Minimum Spend: one line under each field; the long text moved into an ⓘ (*Info keys).
  "venueSettings.offers.minSpendHint": [
    "The least one booking’s offer must come to: the rate times your minimum guests, times the hours, or the flat price. A host cannot send an offer below it. 0 means no minimum.",
  ],
  "venueSettings.offers.freeBookingHint": [
    "Hosts can then pick Free as their offer to you on Create Pod. A free booking is ₹0: no venue charges, no Duncit commission and no earnings, and the pod is free for its guests. You still accept or decline each request.",
  ],
  "venuePricing.fees.subtitle": ["Added to the price. The deposit is collected at the venue and refunded."],
  "venuePricing.fees.depositHint": ["Paid at the venue, not part of the price."],
  "mweb.studioOptions.venueFeesHint": ["Minimum spend, cleaning and pet fees, deposit and GST"],
  "mweb.studioOptions.venueSettingsHint": ["Cancellation policy and booking rules"],
  // The Brand studio is called Brand, as in its Studio tab, not ecomm.
  "mweb.studioMode.ecomm": ["ecomm"],
  // Your Pods split into Your Pods, Requested Pods and Draft Pods.
  "mweb.studioOptions.yourPodsHint": ["Requested, live, past and draft pods"],
  // A venue's business amount became the least an offer may be, not a guide; then its copy became one line per field.
  "availability.offers.minBusiness.intro": [
    "Roughly what one booking should bring you. Hosts see it once they pick your venue — it is a guide for their offer, not a rule.",
    "The least one booking must bring you. Hosts see it on Create Pod, and an offer below the amount for the way they pay cannot be sent.",
  ],
  "availability.offers.minBusiness.createPodTitle": ["This venue usually expects"],
  "availability.offers.minBusiness.createPodHint": [
    "A guide from the venue — your offer can be different.",
    "Your offer must be at least the amount for the way you pay.",
  ],
  // The login landing redesign (hero, chips, round provider buttons).
  "mweb.login.titleAccent": ["back."],
  "mweb.login.subtitle": ["Pick up where you left off and find pods around you."],
  "mweb.login.createOne": ["Create one"],
  "admin.locations.launchTargetHint": [
    "Shown in the app as “We’ll launch once X people have added their names”. Default 2000.",
  ],
  "mweb.cityLaunch.shareText": [
    "Duncit is coming to {city}. Add your name so it launches sooner: {url}",
  ],
  // The waitlist page redesign (four full-height sections): the city moved out
  // of these two lines onto its own row, and the role cards were reworded.
  "mweb.cityLaunch.peopleInFor": ["people are in for {city}"],
  "mweb.cityLaunch.notifyCta": ["Notify me when {city} launches"],
  "mweb.cityLaunch.hostEyebrow": ["Club leader"],
  "mweb.cityLaunch.hostTitle": ["Want to host your own meet-ups?"],
  "mweb.cityLaunch.hostBody": [
    "Super passionate about your hobby? Love getting people together? Create your own club on Duncit.",
  ],
  "mweb.cityLaunch.venueTitle": ["Have a space people can hang out in?"],
  "mweb.cityLaunch.venueBody": [
    "Looking for more footfall at your cafe, studio, turf or ground? Make your space a community home.",
  ],
  "mweb.cityLaunch.volunteerEyebrow": ["Volunteer"],
  "mweb.cityLaunch.volunteerTitle": ["Want to help get this going?"],
  "mweb.cityLaunch.volunteerBody": [
    "Help kick-start Duncit in your city, from spreading the word to setting up meet-ups.",
  ],
  // MSG91 Settings became a page of its own beside the OTP logs, so the
  // "not configured" line stopped sending people to Environment Variables.
  "tech.msg91.notConfigured": [
    "MSG91 is not configured yet. Add the widget ID and auth key in Environment Variables → MSG91 (SMS OTP).",
  ],
  // MSG91 refused 31-day analytics windows, so the page now asks for at most 5.
  "tech.msg91.analyticsSubtitle": ["Daily OTP widget traffic from MSG91 — up to 31 days at a time."],
  // App Store Connect refuses a copyright line holding a URL; the hint now says so.
  "tech.storeListing.copyrightHint": ["e.g. 2026 Duncit. Apple requires it to submit."],
  // The finance-negative auto-cancel sweep sends this email too, and its refund
  // follows the venue's refund ladder — so the old line promised every cancelled
  // attendee a full refund the partial-refund path was never going to pay.
  "email.userPodCancelledDuncit.body": [
    "We have had to cancel the pod below. Your payment is being refunded in full, and you do not need to do anything to claim it.",
  ],
  // The line under the WhatsApp box when the account's own number is typed back.
  "mweb.contactChange.whatsappCurrent": [
    "This is your current WhatsApp number, enter a different number to make a change.",
  ],
  // The ecomm console now keeps its own pickup addresses, so an empty warehouse
  // picker no longer sends the operator to the Products console for them.
  "ecommPortal.productEditor.noWarehouses": [
    "No Duncit warehouses yet — add one under Pickup locations in the Products console.",
    "No warehouses yet — add one under Shipping › Pickup addresses.",
  ],
  // A pickup address now belongs to the ShipRocket account: the page takes in
  // whatever the account has, adding one creates it there first, and one the
  // account holds is changed or removed in ShipRocket. So the old copy offered
  // an "import" step that is gone, and promised a local save ShipRocket had
  // not accepted.
  "ecommPortal.shipping.pickupsIntro": [
    "Every order is booked under its warehouse nickname, which must match a pickup address on the ShipRocket account exactly. A warehouse you add here is sent to ShipRocket as it saves; one ShipRocket already has can be brought in below.",
  ],
  "ecommPortal.shipping.saveWarehouse": ["Save and send to ShipRocket"],
  "ecommPortal.shipping.warehouseInShiprocket": ["Warehouse saved and added to ShipRocket"],
  "ecommPortal.shipping.deleteWarehouseMessage": [
    "The warehouse is removed here. ShipRocket keeps its own copy of the pickup address.",
  ],
  // The composer also opens from Social Calendar now, which has no Accounts tab.
  "marketing.social.connectFirst": ["Connect an account on the Accounts tab first."],
  // A brand may now ship with the Duncit courier instead of its own ShipRocket
  // account, so "both must connect" stopped being true.
  // Integration moved to the LAST step and stopped gating review: a brand is
  // submitted and approved first, and goes live once it is connected.
  "partners.brandWizard.integration.intro": [
    "Connect the ShipRocket and Razorpay accounts this brand ships and gets paid through. Both must connect before the brand can be submitted.",
    "Choose who ships this brand’s parcels — your own ShipRocket account or the Duncit courier — and connect the Razorpay account it gets paid through.",
    "The last step. Choose who ships this brand’s parcels — your own ShipRocket account or the Duncit courier — and connect the Razorpay account it gets paid through. You can do this while your brand is in review.",
    // The Duncit courier is no longer offered: every brand ships on its own ShipRocket.
    "The last step. Choose who ships this brand’s parcels — your own ShipRocket account or the Duncit courier — and pick the Razorpay account it gets paid through. Both are picked from the accounts you saved under Integrations. You can do this while your brand is in review.",
  ],
  "partners.brandWizard.integration.bothRequired": [
    "Both connections must succeed before the brand can be submitted for review.",
    "Razorpay must connect, and shipping must be settled — the Duncit courier chosen or your ShipRocket connected — before the brand can be submitted for review.",
    "Your brand goes live in the Pod Shop only once Razorpay is connected and shipping is settled — the Duncit courier chosen or your ShipRocket connected.",
  ],
  "partners.brandWizard.review.integrationsOk": ["ShipRocket and Razorpay are connected."],
  "partners.brandWizard.review.integrationsMissing": [
    "Connect both ShipRocket and Razorpay in the Integration step.",
    "Settle shipping and connect Razorpay in the Integration step.",
  ],
  "partners.brandWizard.intro": ["Ten short steps. Save a draft at any point and come back — your progress is kept."],
  "partners.brandWizard.payout.razorpayPending": ["Connect Razorpay in the Integration step to confirm payouts."],
  "partners.brandWizard.integration.disconnectBody": [
    "The saved credential is forgotten and the brand cannot be submitted until it is connected again.",
    "The saved credential is forgotten. A live brand leaves the Pod Shop until it is connected again.",
  ],
  "partners.brandWizard.integration.disconnected": [
    "Credential forgotten. Connect again before submitting.",
    "Credential forgotten. Connect again to keep your brand live.",
  ],
  // Credentials moved to the Partners Integrations page: the wizard now PICKS a
  // saved account for the brand instead of taking keys typed in on it.
  "partners.brandWizard.integration.shippingModeOwnHint": [
    "Parcels are booked and billed on your ShipRocket account. Connect it below.",
  ],
  "partners.brandWizard.integration.disconnect": ["Disconnect"],
  "partners.brandWizard.integration.disconnectTitle": ["Disconnect {provider}?"],
  "partners.brandWizard.integration.statusPending": [
    "Not live yet. Connect the integrations below and your approved brand goes live automatically.",
  ],
  "partners.brandWizard.integration.statusWaived": [
    "Your brand was selling before integrations were required, so it stays live. Connect them below anyway.",
  ],
  "products.brandReview.integrationsIntro": [
    "The brand ships and gets paid through its own accounts. Both must connect before approval.",
  ],
  // Website CMS: fragments are called components everywhere in the Website portal.
  "websiteApp.cms.tabs.fragments": ["Fragments"],
  "websiteApp.cms.revisions.intro": ["Every save of this website’s settings, design system and site code is kept. Restoring one saves it again as a new revision, so a restore can be undone too. Pages and fragments keep their own versions."],
  "websiteApp.cms.site.header": ["Header fragment"],
  "websiteApp.cms.site.footer": ["Footer fragment"],
  "websiteApp.cms.site.deleteText": ["\"{name}\" and its settings will be deleted. A website with pages, fragments or posts cannot be deleted — remove them first."],
  "websiteApp.cms.fragments.new": ["New fragment"],
  "websiteApp.cms.fragments.empty": ["No fragments yet. Headers, footers and reusable sections live here."],
  "websiteApp.cms.fragments.colName": ["Fragment"],
  "websiteApp.cms.fragments.colKind": ["Kind"],
  "websiteApp.cms.fragments.deleteTitle": ["Delete this fragment?"],
  "websiteApp.cms.fragments.deleteText": ["\"{name}\" will be deleted. A fragment in use as a header, footer or on a page cannot be deleted."],
  "websiteApp.cms.fragments.deleteFailed": ["Could not delete the fragment."],
  "websiteApp.cms.fragmentForm.dialogNew": ["New fragment"],
  "websiteApp.cms.fragmentForm.dialogEdit": ["Fragment"],
  "websiteApp.cms.fragmentForm.errName": ["Name the fragment."],
  "websiteApp.cms.fragmentForm.saveFailed": ["Could not save the fragment. Try again."],
  "websiteApp.cms.editor.blocks.fragments": ["Fragments"],
  "websiteApp.cms.editor.live.fragment": ["Fragment: {name}"],
  "websiteApp.cms.editor.live.missingFragment": ["Fragment \"{key}\" is not published yet"],
  // Pod Requests: placeholders were written {{x}}, which the translator never
  // fills (it reads {x}), so screens showed the braces.
  "podRequests.searchingHint": ["Looking within {{km}} km of {{place}}"],
  "podRequests.radiusValue": ["{{km}} km"],
  "podRequests.noHostsFound": ["No hosts found within {{km}} km."],
  "podRequests.noVenuesFound": ["No venues found within {{km}} km."],
  "podRequests.expandSearch": ["Search within {{km}} km"],
  "podRequests.distanceAway": ["{{km}} km away"],
  "podRequests.noteTooLong": ["Keep the note under {{max}} characters."],
  "podRequests.quotaLeft": ["{{remaining}} of {{limit}} requests left this month"],
  "podRequests.quotaReached": ["You have used all {{limit}} Pod Requests for this month."],
  "podRequests.capacity": ["Capacity {{count}}"],
  "podRequests.limitOverridden": ["Set by Duncit: {{limit}} per month."],
  "podRequests.requestedOn": ["Requested on {{date}}"],
  // The monthly Pod Request limit became admin-only (no partner setting to fall
  // back to): an empty admin field now means the default of 10.
  "podRequests.overrideHint": ["Leave empty to use the partner's own setting."],
  // Challenges became Challenge Templates (the universal tool engine), and the
  // create button now reads "New template".
  "challenge.table.empty": ["No challenges yet. Create one with “New challenge”."],
  // Every catalogue tool now runs in the engine, so "on the roadmap" no longer
  // describes any of them.
  // Challenge tools are chosen per sub-category now, with no inheritance.
  "challenge.tools.categoriesHint": ["Categories whose own mapping allows this tool. Newly mapped categories start with challenges off."],
  "challenge.tools.fields.categories": ["Mapped categories"],
  "challenge.tools.colMapped": ["Mapped categories"],
  "challenge.mapping.subtitle": ["Choose which tools each category allows. A subcategory without its own settings inherits from its category, and a category from its super category."],
  "challenge.mapping.configure": ["Configure a category"],
  "challenge.mapping.pickHint": ["Pick a super category, category or subcategory — the deepest level you choose is configured."],
  "challenge.mapping.pickFirst": ["Pick a category to see its challenge settings."],
  "challenge.mapping.empty": ["No category has challenge settings yet."],
  "challenge.mapping.colCategory": ["Category"],
  "challenge.mapping.save": ["Save mapping"],
  "challenge.tools.notReady": ["This tool is on the roadmap. It can be renamed now, and activated once the engine supports it."],
  // Warehouses sync with ShipRocket when the page opens now; there is no button to point at.
  // A brand's phone is held to ShipRocket's ten digits now, and the message says so.
  "partners.brandWizard.validation.phone": ["Enter a valid phone number (digits only)."],
  "partners.warehouses.intro": [
    "The addresses your products ship from. Sync with ShipRocket to check each one is ready for pickups.",
    "The addresses your products ship from. Each one is checked with ShipRocket when this page opens, and an approved warehouse is added there for you.",
  ],
  // "Warehouse" became ShipRocket's own term everywhere: a Pickup Address, with
  // an Address Nickname, one of them the Primary.
  "ecommPortal.products.published": [
    "{changed} of {total} products published. A product still missing a price, photo, category, warehouse or weight is skipped.",
    "{changed} of {total} products published. A product still missing a price, photo, category, pickup address or weight is skipped.",
  ],
  // The MRP is shown as MRP, never as a struck-through "was" price, and a flash
  // sale only shows products whose own sale price is running.
  "ecommPortal.productEditor.pricingHint": [
    "The selling price, the MRP it is struck through from, and how many are on hand.",
  ],
  "ecommPortal.productEditor.mrpHint": ["Leave 0 for no strike-through price"],
  "ecommPortal.homePage.hintFlashSale": [
    "A countdown sale with discount tabs, storewide or for one collection.",
  ],
  "ecommPortal.listing.noWarehouse": [
    "No Duncit warehouse is set for this product, so it ships from the default pickup location.",
  ],
  "ecommPortal.productEditor.warehouse": ["Warehouse"],
  "ecommPortal.productEditor.noWarehouse": ["Choose a warehouse"],
  "ecommPortal.productEditor.warehouseNotReady": [
    "This warehouse is not registered with ShipRocket yet, so parcels cannot be booked from it.",
  ],
  "ecommPortal.shipping.shiprocketSubtitle": [
    "The ShipRocket account behind every parcel: its health, and its pickup addresses against our warehouses.",
  ],
  "ecommPortal.shipping.noWarehouses": ["No warehouses yet."],
  "ecommPortal.shipping.warehouseInUse": ["Products ship from this warehouse — move them first"],
  "ecommPortal.shipping.addWarehouse": ["Add warehouse"],
  "ecommPortal.shipping.editWarehouse": ["Edit warehouse"],
  "ecommPortal.shipping.defaultWarehouse": ["Default warehouse"],
  "ecommPortal.shipping.defaultWarehouseHint": [
    "New products ship from this warehouse unless they choose another.",
  ],
  "ecommPortal.shipping.ndrReturn": ["Return it to the warehouse"],
  "fulfilment.statusRtoDelivered": ["Back at the warehouse"],
  "mweb.studioOptions.brandWarehouses": ["ShipRocket Warehouses"],
  "mweb.brandWarehouses.empty": ["This brand has no warehouses yet."],
  "mweb.brandWarehouses.loadFailed": ["Could not load the warehouses. Try again."],
  "mweb.brandWarehouses.manage": ["Add / edit in Partner app"],
  "mweb.brandWarehouses.manageHint": [
    "Warehouses are added and edited in the Partner app.",
    "Pickup addresses are added and edited in the Partner app.",
  ],
  "mweb.brandWarehouses.noBrands": ["You have no brands yet. Create one in the Partner app."],
  "partners.brandDetails.tabWarehouses": ["Warehouses"],
  "partners.ecommBrandPage.deleteWarehouse": ["Delete warehouse"],
  "partners.ecommBrandPage.useAsTheDefaultWarehouseFor": ["Use as the default warehouse for this brand"],
  "partners.ecommBrandPage.warehouseDeleted": ["Warehouse deleted."],
  "partners.ecommBrandPage.warehouseName": ["Warehouse name"],
  "partners.ecommBrandPage.warehouseSaved": ["Warehouse saved."],
  "partners.ecommBrandPage.warehouses": ["Warehouses"],
  "partners.ecommDashboardPage.totalWarehouses": ["Total Warehouses"],
  "partners.listProductsPage.shipFromWarehouse": ["Ship-from warehouse"],
  "partners.brandWizard.address.intro": [
    "The registered business address. Warehouses are added later under Brand settings.",
  ],
  "partners.brandWizard.integration.shiprocketStep3": [
    "Add your warehouse under Settings → Pickup Addresses and note its nickname.",
  ],
  "partners.brandWizard.danger.deleteBody": [
    "Permanently removes this brand, its warehouses and its review history. An approved brand with products cannot be deleted — deactivate it instead.",
  ],
  "partners.warehouses.title": ["Warehouses"],
  "partners.warehouses.syncing": ["Checking your warehouses with ShipRocket…"],
  "products.pickup.panelTitle": ["Pickup / warehouse locations"],
  "products.pickup.noReadyWarehouses": [
    "No warehouse is on the ShipRocket account yet — add one under Settings › Duncit Warehouse Locations. A product can only ship from an address ShipRocket can collect from.",
  ],
  "products.brandReview.pickupHint": [
    "Registering a location with ShipRocket lets SHIP orders pick up from this brand’s warehouse.",
  ],
  "products.delivery.targetHint": [
    "ShipRocket rates and books the courier live from the warehouse below. Host and Venue delivery are hand-carried and never quoted.",
  ],
  "products.delivery.chargeFallbackHint": [
    "Fallback only — charged when ShipRocket cannot rate the warehouse to the buyer.",
  ],
  "products.media.warehouse": ["Warehouse"],
  "products.settings.duncitWarehouses": ["Duncit warehouses"],
  "products.settings.warehouseRequestsEmpty": ["No warehouse requests."],
  "shell.nav.duncitWarehouseLocations": ["Duncit Warehouse Locations"],
  "shell.nav.warehouseApproval": ["Warehouse Approval"],
  "email.ecommBrandDeleted.body": [
    "The brand below has been removed from Duncit, along with its warehouses. Orders already placed are not affected. You can register a new brand from the Partners console at any time.",
  ],
  // Deletion requests: the running-order line names the buyer and the amount going back,
  // and the cancel option points at the Deletion Refunds page.
  "partners.deletionRequest.orderLine": ["Placed {date} · {units} unit(s) of this item"],
  "partners.deletionRequest.modeCancelBody": [
    "Once the Products team approves, each running order is cancelled and the buyer gets a full refund with an apology. An order that also contains other items keeps running for those items.",
  ],
  // Staging builds have their own channels now, beside the production ones.
  "tech.appBuilds.settingsSubtitle": [
    "Which Slack channels a finished build announces itself in — one for Android, one for iOS. The bot must be a member of each channel.",
  ],
  // The sandbox API user has its own fields now, apart from the production email and password.
  "partners.brandWizard.integration.sandboxHint": [
    "On: orders for brands using this connection are booked on ShipRocket’s sandbox, so no courier collects them and nothing is charged. Enter your sandbox API user (ShipRocket → Settings → Additional Settings → Sandbox) as the email and password above. Off: real shipments.",
  ],  // Completing a pod no longer pays anyone by itself: the payouts wait for
  // Finance to approve the request, so every line that promised an instant
  // wallet credit was reworded.
  "mweb.hostShare.title": ["Your share (credited to your wallet on completion)"],
  "shell.hostShare.title": ["Your share (credited to your wallet on completion)"],
  "mweb.hostPodActions.completeHint": [
    "This pod’s photos and videos are the ones added on the Upload Pod Media page — yours and your guests’. Your payout is credited to your wallet as soon as the pod is completed.",
  ],
  "shell.hostPodActions.completeHint": [
    "This pod’s photos and videos are the ones added on the Upload Pod Media page — yours and your guests’. Your payout is credited to your wallet as soon as the pod is completed.",
  ],
  "admin.completePod.released": ["Pod completed — payouts released"],
  "admin.completePod.payoutNote": [
    "Payouts are credited to the beneficiary wallets when the pod is completed.",
  ],
  "admin.completePod.releasedBody": [
    "Each payout below has been credited to its beneficiary's wallet.",
  ],
  "finance.paymentRelease.venueAmountBookedSlotPrice": ["Venue amount (booked slot price)"],
  "finance.paymentRelease.approveVenueBillingAndHostPayment": [
    "Approve venue billing and host payment release requests.",
  ],
  // Food left Type & Capacity for a section of its own in the venue form.
  "partners.foodOrders.noFood": [
    "This venue does not offer food. Turn food on in its Type & Capacity section to take orders.",
  ],
  // Rental deposits moved to the venue: handed back there, paid to the venue in its payout.
  "finance.rentedItems.depositRefundableHint": [
    "On: the deposit comes back once the item is returned, less any damage claim. Off: the venue keeps it.",
  ],
  // Gig Jobs: the city became a pick from the Location list (with its own area
  // field), and any signed-in member can now view a poster's contact.
  "gigJobs.validation.cityRequired": ["Enter a city"],
  "gigJobs.form.location": ["Venue or area (optional)"],
  "gigJobs.contact.hidden": ["The poster’s contact is shared with you once you show interest."],
  "gigJobs.board.freelancerHint": [
    "Freelancers can show interest in a gig and get the poster’s contact. Join from Earn with Duncit — it takes a minute.",
  ],
  // The profile menu redesign: the coin card speaks of pods in general, and the
  // Studio card hint was tightened.
  "mweb.coin.sidebarCaption": ["Earn {pct}% back when you join a pod"],
  // The website download band: Android is live ("Download for Android"), the
  // iPhone app is still coming, and the band gained a third, web door.
  "website.main.download.googlePlayEyebrow": ["Get it on"],
  "website.main.download.googlePlayName": ["Google Play"],
  "website.main.download.appStoreEyebrow": ["Download on the"],
  "website.ads.download.googlePlayEyebrow": ["Get it on"],
  "website.ads.download.googlePlayName": ["Google Play"],
  "website.ads.download.appStoreEyebrow": ["Download on the"],
  "website.earn.download.googlePlayEyebrow": ["Get it on"],
  "website.earn.download.googlePlayName": ["Google Play"],
  "website.earn.download.appStoreEyebrow": ["Download on the"],
  "website.partners.download.googlePlayEyebrow": ["Get it on"],
  "website.partners.download.googlePlayName": ["Google Play"],
  "website.partners.download.appStoreEyebrow": ["Download on the"],
  // The websites redesign: the ads CTA no longer promises "minutes" (it is a
  // day), and the earn steps now describe what a host actually does in the app.
  "website.ads.cta.text": ["Sign in to the Ads console and go live in minutes."],
  "website.earn.steps.bookingsTitle": ["Receive Bookings"],
  "website.earn.steps.bookingsText": ["Get booking requests from real users."],
  "website.earn.steps.earnTitle": ["Earn"],
  "website.earn.steps.earnText": ["Provide great experiences and earn every month."],
  // Gig Jobs joined the earn paths as the fifth way to earn.
  "website.earn.paths.sectionHeadingLead": ["Four Ways To"],
  // Instant venue booking: there is no venue approval to hold back any more.
  "podForm.whenWhereSection.freePodVenueNote": [
    "This pod is free, so Duncit will not pay the venue for this slot. The host settles the venue’s charges with the venue directly, and the venue is asked not to confirm the slot until the host has spoken to them or transferred the amount.",
  ],
  // "For the slot" is no longer a way to pay a venue (it always priced as a flat price).
  "mweb.createPod.offer.modelHint": ["Per guest, per hour, for the time slot, or one flat price"],
  "podForm.offer.modelHint": ["Per guest, per hour, for the time slot, or one flat price"],
  // Product renamed the Tutorials feature to Learnings (2026-10-30).
  "mweb.meta.tutorials.title": ["Tutorials"],
  "mweb.sidebar.tutorials": ["Tutorials"],
  "mweb.tutorials.title": ["Tutorials"],
  "mweb.tutorials.searchLabel": ["Search tutorials"],
  "mweb.tutorials.searchPlaceholder": ["Search tutorials"],
  "mweb.tutorials.watchedA11y": ["You have watched this tutorial"],
  "mweb.tutorials.shareFailed": ["Couldn't share this tutorial."],
  "mweb.tutorials.videoLabel": ["Tutorial video: {title}"],
  "mweb.tutorials.empty": ["No tutorials here yet"],
  "mweb.tutorials.loadFailed": ["We couldn't load tutorials."],
  "mweb.tutorials.loadingMore": ["Loading more tutorials"],
  "shell.nav.tutorials": ["Tutorials"],
  "support.dashboard.tutorialViews": ["Tutorial views"],
  "support.tutorials.title": ["Tutorials"],
  "support.tutorials.newTutorial": ["New tutorial"],
  "support.tutorials.newTitle": ["New tutorial"],
  "support.tutorials.editTitle": ["Edit tutorial"],
  "support.tutorials.empty": ["No tutorials yet."],
  "support.tutorials.colTitle": ["Tutorial"],
  "support.tutorials.errTitle": ["Give the tutorial a title."],
  "support.tutorials.noTopicsYet": ["Add a topic first under Tutorials → Topics."],
  "support.tutorials.created": ["Tutorial created"],
  "support.tutorials.updated": ["Tutorial updated"],
  "support.tutorials.deleted": ["Tutorial deleted"],
  "support.tutorials.saveFailed": ["Couldn't save the tutorial."],
  "support.tutorials.deleteTitle": ["Delete this tutorial?"],
  "support.tutorials.deleteFailed": ["Couldn't delete the tutorial."],
  "support.tutorials.statsPublished": ["Published tutorials"],
  "support.tutorials.statsLoadFailed": ["Couldn't load tutorial stats."],
  "support.tutorialTopics.title": ["Tutorial topics"],
  "support.tutorialTopics.subtitle": ["The topics members filter tutorials by. A topic with tutorials cannot be deleted."],
  // App Store review (5.1.1): the date of birth became optional at signup and an
  // "I confirm I’m 18 or older" tick replaced it, so no line may still ask for it.
  "mweb.login.googleNotFoundDetail": [
    "We will carry this Google sign-in into the next steps — you only need to add your WhatsApp number and date of birth. Nothing is created until you finish.",
  ],
  "mweb.login.appleNotFoundDetail": [
    "We will carry this Apple sign-in into the next steps — you only need to add your WhatsApp number and date of birth. Nothing is created until you finish.",
  ],
  "mweb.signupSteps.whoSubtitleBirthDate": ["Your name, your date of birth, and a referral code if you have one."],
  "mweb.signupSteps.detailsSubtitle": [
    "Google doesn’t share your WhatsApp number or your date of birth, so tell us here. Your sign-up code goes to that number.",
  ],
  "mweb.signupSteps.appleDetailsSubtitle": [
    "Apple doesn’t share your WhatsApp number or your date of birth, so tell us here. Your sign-up code goes to that number.",
  ],
  // App Store review (1.2): the policy dialog every signup door shows now says
  // Duncit has zero tolerance for objectionable content and abusive users.
  "policyAcceptance.dialogIntro": [
    "These apply to your account from the moment it exists. Read each one and accept it — you can open any of them again later from your profile.",
  ],
  "policyAcceptance.googleIntro": [
    "Google has confirmed who you are, but your account is not created yet. Accept each policy below and we will finish signing you up.",
  ],
  "policyAcceptance.appleIntro": [
    "Apple has confirmed who you are, but your account is not created yet. Accept each policy below and we will finish signing you up.",
  ],
  // The social apps moved out of Tech's Environment Variables into Marketing's
  // own Settings › Integrations page, one entry per network.
  "marketing.social.notSetUp": ["Not set up yet — Tech adds it under Environment Variables › Social apps."],
  // The Agents page shipped its placeholders in double braces, which the
  // translator never fills, so people read "{{hour}}:00".
  "marketing.agents.briefTooLong": ["Keep the brief under {{max}} characters."],
  "marketing.agents.enabledLabel": ["Switch {{name}} on or off"],
  "marketing.agents.hourOption": ["{{hour}}:00"],
  "marketing.agents.postsPerWeekHint": [
    "How many posts the planner creates each run, spread across the week ({{max}} at most).",
  ],
  "marketing.agents.postsTooMany": ["At most {{max}} posts a week."],
  // CRM WhatsApp Lead Generator: the API key is generated server-side now, so
  // the help panel explains the automatic flow instead of fetching a key.
  "crm.tools.howDoIGetTheApi": ["How do I get the API key?"],
  // The connect card no longer has a Generate API key button, and a failed start
  // now retries by itself, so the help steps stop pointing at either.
  "crm.tools.helpStepAutoKey": [
    "Opening this page starts WhatsApp and creates the gateway API key automatically. Use Generate API key to replace it at any time.",
  ],
  "crm.tools.helpStepStuck": [
    "No QR after a minute? The session restarts once by itself; you can also press Restart connection.",
  ],
  // Payment and refund tables now also search the Razorpay payment, order and
  // refund ids (and Duncit's own reference), so the placeholders say so.
  "finance.payment.logsSearch": ["Search txn id, invoice, name or email"],
  "finance.refundLogs.search": ["Search txn id, invoice, name or email"],
  "finance.orderRefunds.search": ["Search order no, return no, name or email"],
  "admin.userFinance.search": ["Search by payment ID or invoice"],
  // Rented-item deposits are refunded by Duncit through Razorpay (2026-11-22),
  // no longer handed back in cash at the venue.
  "venueRentals.desk.depositNotice": [
    "Hand each guest’s refundable deposit back at the venue once you have checked the returned item. Duncit does not refund deposits online: it pays every deposit to you in your rental payout.",
  ],
  "venueRentals.finance.depositNote": [
    "Deposits are handed back by the venue when the item is returned, not refunded through the gateway. Duncit pays them to the venue in its rental payout.",
  ],
  "venueRentals.mark.handBack": [
    "Hand {amount} back to the guest now. Duncit adds the full deposit to your next rental payout.",
  ],
  "venueRentals.mark.handBackNone": ["Nothing to hand back. Duncit adds the full deposit to your next rental payout."],
  "venueRentals.guest.depositAtVenue": ["Deposit {amount}, refundable at the venue"],
  "venueRentals.guest.collectNote": [
    "You receive rented items at the venue. Your refundable deposit is returned by the venue when you bring the item back; Duncit does not refund deposits online.",
  ],
  "venueRentals.guest.depositBack": ["Deposit back at the venue {amount}"],
  // A running pod can be joined now (until its end time).
  "mweb.home.ongoingPodsSubtitle": ["Happening right now — joining is closed"],
  // Pet store Payment logs now show and search Razorpay's own ids beside the
  // Duncit ref, so the placeholder and the IDs column header say so.
  "ecommPortal.paymentLogs.search": ["Search payment ID, invoice, buyer or email"],
  "ecommPortal.paymentLogs.ids": ["Payment / invoice"],
  // Send Money can pay a bank account or UPI ID typed in, not only a verified one.
  "finance.payouts.sendMoneySubtitle": [
    "Pay a person by hand — salary, a manual refund, a reimbursement or an adjustment — to one of their verified bank accounts.",
  ],
  "finance.payouts.noVerifiedAccount": [
    "This person has no verified bank account, so money cannot be sent to them from here.",
  ],
  // The Duncit CRM app is built for iPhone too, and its Android build ships an AAB beside the APK.
  "crm.downloadApp.intro": [
    "The Duncit CRM app for Android: leads, reminders, a dialer that logs every call, and caller ID that shows who is calling from the CRM.",
  ],
  "crm.downloadApp.androidOnly": [
    "Android only: caller ID and call logging read the phone’s call log, which iPhones do not allow apps to do.",
  ],
  "crm.downloadApp.settings.productionHint": ["Leave empty to publish in the Android builds channel."],
  "email.storeRelease.help": ["Notices go to the addresses and the Slack channel set on Tech > App Builds > Settings > Release notices."],
  "shell.nav.crmAppBuilds": ["Duncit CRM"],
  "tech.appBuilds.crmTitle": ["Duncit CRM Builds"],
  "tech.appBuilds.crmSubtitle": [
    "Every APK of the internal Duncit CRM Android app (crm-android-build workflow), staging and production. CRM staff download the newest one from the CRM portal.",
  ],
  "tech.appBuilds.crmChannelHint": [
    "Pick a channel or paste its ID (e.g. C0123ABCD). Leave empty to announce them in the Android builds channel.",
  ],
  // A social network can now have several apps, so "one app per network" is no longer true.
  "marketing.integrations.subtitle": [
    "One app per network. Add each app’s ID and secret here, test the connection, then connect accounts under Social media › Accounts.",
    "Add each network’s app ID and secret here, test the connection, then connect accounts under Social media › Accounts.",
  ],
  // Employees can now ask for a salary-account change themselves (Employee › Bank account).
  "hrEmployee.self.bankHint": ["To change your bank details, contact HR."],
  // A venue's GST can sit inside the offered price now (venue-offer pricing switches), not always on top.
  "availability.hostTerms.gst": ["GST is added to the venue’s price"],
  // The Admin/Partners pod form's offer amount: GST and Duncit's fee may be inside it now.
  "podForm.offer.rateHint": ["The venue's price rules, fees and GST are added on top, with Duncit's fee."],
  // A venue bill's extra charges carry Duncit's fee inside or on top, as the booking was priced.
  "shell.venueBill.extraHint": [
    "Anything the venue charged beyond the agreed amount. Paid on top, with Duncit's fee, once Finance approves it against the bill.",
  ],
  "mweb.venueBill.extraHint": [
    "Anything the venue charged beyond the agreed amount. Paid on top, with Duncit's fee, once Finance approves it against the bill.",
  ],
  // Create Pod (mWeb + native) says the same as the pod form now.
  "mweb.createPod.offer.rateHint": ["The venue's price rules, fees and GST are added on top, with Duncit's fee."],
  // Intel connects production, staging and Duncit MCP by itself; databases are no longer typed in.
  "intel.settings.connectors.connectionHint.MONGODB": [
    "This server’s own database is picked for you. Add MongoDB Atlas or a self-deployed database for anything else.",
  ],
  "intel.settings.connectors.connectionHint.MCP": [
    "Duncit MCP is this server’s own: no token, and tools run as each person with their own permissions.",
  ],
  // Uploads: the store became a choice, and the kinds a file may be are named.
  "uploads.upload.folderHint": [
    "Where the file is filed, for example marketing/banners. Files over 20 MB go to the VPS store.",
  ],
  "uploads.upload.deviceHint": ["Images, videos, audio, documents and archives, within the Portals upload limits."],
  // OpenAI models are switched on in the Tech portal; every picker lists those and starts on its default.
  "intel.settings.models.modelsFailed": ["Models could not be loaded from OpenAI — type a model id. {reason}"],
  "intel.settings.models.atLeastOne": ["Keep at least one model."],
  "intel.settings.models.oneDefault": ["Exactly one enabled model must be the default."],
  "ai.library.hints.model": ["Optional. Empty uses the configured default model."],
  "ai.askDuncit.models.defaultModelHint": ["OpenAI (gpt-…) or Gemini (gemini-…) — it must stream and call tools."],
  // Marketing's Leads pages were removed; leads are worked in the CRM.
  "marketing.socialSettings.sectionAiBody": ["What the AI reads, and how its drafts should sound. Drafts are never sent without a person."],
  "marketing.socialSettings.sectionLeadsBody": [
    "Closing the loop with Instagram Leads and Sequences, and who picks up new conversations.",
  ],
  "marketing.socialSettings.linkDmsToLeadsHint": [
    "When someone in Instagram Leads or a Sequence writes in, the lead is marked Replied and its sequence stops.",
  ],
  // A CRM audience can hold WhatsApp leads too.
  "marketing.audiences.crmText": ["Venue, host, creator, community and ecomm leads from the CRM. Use it for emails and WhatsApp."],
  // Campaigns read a channel's figures from the YouTube Analytics API.
  "marketing.socialGuide.prompt.youtubeApi": ["In APIs & Services › Library enable YouTube Data API v3."],
  "marketing.integrations.hintYoutube": [
    "A Google OAuth client (Web) on a project with the YouTube Data API v3 enabled. Uploads need the youtube.upload scope on the consent screen.",
  ],
  // A value of a WhatsApp campaign can be mapped to a field, with a fallback.
  "marketing.campaigns.whatsapp.valuesHint": [
    "Type what everybody reads, or add something about each person with the button at the end of the box. Anybody with nothing to put there is left out, and you see how many first. A link typed here becomes each person’s own.",
  ],
  // The connected accounts moved from Social media to Settings.
  "marketing.integrations.multipleApps": [
    "Need accounts from another business or brand? Add another entry here with that app’s keys and test it. Social media › Accounts then asks which app to connect through, and those accounts post and message through that app.",
  ],
  "marketing.inbox.newMessageNoAccounts": [
    "No connected Instagram or Facebook account can send messages yet. Connect one, or reconnect it to grant messaging, under Social media › Accounts.",
  ],
  // Ask Duncit: the box keeps its hint on one line, and the logs page became Ask Duncit Logs.
  "askDuncit.composer.placeholder": ["Ask anything about Duncit…"],
  "ai.askDuncit.logs.title": ["Chat history & logs"],
  "ai.askDuncit.logs.subtitle": ["Every conversation and the immutable trail of what happened in it."],
  // Only Duncit staff set venue-offer pricing, in the Venues and Hosts consoles.
  "availability.pricingInclusion.introHost": [
    "Whether the prices you offer venues already include the venue’s GST and Duncit’s commission. Your setting wins over the venue’s.",
  ],
  "venuePricing.preview.feeNoteIncluded": [
    "The host pays the price shown. What is listed under “Already in the total” comes out of it, and you receive the rest. Change this under Venue offer pricing on Fees & Minimum Spend.",
  ],
  // WhatsApp's quality and messaging limit read as Meta means them.
  "marketing.campaigns.whatsapp.quality.green": ["Good"],
  "marketing.campaigns.whatsapp.cost.overLimit": [
    "This number may write to {limit} people a day, and this is {n}. WhatsApp refuses the rest.",
  ],
  "marketing.campaigns.whatsapp.overview.perDayHint": ["Limit of the number ({tier})"],
  // Analytics reads what each feature records today, and App Insights' words lost their broken characters.
  "analytics.appInsights.daily.loading": ["Loadingâ€¦"],
  "analytics.page.appInsights.note": [
    "Numbers come from each storeâ€™s own reports, synced into Duncit daily: Google Play Consoleâ€™s bulk reports and App Store Connectâ€™s Analytics Reports. Stores publish a day or two late and count by their own calendar day. Only measures that mean the same thing are added together; active devices and lifetime ratings stay on each storeâ€™s tab. Store revenue is not synced.",
  ],
  "analytics.page.appInsightsAndroid.note": [
    "From Google Play Consoleâ€™s statistics reports. Crashes and ANRs count only users who share diagnostics. Active devices are devices online in the last 30 days, read on the last day of the period.",
  ],
  "analytics.page.appInsightsIos.note": [
    "From App Store Connectâ€™s Analytics Reports. Apple holds back small numbers for privacy and counts crashes only from users who share analytics. Active devices add up Appleâ€™s per-slice unique devices, so they can slightly overcount. The first reports appear one to two days after the key is connected.",
  ],
  "analytics.page.appReleases.subtitle": [
    "How the native app is built and shipped: builds per platform and how they ended, what reached Google Play, and which app versions are writing errors.",
  ],
  "analytics.kpi.aiNewInstallsHint": [
    "Google Play new users plus App Store first-time downloads: each storeâ€™s count of someone getting the app for the first time.",
  ],
  "analytics.kpi.aiAndroidShareHint": ["The share of this periodâ€™s new installs that came from Google Play."],
  "analytics.kpi.aiPlayRatingHint": ["Googleâ€™s lifetime average rating, on the last day of the period."],
  "analytics.kpi.aiPlayDailyRatingHint": ["The mean of Googleâ€™s daily average rating across the period."],
  "analytics.kpi.aiIosActiveDevicesHint": [
    "The average number of devices that opened the app each day. Approximate: Appleâ€™s per-slice unique devices added up.",
  ],
  "analytics.kpi.backoutRateHint": ["Backouts out of the bookings made in this period."],
  "analytics.kpi.finDuncitRevenue": ["Duncit revenue"],
  "analytics.kpi.finDuncitRevenueHint": [
    "Duncit's share of the pods whose payouts Finance approved in this period: the platform fee, the commissions and any pool left unallocated.",
  ],
  "analytics.kpi.finGstHint": ["GST on payments made in this period, including payments refunded since."],
  "analytics.kpi.finPayoutsReleasedHint": [
    "Host, venue, club admin and brand payouts Finance approved in this period.",
  ],
  "analytics.kpi.rewGiftCardsSoldHint": ["Gift cards bought in this period."],
  "analytics.kpi.rewGiftCardValueSoldHint": ["The face value of the gift cards bought in this period."],
  "analytics.kpi.rewGiftCardRedeemedHint": ["Gift card value turned into Duncit Coins in this period."],
  "analytics.kpi.rewGiftCardOutstandingHint": [
    "The value of gift cards not yet redeemed and not yet expired, right now.",
  ],
  "analytics.kpi.venApprovalRateHint": ["Share of the venue answers given in the period that approved the request."],
  "analytics.kpi.venRequestsExpiredHint": [
    "Slot requests declined in the period because the slot started before the venue answered.",
  ],
  "analytics.kpi.venDecisionTimeHint": [
    "Average time from a request to the venue's answer, for answers given in the period. A request starts when its pod was created or last resubmitted.",
  ],
  "analytics.kpi.comCrmOutreachHint": ["Emails and calls to leads made from the CRM in the period."],
  "analytics.kpi.oaiCostUnpricedHint": [
    "Answered requests on a model with no rate on the OpenAI dashboard, counted at zero — the spend above is short by these.",
  ],
  "analytics.kpi.appProductionReleases": ["Production releases"],
  "analytics.kpi.appLatestVersionReleased": ["Latest version on Google Play"],
  "analytics.kpi.appLatestVersionReleasedHint": [
    "Builds of the latest version released to Google Play. Zero means the store does not have it yet.",
  ],
  "analytics.trend.aiPlayDailyRatingHint": ["Googleâ€™s daily average rating, averaged over each step."],
  "analytics.trend.finPayoutsHint": [
    "Duncit revenue and partner payouts approved in each step, and the withdrawals transferred to partners in it.",
  ],
  "analytics.trend.rewGiftCardsHint": ["Gift card value sold and redeemed in each step."],
  "analytics.trend.venRequestsHint": ["Slot requests made, and the venue answers given, in each interval."],
  "analytics.trend.legAcceptancesHint": [
    "Policy acceptances recorded in each step, given while signing up or later from the account.",
  ],
  "analytics.breakdown.venRequestOutcomes": ["Venue answers"],
  "analytics.breakdown.appReleasesByTrack": ["Releases by Google Play track"],
  "analytics.slice.orderRto": ["Returned to us"],
  "analytics.slice.finProduct": ["Shop orders"],
  "analytics.slice.finDuncit": ["Duncit"],
  "analytics.slice.rewAdminGrant": ["Added by Finance"],
  "analytics.slice.rewAdminDeduct": ["Deducted by Finance"],
  "analytics.slice.shopRto": ["Returned to sender"],
  "analytics.slice.appTrackInternal": ["Internal testing"],
  "analytics.slice.appTrackProduction": ["Production"],
  // Studio: "serves food" and ordering moved from the Food Menu to Food Settings.
  "mweb.studioOptions.foodMenuHint": ["The dishes guests can order and how ordering works"],
  "mweb.studioOptions.foodSettingsHint": ["Licences, online ordering, GST number and tables"],
  "analytics.leaderboard.aiPlayVersionsHint": [
    "Each version codeâ€™s active devices on the last day, with its installs, crashes and ANRs in this period.",
  ],
  "analytics.leaderboard.aiIosVersionsHint": [
    "Each app versionâ€™s sessions, installations and crashes in this period.",
  ],
  "analytics.leaderboard.mostActiveMembersHint": [
    "The ten members the app saw on the most days in this period, and how long ago each was last seen.",
  ],
  "analytics.leaderboard.appVersionReleased": ["Released to Google Play"],
  // A campaign goal's error says what to add and where.
  "marketing.websiteCampaigns.goal.needsButton": ["The goal is a press on a button, and nothing in this campaign has one."],
  "marketing.websiteCampaigns.goal.needsForm": ["The goal is a lead, and nothing in this campaign has a form."],
  // The Atlas fallback secret was deleted (cluster frozen since the Sept 2026 move to self-hosted Mongo).
  "tech.dbInfo.changeStep2": [
    "Edit {secret} (this environment’s connection string) and paste the new one. To go back to Atlas, copy the value of ATLAS_MONGO_URI into it.",
  ],
  // The Media Library holds videos and sound files in folders, from ImageKit, the VPS and Google Drive.
  "marketing.mediaLibrary.subtitle": ["The logos, backgrounds, photos and stickers your banners are made from."],
  "marketing.mediaLibrary.introSummary": [
    "Keep the images banners use in one place: brand and partner logos, backgrounds, photos and stickers, each filed by what it is for.",
  ],
  "marketing.mediaLibrary.introStep1": ["Press Add image: upload from your device, pick from Pexels, or paste a public image link."],
  "marketing.mediaLibrary.empty": ["No images here yet. Press Add image to add one."],
  "marketing.mediaLibrary.addTitle": ["Add an image"],
  "marketing.mediaLibrary.editTitle": ["Change the image"],
  "marketing.mediaLibrary.imageRequired": ["Upload an image or paste a link to one."],
  // Every paid venue-offer pod now has a minimum paid guests (the venue's own when the host names none).
  "availability.agreement.minPaidGuestsInfo": [
    "If fewer guests have paid by the booking cutoff, the pod is cancelled, every guest gets a full refund and the venue’s time is freed. Leave it empty to run the pod with any number of guests.",
  ],
  // Venue Studio by Duncit became the third mobile application.
  "techMobile.subtitle": [
    "Two independent applications. Each has its own builds, credentials, testing, releases and distribution.",
    // Venue Studio joined as the third; Host, Club Admin, Brand Studio and Gig Jobs followed.
    "Three independent applications. Each has its own builds, credentials, testing, releases and distribution.",
  ],
  // The payout reads as two cards, Sure payout and Max payout (the new Create Pod design).
  "availability.agreement.payoutMin": ["Least"],
  "availability.agreement.payoutMax": ["Most"],
  // An empty commission follows the default; 0 is now a real 0%.
  "onboarding.clubAdmins.payCommissionHint": [
    "The cut this Club Admin is paid on every pod. Defaults to the {pct}% set in Finance → Default Deductions; change it here to override it for this Club Admin only.",
  ],
  "onboarding.ecommBrands.productSalesCommissionHint": [
    "Duncit's commission on this brand's product sales. Defaults to the {pct}% set in Finance → Default Deductions; change it here to override it for this brand only.",
  ],
  "onboarding.venues.venueDeductionsHint": [
    "The commission Duncit takes from the venue payout (after GST). Defaults to the {pct}% set in Finance → Default Deductions; change it here to override it for this venue only, or set 0 to always follow the default.",
  ],
  "directory.venueEditor.commissionPctHint": [
    "Duncit's commission, added on top of every host offer this venue accepts — the venue is paid the agreed amount in full. 0 uses the Finance default.",
  ],
  "directory.hostEditor.commissionHint": [
    "What Duncit takes from this host's payout. 0 uses the platform default.",
  ],
  "directory.clubAdminEditor.commissionHint": [
    "What Duncit takes from this admin's payout. 0 uses the platform default.",
  ],
  // Venue Smart's Reports page opens on sales; a table's card also says for how long.
  "venueSmartWebFloor.nav.insightsHint": [
    "Visitors by hour and how your tables were used, over the period you pick",
  ],
  "venueSmartFloor.tables.open": ["{name}, {status}"],
  // /solutions became one short page, with no audiences to jump to.
  "website.main.solutions.intro": [
    "Pick who you are to see what Duncit offers you. New solutions are added here as they launch.",
  ],
  // Venue Smart cameras got a live view, a QR to pair by, and start by themselves.
  "venueSmartCameras.cameras.add.thisPhoneHowTo": ["To film with this phone, open Venue Studio on it, choose Use as a venue device and pick Camera. It then shows up as Another phone."],
  "venueSmartCameras.cameras.settings.hint": ["The AI runs on the phone. Only counts reach Duncit."],
  "venueSmartCameras.cameras.settings.countsOnlyHint": ["No pictures or video leave the phone"],
  "venueSmartCameras.runtime.notPaired.hint": ["In Devices, add a camera device. Then, on this phone, choose Use as a venue device on the sign-in screen and enter its code."],
  "venueSmartCameras.runtime.pick.emptyHint": ["Add a phone camera in Cameras and choose this phone for it."],
  "venueSmartCameras.runtime.notReady.hint": ["Draw its door line or its table boxes in Cameras, then come back."],
  "venueSmartCameras.runtime.permission.hint": ["The camera only counts people. No video or photo is saved or sent."],
  "venueSmartCameras.runtime.status.modelFailed": ["The counting model did not load"],
  "venueSmartCameras.runtime.preview": ["Live camera view. Only counts leave this phone."],
  "venueSmartCameras.processor.privacy": ["This phone counts people on the venue’s own cameras. No video or picture is saved or sent, and camera passwords stay on this phone."],
  "venueSmart.device.pair.lead": ["Type the 6-digit code shown on the owner’s phone, in More › Phones and tablets."],
  "studioMenu.info.smartCameras": ["Add phone cameras or your CCTV. The AI runs on the phone itself to count guests and spot busy tables; no video leaves the venue."],
  // Venue Studio's activity chart counts only events really completed.
  "studioApp.dashboard.activity.titleVenue": ["Pods held"],
  "studioApp.dashboard.activity.captionVenue": ["Pods at this venue in each week or month of these dates."],
  "studioApp.dashboard.activity.infoVenue": [
    "Each bar counts the pods at this venue dated in that week or month, paid out or not. Use it to spot your busy and quiet weeks.",
  ],
  // The Support Dashboard became the live queues plus the desk's charts for a period.
  "support.dashboard.subtitle": ["Live overview of safety alerts, callbacks, tickets and chats awaiting your team."],
  // The note taker signs in as its Google account, and keeps the audio to be played.
  "notetaker.language.auto": ["Detect automatically"],
  "notetaker.language.mixed": ["Hindi + English"],
  "notetaker.tech.settings.botNameHint": ["The name the bot joins the Google Meet under."],
  "notetaker.tech.settings.defaultLanguageHint": ["Used by a console that has no language of its own. “Hindi + English” suits most Indian meetings."],
  "notetaker.tech.settings.alone_minutes": ["Leave when alone for (minutes)"],
  "notetaker.tech.settings.audio_retention_hours": ["Keep audio after transcribing (hours, 0 = delete at once)"],
  // The carrier bridge rings the agent first, then the contact.
  "crm.call.introCarrier": [
    "Duncit calls this contact from the carrier’s number below, then rings your phone and joins you in.",
  ],
  // A grievance's acknowledgement states the time limit and where else to go.
  "email.grievance.intro": ["Thanks for writing in. Your grievance has been recorded and our Grievance Officer will look into it."],
  "email.grievance.footer": ["Reply to this email if you have anything to add."],
  // The Legal portal's answer is emailed, and a grievance needs no support ticket.
  "legal.grievance.infoTitle": ["Grievance Info"],
  "legal.grievance.infoSubtitle": [
    "The Grievance Officer we publish. These details appear in the app, on the website and in every grievance acknowledgement.",
  ],
  "legal.grievance.noSupportTicket": ["None — support was never contacted"],
  "legal.grievance.resolutionNote": ["Resolution note"],
  "legal.grievance.resolutionHint": ["Internal — what was done about this grievance."],
  "shell.nav.grievanceInfo": ["Grievance Info"],
  // Raising a grievance needs no support ticket: the rules give everyone the right to it.
  "grievance.escalationTitle": [
    "Support first, grievance after",
  ],
  "grievance.escalationWarning": [
    "A grievance raised without a support ticket behind it will be rejected. Please raise a support ticket first and give our team a chance to resolve it.",
  ],
  "grievance.step.raise.title": [
    "Raise a support ticket",
  ],
  "grievance.step.raise.body": [
    "Start with our support team. Almost every issue — refunds, pods, payouts, accounts — is settled there, and usually far faster.",
  ],
  "grievance.step.wait.title": [
    "Let support try to resolve it",
  ],
  "grievance.step.wait.body": [
    "Reply on the ticket and give the team a chance to close it. A grievance filed while support is still working on it is sent back.",
  ],
  "grievance.step.escalate.title": [
    "Only then, raise a grievance",
  ],
  "grievance.step.escalate.body": [
    "If your support ticket could not be resolved, pick it below and our Grievance Officer takes it from there.",
  ],
  "grievance.ticketSelectHint": [
    "Pick the support ticket this grievance is about.",
  ],
  "grievance.ticketRefHint": [
    "Your support ticket number, e.g. ST-A1B2C3. You will find it on the ticket in the app, or in the email we sent when you raised it.",
  ],
  "grievance.ticketNonePlaceholder": [
    "Select a support ticket",
  ],
  // A held cancellation refund is now also paid at the end of the refund window.
  "admin.podSettings.refundHoldTitle": ["Hold cancellation refunds until the pod starts"],
  "admin.podSettings.refundHoldDesc": [
    "A cancellation can be revoked right up to the pod's date and time, and no further. Holding the refunds until that same moment means a cancellation undone in time costs nothing — and one that stands pays out the instant it becomes final.",
  ],
  "admin.podSettings.refundHoldOn": [
    "On — a cancellation schedules its refunds for the pod's start. Revoking before then cancels them; attendees wait until then for their money.",
  ],
  "finance.payment.refundArea.statusHeld": ["Held until the pod starts"],
  // The pet store states its stock plainly, without pushing the shopper.
  "ecommStore.product.lowStock": ["Hurry — only {count} left."],
  // Removing a policy archives it: the wording people accepted is kept.
  "legal.policies.deleteTitle": ["Delete policy?"],
  "legal.policies.deleted": ["Policy deleted"],
  "legal.policies.deleteMessage": [
    "This permanently deletes “{title}”, its wording history and nothing else. The acceptance records stay.",
  ],
  // A host now says who pays each venue charge, so they are no longer all "optional".
  "mweb.createPod.placeChargesHint": [
    "Optional venue-side charges (entry, table, etc.) shown separately to users.",
  ],
  "podForm.paymentSection.optionalVenueSideChargesEntryTable": [
    "Optional venue-side charges (entry, table, etc.) shown separately to users.",
  ],
  "mweb.checkout.venueChargesIntro": ["Optional venue-side charges to be paid to the Venue."],
  "mweb.podDetails.placeChargesConfirmIntro": ["You pay these charges directly to the venue, at the venue."],
  // Agreeing to emails no longer means accepting the privacy policy as well.
  "website.ads.newsletter.consent": ["I agree to receive emails from Duncit and accept the"],
  "website.earn.newsletter.consent": ["I agree to receive emails from Duncit and accept the"],
  // Refund time comes from the Finance setting, never from the sentence.
  "mweb.payment.moneySafe": ["Your money is safe. If it was deducted it will be refunded within 7–10 business days."],
  "mweb.payment.deductedNotice": [
    "If your payment has been deducted, the amount will be refunded within 5–10 business days. You can retry the payment or explore the support option below.",
  ],
  // An invoice is a tax invoice only while Duncit is GST-registered; the PDF says which.
  "mweb.checkout.successSubtitle": ["Your slot is booked. A receipt with the tax invoice has been emailed to you."],
  "email.paymentReceipt.body": ["Thanks for your booking. Your slot is confirmed and a tax invoice is attached to this email."],
  "email.help.invoiceAttached": [
    "Your tax invoice is attached to this email as a PDF. Keep it — it is the document you claim against, and we cannot re-issue it with different details later.",
  ],
  "mweb.autoPods.projectionFees": ["Duncit fee and GST: {amount}"],
  "shell.autoPods.projectionFees": ["Duncit fee and GST: {amount}"],
  "earnRoles.roles.host.earningsText": [
    "You set the ticket price. Each ticket is split between you, the venue, the club if your pod runs under one, Duncit’s fee and government tax (GST).",
  ],
  "podForm.autoPod.priceHint": ["GROSS price per person (incl. fee + GST). 1 – 1999 — an Auto Pod is never free."],
  "mweb.createPod.viability.noEarnings": [
    "After GST, fees, the venue and commissions you would earn nothing at this ticket price. Set it to at least {price} to earn from this pod.",
  ],
  "podForm.priceBreakdown.viability.noEarnings": [
    "After GST, fees, the venue and commissions the host earns nothing at this ticket price. The lowest ticket price that works is {price}.",
  ],
  // The pet store's reviews wait for its team, and its past pet pods show while none is coming up.
  "ecommStore.reviews.thanks": ["Thank you — your review is in."],
  "ecommPortal.homePage.hintPetPods": ["The next three pet pods, each with a Book button. Hidden while none is coming up."],
  "ecommPortal.reviews.subtitle": ["Every review on a listed product. Reply in the store’s name, or remove one."],
  "ecommPortal.reviews.search": ["Search comment or reviewer"],
  // Opening hours became a page of its own; Type & Capacity kept the type and the spaces.
  "mweb.studioOptions.typeCapacity": ["Type, Capacity & Hours"],
  "mweb.studioOptions.typeCapacityHint": ["Your venue type, its spaces and when it opens and closes"],
  "studioMenu.info.typeCapacity": [
    "What kind of place your venue is, how many people each space holds, and your opening hours.",
  ],
  "studioMenu.terms.typeCapacity": ["type, capacity, hours, timing, open, close, spaces, rooms"],
  "partners.venueSetup.weeklyOff": ["Weekly off days"],
  // Their document name was printed inside braces.
  "partners.registerVenuePage.duplicateDocumentError": [
    "This file is already uploaded as \"{{type}}\". The same document cannot be used more than once.",
  ],
  "partners.registerVenuePage.taxDocumentRequired": ["Upload the {{type}} — it is required while this switch is on."],
  // The Razorpay account is picked inside every app now, not only on the Partner console.
  "venueFoodOwner.menu.accountMissing": [
    "No Razorpay account is linked yet — the owner connects one from the Partner console before ordering can be switched on.",
  ],
  "partners.venueSetup.weeklyOffHint": ["Days your venue is closed every week."],
  // Every app's login page has the same two parts: a background and the Getting started pictures.
  "admin.loginPages.intro": ["What each app shows across the top of its sign-in screen."],
  "admin.loginPages.studioTitle": ["Login slider"],
  "admin.loginPages.studioIntro": [
    "Pictures that slide across the top of the {app} sign-in screen, in this order. With none, the app shows the pictures it ships with.",
  ],
  "admin.loginPages.backgroundHint": [
    "The image or video behind the {app} sign-in and sign-up screens. A video plays muted and looping, and wins if both are on. With both off, the app shows its first Getting started picture.",
  ],
  "admin.loginPages.introSlidesTitle": ["First-visit intro slides"],
  "admin.loginPages.introSlidesHint": [
    "Up to 3 pictures behind the three intro slides someone sees the first time they open the member app (mWeb and app), in this order.",
  ],
  "admin.loginPages.introSlidesEmpty": ["No pictures set: the intro shows its own artwork on a plain background."],
  // The studio apps' page without access became that studio's own application.
  "studioApp.apps.venue.noAccessTitle": ["No venue on this account"],
  "studioApp.apps.venue.noAccessBody": [
    "Venue Studio is for venue owners. Register your venue and, once it is approved, manage it here.",
  ],
  "studioApp.apps.host.noAccessTitle": ["You’re not a host yet"],
  "studioApp.apps.host.noAccessBody": [
    "Host Studio is for Duncit hosts. Apply to host and, once you are approved, run your pods here.",
  ],
  "studioApp.apps.club.noAccessTitle": ["You don’t run a club yet"],
  "studioApp.apps.club.noAccessBody": [
    "Club Admin Studio is for club admins. Apply to run a club and, once you are approved, manage it here.",
  ],
  "studioApp.apps.brand.noAccessTitle": ["No brand on this account"],
  "studioApp.apps.brand.noAccessBody": [
    "Brand Studio is for Duncit brand partners. See how to partner with Duncit and, once you are approved, manage your brand here.",
  ],
  "studioApp.apps.venue.cta": ["Register your venue"],
  // The ordering page is now "What you see first", a list that opens one answer at a time.
  "mweb.podOrdering.title": ["How pods are ordered"],
  "mweb.meta.podOrdering.title": ["How pods are ordered"],
  "mweb.podOrdering.intro": ["This is what decides what you see first. In each list, the main reason comes first."],
  "mweb.podOrdering.ads": ["Ads"],
  // The header search is a slim pill, so its hint is short.
  "ecommStore.search.placeholder": ["Search food, toys, brands…"],
  // The offer emails now say what happens to an unanswered request.
  "email.venueOffer.help": [
    "Unanswered offers expire at the time above. Per-guest money is settled on the people who come, never fewer than the minimum.",
  ],
  // A returns rule set for the whole brand now replaces a product's own window.
  "partners.productSettings.returnWindowHint": [
    "Buyers can ask to return this product within this many days of delivery, and the return pickup is booked through ShipRocket. 0 means the product cannot be returned.",
  ],
  // The commission rate is now stated on commission invoices to sellers.
  "finance.gstSetup.types.PLATFORM_COMMISSION.hint": [
    "Your CA should decide how commission GST is billed before it is applied.",
    "Stated on commission invoices to sellers, as GST inside the commission taken. Have your CA confirm it.",
  ],
  "finance.gstSetup.types.PLATFORM_COMMISSION.info": [
    "Platform and intermediary services are generally 18% (Notification 11/2017-Central Tax (Rate)). Ticket GST is already taken on the full price, so adding it again could tax the same money twice.",
    "Platform and intermediary services are generally 18% (Notification 11/2017-Central Tax (Rate)). With this on and a SAC entered, each approved seller payout gets a tax invoice for the commission. No payout changes.",
  ],
};
