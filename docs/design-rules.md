# Design rules (app, mWeb, studio apps, portals)

The owner's approved look, taken from the Instagram references he shared and the
screens he signed off (December 2026 and January 2027). Every new or changed
screen follows these. Values live in `@duncit/auth-tokens`
(`packages/auth-tokens/tokens.json`): read them from there, never retype them.

## Spacing

- Everything sits on a 4 px base with 8 px steps: use `spacing.*` only.
- Screen side padding `spacing.screen` (15px): the one left and right gap of
  the page, on mWeb and native alike, header included. It is never more than
  15px and is added once: a page, section or list inside the page adds no side
  padding of its own (a row that bleeds to the edge takes the same
  `spacing.screen` back). Card and inner padding are not page padding.
- Top gap: a page that is not a tab starts 8px under its header. A page adds no
  top padding of its own above its title or back bar.
- Inside a card `spacing.card`, between cards `spacing.cardGap`, between
  sections `spacing.sectionGap`.
- Label to field `spacing.labelField`, field to field `spacing.fieldField`.
- Space inside a group is always smaller than the space around the group.
- Touch targets are at least 44 × 44.
- Text never overlaps or gets clipped: check 360 px wide, a fold (both states),
  a tablet and desktop web.

## Shape and colour

- Radius from `radii.*`.
- Photos: `radii.xs` (4px), no more. That is every photo, video, banner and
  artwork, and a card whose top edge is a photo. Circular avatars, story rings
  and icon discs stay circles; buttons, chips and cards without a photo keep
  their own radius. In a MUI `sx` block write `` `${radii.xs}px` ``: a bare
  number there is multiplied by `theme.shape.borderRadius`.
- Clean flat surfaces with light depth. No gradient themes.
- Category icons stay as they are drawn; only their colour follows the chosen
  theme. No 3D or multi-colour icon sets.
- Text on a photo gets a light fog behind it so it stays readable.
- Photos show in full (16:9 for pod images); do not crop the subject away.

## Motion

Use `motion.*` durations and easings. Animate only transform and opacity so it
holds 60 FPS, and show the final state at once when the device asks for reduced
motion.

| Pattern | Where it belongs |
| --- | --- |
| Floating bottom dock with a sliding pill; hides on scroll down | bottom menu (`dock.*`) |
| Staggered rise on entry | home sections and lists |
| Depth carousel (neighbours scale to `depthScale`, fade to `depthFade`) | horizontal card rails |
| Category row stays pinned while the list scrolls | screens with a category row |
| Press scale `pressScale` | tappable cards and buttons |
| Avatar fan-out | pod attendees |
| Rolling digits | wallet and totals |
| Drawn tick | booking or payment success |
| Swipe to delete, with a confirm step | draft and removable rows |

A row not yet on a screen is still the rule for that screen when it is touched.

## Restyling an existing screen

- A restyle removes nothing: every icon, field and action that was there stays.
- Change the look only, unless the task also asks for a behaviour change.
- The member app, mWeb and the studio apps change together.
- The owner approves a picture or video of a new design before it is built.
