# AVARI web design system

Derived from the shipped build (`web/src`). The product record is in [PRODUCT.md](PRODUCT.md).

## Concept card

| | |
|---|---|
| Idea | A menswear campaign hung from a store rail. |
| Metaphor | The shop's own rail: one charcoal line the campaign, the hanger and the drop hang from. |
| Signature | A 3D charcoal hanger with a red hang tag on the hero rail. While the hero scrolls, it turns to show its depth, and the tag flips to show the real reference, brand, size and price of the first piece in the drop. Then it slides along the rail and shrinks as the drop arrives. Scrolling back reverses everything. At rest it sways slightly, like a pendulum. |
| Emotion | Calm, sure, tailored. A shop that picks pieces, not a bin of used clothes. |
| Motion verb | Hang and swing; slide along a rail. |
| Screenshot | Model in a camel coat on warm white, a serif headline on the left, the hanger on the rail with a red tag. |

## Hero compositions explored (/awwwards)

1. **A · El perchero (chosen).** A full-bleed campaign photo on warm white with a charcoal rail line. The hanger hangs on the rail, to the right of the model.
2. **B · Banda roja.** The photo sits on a solid AVARI-red band, and the headline is set in cream over it.
3. **C · Hoja de contactos.** A contact-sheet grid of three crops of the model, with the headline below.

**Why A:**
- It is the only one whose signature comes from the store's world: the rail, the hanger and the tag.
- It keeps the red for whole fields further down the page, which keeps the 60–30–10 balance.
- It lets the studio-white photo melt into the paper.
- B makes the first screen 70% red, which breaks the ratio.
- C splits attention and weakens the single call to action.

## Palette (60–30–10)

All colors are CSS variables at the top of `web/src/index.css`. Swap them there for the official values.

| Token | Hex | Role |
|---|---|---|
| `--paper` | #FAF7F2 | Ground, about 60% |
| `--paper-2` | #F2EDE4 | Tiles behind garments |
| `--line` | #DDD5CA | Hairlines |
| `--red` | #6C1316 | AVARI red, about 30%: the category and buying field, hang tags, the italic headline line |
| `--red-deep` | #561014 | Footer |
| `--red-ink` | #F6EEE6 | Text on red |
| `--ink` | #1E1C1A | Charcoal, about 10%: the primary CTA, text, icons, the rail |
| `--ink-2` | #5C5752 | Secondary text (AA on paper) |

There is no gold, no gradients, no glass and no shadows.

## Type

- **Gambetta** (Fontshare; 400 and 500, plus italics): editorial headlines, section titles, category names.
- **Switzer** (Fontshare; 400, 500, 600): navigation, body, brand, sizes, prices (tabular numerals).
- The fonts are self-hosted in `web/public/fonts`.
- Display tracking is negative (-0.035em on the hero). Body text is 17px with 1.5 leading.

## Layout

- The wrapper is at most 1480px wide, with a gutter of clamp(16px, 4vw, 56px).
- Square corners everywhere. Hairline rules separate rows.
- Each section uses a different layout family:
  - the hero is a poster with an asymmetric split;
  - the drop is an editorial grid (an odd-sized drop opens with one piece spanning two columns and two rows, so the grid closes without an orphan);
  - the category index is set as large serif links on red, beside the 3 buying steps.
- Phone (390px) is a composed vertical poster:
  - the headline, the lede and a full-width CTA come first, above the fold;
  - the rail and the portrait crop follow, with the hanger at the top right.

## Motion

- **One engine:** GSAP (with ScrollTrigger and SplitText) on GSAP's ticker. The 3D renders from the same ticker. There are no custom scroll listeners or rAF loops.
- **Headline:** plain text, visible on the very first paint (no reveal on the h1). The React Bits `SplitText` component reveals the "Último drop" title once, when it scrolls into view.
- **Hovers:**
  - buttons fill from the left, like a garment pulled along a rail;
  - nav links and category tabs draw an underline;
  - piece tiles zoom slightly and their tag swings;
  - category names slide and turn italic.
- **Rail:** the rail is sticky under the header while the hero scrolls. It starts after the headline column, so it never strikes through copy. It leaves with the hero.
- **No scroll-jacking, no pinning and no infinite spin.** Native scroll everywhere.

## 3D signature: performance and fallbacks

- **Source:** `web/src/three/hanger.js`. It is parametric, built from Three.js primitives, and every proportion is a named constant.
- **Exports:** `web/tools/export-hanger.mjs` writes `web/public/three/hanger.glb` and `hanger-still.webp`.
- **Loading:** the 3D loads after the window load event, at an idle moment. The photo, the headline and the CTA paint first.
- **Pausing:** rendering stops while the hero is off screen (IntersectionObserver). The device pixel ratio is capped at 1.5 (1.25 on phones).
- **Fallback:** with reduced motion, without WebGL, or before the 3D loads, the page shows the static image. It is rendered from the same model at the same position, so the composition never has an empty frame.
- **Tag colors:** the tag faces are unlit, so AVARI red stays exact under tone mapping.

## Content rules

- The campaign photo is not inventory. Its credit and the note "La prenda de la foto no forma parte del inventario" appear in the hero and in the footer.
- Demo pieces (no real photo) carry a "Muestra" label and a note above the grid. The website draws a line illustration of their garment type (`web/src/components/pieces.jsx`).
- The drop is built from real data: the editorial refs from `web/src/content/home.js`, otherwise the last batch of uploads. The date comes from the upload date.
- Condition is not shown yet: the Item model has no `condition` field.
- There is no announcement strip, because no novelty is confirmed.
- There is no search: the inventory is small and the catalog tabs cover it.
- Spanish (voseo), prices in C$, and no em or en dashes in visible text.

## Sources

| Resource | How it was used |
|---|---|
| Impeccable (skill, executed) | Critique of three problems, the product record, the surface brief and direction contract, and the finish review |
| /awwwards (skill, executed) | Three hero compositions, rules, and QA |
| /jury (skill, executed) | Baseline and final scores, in `.jury/` |
| React Bits (registry) | `SplitText` copied from the registry into `web/src/components/reactbits/` |
| Blender to web (reference only) | Blender was not installed, so the model is built procedurally in Three.js and exported to GLB and a still image |
| Unsplash | Campaign photo sWx6O6f8S3E by Peter Chirkov, a placeholder until AVARI shoots its own |
