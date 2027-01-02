import { defineDemo, defineDemos } from '../types';

interface BrandMock {
  /** The Astro components this package publishes, and where each is used. */
  components: { name: string; renders: string }[];
}

export default defineDemos('brand', [
  defineDemo<BrandMock>({
    id: 'surface',
    title: 'The marketing chrome every Astro site shares',
    note:
      'The only package here with no live view, and honestly so: these are .astro components with an `astro` peer dependency, so they cannot be mounted in a React portal. Open one of the websites to see them running.',
    mock: {
      components: [
        { name: 'BrandLogo.astro', renders: 'The header mark, linked home.' },
        { name: 'FooterLogo.astro', renders: 'The footer mark, with the wordmark beside it.' },
        { name: 'SiteMenu.astro', renders: 'The top navigation, identical across every site.' },
        {
          name: 'NewsletterSignup.astro',
          renders: 'The email capture block — captcha-gated, because it is a public mutation.',
        },
        { name: 'PolicyStrip.astro', renders: 'The legal links row above the copyright line.' },
        {
          name: 'SocialLinks.astro + brand-social-build',
          renders:
            'The "Follow Duncit" row and the Organization sameAs: Marketing → Social Accounts → Profile Links, baked in at build (brandSocialLinksPlugin), refreshed in the browser, hidden when none are switched on; offline builds use the one documented fallback.',
        },
        {
          name: 'AppDownload.astro',
          renders:
            'The store badges, pointed at the live listings (blank = "Coming soon") or, given mainSiteUrl, at its /android and /ios short links (appStoreHref in app-store-links), plus an optional webUrl door to the mWeb app and the AppTour beside them.',
        },
        {
          name: 'AppPhone.astro',
          renders: 'The phone: the real screens from Tech > Store Listing > Websites as a carousel, else one screenshot, else a muted recording of the real app (video/poster props) with a pause button that plays only while on screen.',
        },
        {
          name: 'AppTour.astro',
          renders: 'The Duncit app in three steps (find a plan, see who is going, book): three step cards beside the phone; each plays its real recording, then moves on to the next.',
        },
        {
          name: 'EarnShowcase.astro',
          renders:
            'The "Earn with Duncit" drifting photo wall on every home page except earnwith\'s own; with graphqlUrl + site it follows Website portal > Earn with Duncit and carries the floating Earn pill.',
        },
        { name: 'EarnPill.astro', renders: 'The floating, dismissible "Earn with Duncit" pill that jumps to the section.' },
        {
          name: 'OnboardingMeeting.astro + onboarding-meeting',
          renders:
            '"Set an onboarding meeting with us" on every home page: five role cards (Venue, Host, Club Admin, Brand, Freelancer), each opening its Earn with Duncit role page at /<role>/#book; relative links on earnwith itself, and the e-commerce store reuses the same link builder.',
        },
        { name: 'ThemeToggle.astro', renders: 'The always-visible light/dark button for a site top bar; every toggle on a page stays in step.' },
        { name: 'ScrollReveal.astro', renders: 'Arms data-reveal / data-reveal-group scroll animations; nothing hides for no-JS or reduced motion.' },
        {
          name: 'site-branding',
          renders: 'The build-time branding query every site sends, and the fallback merge (blank Android link = the store listing).',
        },
        {
          name: 'ReelSlider.astro',
          renders:
            'The 3D reel slider under each home-page footer: the reels from Website portal > Reel Slider, muted and looping, one reel with sound at a time.',
        },
        {
          name: 'SiteExperience.astro + ExperienceSlot.astro + ExperienceLanding.astro',
          renders:
            'Website Campaigns and Website Occasions on all four websites: the renderer, the places it can draw in, and the shell behind /campaign/<slug> and /occasion/<slug>. Asks GET /wx/config as the page opens; whatever fails, the page stays as it was built.',
        },
        {
          name: 'experience-preview',
          renders: 'isExperiencePreview(): true on a ?wx_preview= address, where GA and short-link attribution must not start.',
        },
        {
          name: 'GoogleAnalytics.astro',
          renders: 'The gtag.js tag this website has in Analytics → Google Analytics (e.g. G-V0CTVZFGM0 for MAIN), read as the page opens.',
        },
        {
          name: 'widgets',
          renders:
            'WIDGET_LOADERS — the client behaviour of every interactive website block (calculators, contact/FAQ/grievance forms, help & policy lists, site nav/header), mounted on any [data-cms-widget] root from its data attributes, so a CMS HTML snapshot keeps working.',
        },
        {
          name: 'cms-block',
          renders:
            'cmsBlockProps / CMS_BLOCKS — the data-cms-block + data-cms-props markers on Newsletter, ReelSlider, EarnShowcase, AppDownload, SocialLinks and PolicyStrip.',
        },
        {
          name: 'widgets/plan-request',
          renders:
            '"Contact for purchase" on the venue plans: any [data-plan-request="<plan>"] opens the one dialog with that plan chosen; submitVenuePlanRequest lands in Venues portal > Plan requests, alerts Slack and emails the visitor a copy.',
        },
        {
          name: 'CareersApply.astro + ApplyButton.astro',
          renders:
            'The careers "Apply now" button per role and the one dialog it opens; the careers-apply widget posts submitJobApplication into the Job Applications inbox of the Website portal.',
        },
        {
          name: 'cms-design',
          renders:
            'tokensCss / googleFontsHref / fontStack / fontCss — a CMS website\'s design system (tokens, Google + uploaded fonts) as CSS, shared by the cms-site renderer and the Website portal editor so both draw a page identically.',
        },
        {
          name: 'google-analytics',
          renders: 'loadGoogleAnalytics(graphqlUrl, site) for the React sites (STATUS, ECOMM); loadGoogleTag(id) when the server already wrote the ID into the page.',
        },
      ],
    },
    compute: (mock) => ({
      ...Object.fromEntries(mock.components.map((entry) => [entry.name, entry.renders])),
      'Why one package': 'Eight websites shared a footer by copying it. Now they import it.',
    }),
  }),
]);
