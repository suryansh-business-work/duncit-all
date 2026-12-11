import type { FieldDocs } from '../field-docs';

/** Marketing › Social Accounts › Profile Links: Duncit's own profile on each network, shown on every website, app and portal. */

export const SOCIAL_PROFILE_LINKS_DOCS: FieldDocs = {
  'QUERY:brandSocialLinks': {
    summary: "Duncit's own social profiles that are switched on, in the order every website, app and portal shows them. Public; no sign-in needed.",
  },
  'QUERY:brandSocialLinkSettings': {
    summary:
      "Marketing: every network's row in Profile Links, switched on or off, with its link and hover text, and whether you may change them (can_edit). Read this before saveBrandSocialLinks.",
  },
  'MUTATION:saveBrandSocialLinks': {
    summary:
      "Marketing (Super Admin or Marketing Manager): save Duncit's profile links. Every website, app and portal shows the result within a minute, so show the user each network's old and new row and save only after they say yes. Only the networks given change. Never make up a link: ask the user for Duncit's real profile address.",
    args: {
      links: 'One row per network to change, each network at most once.',
      'links[].enabled': 'true shows it everywhere; it needs a link first.',
      'links[].url': "Duncit's profile on that network, a full https:// link on the network's own site (instagram.com for INSTAGRAM, x.com or twitter.com for X, and so on); at most 300 characters. May be empty while switched off.",
      'links[].tooltip': "What shows on hover, at most 80 characters. Leave it empty for 'Follow Duncit on <network>'.",
    },
  },
};
