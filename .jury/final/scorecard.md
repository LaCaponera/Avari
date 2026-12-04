# AVARI (http://127.0.0.1:4000, production build): jury score
This is an estimate and is not affiliated with Awwwards. An independent, blind critic (a fresh subagent with no access to the code) scored 5 pages on 2026-12-01: `/`, `/catalogo`, `/catalogo/elegante`, `/p/AV-005` and `/no-existe`.
Each page was shot one at a time with `shoot.mjs --nav`. `--crawl` could not find the routes, because the SPA serves the same HTML shell for every route and has no `<a>` links before JS runs. `summary.json` was assembled from the per-page reports using the script's own `brief` fields.

**The idea, as the critic read it:** a second-hand branded-menswear shop in Nicaragua, built around the hanger and the shop tag. Each piece is a single unit with its own AV-### tag. The hero tag flips from the brand to a price tag as you scroll, catalogue cards are garments on hangers, and the 404 says "Esta percha está vacía" ("This hanger is empty").

**Critic overall: 6.9** (0.4 × 7 Design + 0.3 × 7 Usability + 0.2 × 7 Creativity + 0.1 × 6 Content, on the critic's strict scale)
**Jury estimate: about 8.0** (critic + 1.1). The offset was measured on two recent Sites of the Day. It has never been measured on a site that critic scores this high, so treat the 8.0 as soft.
**Band, from the estimate:** Site of the Day range (7.2 and up). Even if the true gap is half the offset, the estimate still sits around the Honorable Mention to SOTD line.

| Criterion | Score | Evidence |
|---|---|---|
| Design (40%) | 7 | **For:** serif display with a burgundy italic over a grotesk body (home/d-01-hero). A cream, burgundy and ink palette. A strong burgundy "Por categoría / Cómo comprar" band (home/d-06). The hanger drawings and AV badges hold the set together (catalogo/d-03).<br>**Against:** the catalogue is a stock 4-column grid. The product page has a 730 px illustration panel that is mostly empty, with the boot cut at the fold (p-AV-005/d-01-hero). The 404 is type only (404/d-01-hero). |
| Usability (30%) | 7 | **For:** a clear 3-item nav with an active state, and category tabs (catalogo/d-01). Plain reserve and ask microcopy (p-AV-005/d-01). 60 fps on every page. `reduced.moving: false`.<br>**Against:** mobile LCP of 3.3 to 4.2 s, and CLS of 0.357 on the product page. |
| Creativity (20%) | 7 | **For:** a hanger, rail and tag motif specific to the subject. The tag turns into "AV-003 Levi's C$520" on scroll (home/d-01 against d-02). The 404 copy.<br>**Against:** page changes are hard cuts (d-90 a/b/c). The product page and the 404 drop the motif. |
| Content (10%) | 6 | **For:** local voseo copy, prices in córdobas, a 3-step buying guide, honest credits.<br>**Against:** every piece is a disclaimed "Muestra" (sample) drawing, the hero photo is disclaimed Unsplash stock, and the product h1 is just "Zapatos". |

| Developer | Score | Evidence |
|---|---|---|
| Semantics/SEO | 4 | audit.txt: 2 FAILs in the pre-JS HTML (0 `<h1>`, no `<main>`, 0 words), because the site is a client-rendered shell. Every route has the same `<title>` and description. No canonical, robots.txt or sitemap. In its favour: the rendered DOM has one h1 and a main on every page, and the 404 returns a real 404 status. |
| Animations/Transitions | 6 | **Good:** the CTA floods burgundy (home/h-01), the outline button fills (h-05), category rows go italic and indent (h-06), and the nav underlines draw in. The hero tag swings at rest (`idleMotion: true`).<br>**Bad:** hard-cut route changes. The logo has no hover on any page. "Consultar" and the product-title links are colour-only (`colorOnly`). |
| Accessibility | 8 | 0 axe violations on all 5 pages. No missing or invisible focus. The skip link "Saltar al contenido" is the first tab stop (`keyboard.stops[0]`; the report's `skipLinkFirst: false` is a script misread). `contrastNeedsReview: 9` on home still needs a look. |
| WPO | 5 | Throttled mobile LCP: 4196 ms on home (an img) and 3300 to 3656 ms on the other pages. CLS: 0.357 on the product page, 0.058 on both catalogue pages. 138 KB of gzipped JS and 281 KB on the heaviest page, of which fonts are 137 KB. |
| Responsive | 7 | No overflow on any page, and real phone layouts (m-01).<br>**Misses:** the WhatsApp icon is 22x34 and text links are 15 to 19 px tall. On home/m-02 the hanger tag is clipped at the right edge and the rail fuses with the header border. The category tabs cut off at "Calza" with no scroll hint (catalogo/m-01). |
| Markup/Meta-data | 6 | No image is missing alt text, and viewport and description are present. The title and description are duplicated across all routes. |

## Fixes, highest score gain first
1. **[Semantics/SEO, Markup]** audit.txt: every route serves the same shell with no h1, no main and 0 words.
   - Prerender each route.
   - Give each route its own title and description, for example "Clarks desert boot talla 42 · C$900 · AVARI".
   - Add a canonical, robots.txt, sitemap.xml and Product/Offer JSON-LD on the `/p/` pages.
2. **[WPO, Usability]** p-AV-005 `mobile.vitals.cls` is 0.357, and both catalogue pages are at 0.058, where the LCP element is `p.demo-note`.
   - Reserve space for the illustration panel and the demo-note block with aspect-ratio or min-height.
   - Use metric-matched font fallbacks (size-adjust).
3. **[WPO]** home mobile LCP is 4196 ms, on the hero img.
   - Preload the hero with `fetchpriority="high"`.
   - Serve a 390 to 780 px AVIF/WebP srcset.
   - Subset the 137 KB of fonts.
4. **[Animations, Creativity]** d-90-transition-a/b/c show hard cuts. Use a View Transition so the AV badge on a card carries over to the product page and the hanger slides along the rail.
5. **[Design, Animations]** The logo is in `noHoverChange` on every page (home h-07, catalogo h-05, p-AV-005 h-04, 404 h-02). Give it a hover state, such as a small swing or the tag appearing.
6. **[Animations]** These hovers are text-level only (home h-03 and h-04, p-AV-005 h-01):
   - "Consultar": draw a real underline or nudge an arrow.
   - Product cards: swing the hanger and lift the card.
   - "← Calzado": nudge the arrow left.
7. **[Design]** p-AV-005/d-01-hero: the panel is mostly empty and the boot is cut at the fold.
   - Cap the panel at 100vh minus the header and centre the drawing, or hang the item on the rail.
   - Write a descriptive h1 instead of "Zapatos".
8. **[Design, Creativity]** 404/d-01-hero: the copy "This hanger is empty" appears with no hanger. Draw an empty hanger on the rail.
9. **[Responsive]** home/m-02: the hanger tag is clipped at 390 px and the rail doubles the header border. Inset the hanger by 24 px or more and start the rail below the header.
10. **[Responsive]** `smallTargets`: the WhatsApp icon is 22x34 and text links are 15 to 19 px tall. Use 44x44 hit areas.
11. **[Responsive, Usability]** catalogo/m-01: the tabs cut off at "Calza". Add an edge fade and scroll-padding, or wrap the tabs.
12. **[Usability]** home/d-92-back: after going back, "Catálogo" still shows as active. Update the active state on popstate.
13. **[Content]** Every card is a "Muestra" drawing. Use real photos and 2 or 3 lines of condition and fit per piece.

## Measured
| Page | Mobile LCP | LCP element | Mobile CLS | Desktop/mobile FPS | Settled | axe serious | Overflow | noHoverChange | colorOnly | Small targets |
|---|---|---|---|---|---|---|---|---|---|---|
| / | 4196 ms | img | 0.001 | 60/60 | 3665 ms | 0 | no | logo, photo credit | "Ralph Lauren" card title, "Consultar" | 5 |
| /catalogo | 3656 ms | p.demo-note | 0.058 | 60/60 | 2239 ms | 0 | no | "Todo" (active tab), logo, "Catálogo" (active nav) | card title, "Consultar" | 4 |
| /catalogo/elegante | 3548 ms | p.demo-note | 0.058 | 60/60 | 2339 ms | 0 | no | "Elegante" (active tab), logo, "Catálogo" (active nav) | card title, "Consultar" | 4 |
| /p/AV-005 | 3300 ms | span | **0.357** | 60/60 | 2223 ms | 0 | no | logo | "← Calzado" | 4 |
| /no-existe | 3352 ms | h1 | 0.001 | 60/60 | 2344 ms | 0 | no | logo | none | 4 |

- **Loader:** none.
- **Idle motion:** home only, from the swinging tag.
- **Reduced motion:** no hidden text and no motion on any page.
- **Console:** no errors. The 10 "errors" on /no-existe are the expected 404 status of the page itself.
- **Audit:** 2 FAIL (pre-JS h1 and main) and 5 WARN (canonical, thin pre-JS content, 404 has no pre-JS h1, robots.txt, sitemap). The rendered-DOM check appended to audit.txt shows one h1 and a main on every route, and an identical title on all of them.

Not scored: anything stills can't show, such as how the WebGL hanger's scroll-driven motion feels.
