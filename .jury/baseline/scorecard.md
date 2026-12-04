# Avari (127.0.0.1:4000): jury score, baseline
Estimate, not affiliated with Awwwards. Independent critic, from 4 pages (home, /p/AV-001, /c/deportiva, 404) on 2026-12-01.

**The idea, as the critic read it:** a shop for one-off second-hand clothes in Nicaragua. You filter by category and reserve or ask about each garment over WhatsApp. There is no visual concept beyond a standard catalog grid.
**Critic overall: 5.1** (0.4x5 + 0.3x6 + 0.2x4 + 0.1x5)
**Jury estimate: about 6.2** (critic + 1.1)
**Band:** below Honorable Mention

| Criterion | Score | Evidence |
|---|---|---|
| Design (40%) | 5 | home/d-01: the system is coherent but at template level. Every product shows the same T-shirt icon. Grid rows are left unfinished (d-07, c-item/d-01). The 404 is bare. No hover on primary targets. |
| Usability (30%) | 6 | Fast, clear filters, focus visible. The p-item CTA sits below the fold on m-01. p-item mobile CLS is 0.345. The mobile header is heavy. |
| Creativity (20%) | 4 | Generic patterns. The icon placeholder is wrong for most items. |
| Content (10%) | 5 | The copy is specific and local (sizes, C$, AV-001, voseo). The imagery is fake. |

| Developer | Score | Evidence |
|---|---|---|
| Semantics/SEO | 3 | audit: 3 FAILs (no h1 or main in the raw HTML, unknown URL returns 200). Same title on every page. The 404 has no h1. |
| Animations/Transitions | 3 | Hard cut between pages (d-90 = d-91). Only motion: a 2 px card lift. |
| Accessibility | 6 | Focus visible. axe color-contrast is serious (price #b5643c 4.32:1, WhatsApp button 4.37:1). No skip link. |
| WPO | 6 | 85 KB. Mobile LCP 1.9 to 2.3 s. p-item CLS 0.345. |
| Responsive | 6 | No overflow, no small targets. The tagline wraps and the filter row cuts off at "Casual". |
| Markup/Meta-data | 4 | No OG or Twitter tags, identical titles. |

## Fixes, most score first
1. Real photos of each garment instead of the T-shirt icon, in a consistent 4:5 crop.
2. Hover states on chips, Apartar, Consultar por WhatsApp, the logo and the back link.
3. p-item mobile: give the image a reserved aspect-ratio (CLS 0.345) and cap it at about 55vh so the price and Apartar show on the first screen.
4. Server-render the h1, `<main>` and the product list. Return a real 404 with its own h1.
5. Give each page its own title and description, OG and Twitter tags, and Product JSON-LD.
6. Contrast: price to about #a35530, WhatsApp button to about #1b7a43. Add a skip link.
7. Page transition (crossfade, or the card image morphing into the product hero).
8. Compose unfinished grid rows and empty states. Give the 404 a real headline and category links.
9. Slim the mobile header (hide the tagline under 480 px). Add a fade to the filter row so it reads as scrollable.

## Measured
Mobile LCP (4x CPU, slow 4G): home 2300 ms (img), p-item 2172 ms, c-item 2296 ms, 404 1912 ms. Mobile CLS: home 0.064, p-item 0.345, c-item 0, 404 0. Desktop LCP 64 to 376 ms. No loader. Scroll at 60 to 61 fps. axe: 1 serious rule (color-contrast) on home (5 nodes), p-item (1) and c-item (2); 0 on the 404. overflowX false everywhere. smallTargets none. noHoverChange: home 4, p-item 5, c-item 4, 404 3. colorOnly none. idleMotion false. reduced-motion clean. Audit: 3 FAIL, 7 WARN (1 page; the raw HTML is an SPA shell with 0 words).

Not scored: how motion feels. Shortened crawl: 4 pages, each shot separately; summary.json was assembled from the per-page report.json files.
