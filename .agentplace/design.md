---
name: Meridian Medical Centre
colors:
  surface: "hsl(40 20% 97%)"
  on-surface: "hsl(30 4% 11%)"
  surface-raised: "hsl(0 0% 100%)"
  primary: "hsl(174 80% 25%)"
  on-primary: "hsl(0 0% 100%)"
  error: "hsl(0 84% 60%)"
  voice-listening: "hsl(202 77% 43%)"
  voice-speaking: "hsl(174 80% 25%)"
typography:
  display: { fontFamily: "system-ui", fontWeight: 600 }
  body: { fontFamily: "system-ui", fontSize: 16px }
rounded:
  container: 1rem
---

## Overview

The identity is derived from the clinic's outpatient-care role because no logo, brand guide or clinic photography was supplied. The interface should feel clear and dependable rather than like a hospital marketing site: readable clinical administration on a quiet paper ground, with teal identifying actions and blue/teal distinguishing voice states. Keep patient information and emergency guidance more prominent than decoration.

## Composition

Use the response canvas as a focused answer, not a fixed clinic homepage. Keep arrival text-led and concise. Let service explanations, request summaries and safety guidance use the structure that fits their content; do not force every response into cards. Use a readable prose measure, strong heading-to-body hierarchy and generous separation between unrelated points. At narrow widths, let text wrap naturally without compressing essential patient guidance.

## Colors

- Light surface stays the template's warm paper `hsl(40 20% 97%)`, with white raised content and warm near-black text for comfortable reading.
- Deep teal `hsl(174 80% 25%)` identifies actions and links; white foreground maintains contrast. It signals clinic identity without using status color to imply clinical urgency.
- Blue `hsl(202 77% 43%)` marks visitor-listening voice; teal marks assistant-speaking voice, so the two activity states remain distinct.
- Dark theme uses the existing near-black surface and warm text; a light teal accent (`hsl(174 64% 69%)`) keeps controls legible, with a brighter blue listening wave (`hsl(202 78% 73%)`).
- Retain the distinct system danger color for emergencies and errors; never use the brand accent as a warning.

## Typography

Use the existing system sans stack at the standard 16px body size. Medium-weight headings support quick scanning of clinic facts and patient next steps; no custom font asset or brand typeface is available.

## Elevation & Shapes

Keep the existing subtle raised surface and rounded control geometry. Use containers only when they help distinguish a request summary or a set of comparable facts; don't wrap ordinary prose in decorative cards.

## Imagery

No verified logo, clinic photograph or facility image is available. Do not substitute stock medical imagery or generated pseudo-clinic photography. Use text for the arrival; use an explanatory diagram only when a future answer genuinely benefits from one and its facts are grounded.

## Motion

Use only the existing stage and voice activity behavior. Do not add decorative motion; activity must remain clear without animation and follow reduced-motion preferences.

## Do's and Don'ts

- Do preserve the standard warm reading surfaces; clinical information benefits from calm contrast rather than a tinted full-page backdrop.
- Do give emergencies, pending confirmation and unknown information explicit text labels; color alone never communicates status.
- Don't imply affiliation with a health system, clinical endorsement, HIPAA compliance, encryption or medical evaluation.
- Don't use stock/fictional patient photos, fake clinicians, invented credentials or unsupported clinic branding.
