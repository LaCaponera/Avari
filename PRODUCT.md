# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

- **Customers (primary for the website):** mostly men in Nicaragua who follow
  AVARI on Instagram and want curated, elegant second-hand clothing from
  recognized brands. They browse on their phones, judge a piece by its photo,
  brand, size, condition and price, then ask by WhatsApp or reserve it.
- **Owner (Daniel):** publishes each garment once from the mobile app and
  manages reservations. The website is where his customers see the selection.

## Product Purpose

Show AVARI's curated second-hand selection so a visitor recognizes the store,
appreciates the cut, texture and condition of each piece, and reaches a
specific garment quickly, then asks by WhatsApp or reserves it.

## Positioning

Each piece is a single, hand-picked unit (one garment = one reference such as
`AV-024`). The premium perception comes from the selection and how the
clothing is shown, not from luxury decoration.

## Operating Context

- Customers arrive mostly from Instagram posts that carry the reference.
- Contact happens on WhatsApp with a prepared message.
- Reservation ("Apartar") records an order; payment is bank transfer/deposit or
  cash on pickup, confirmed manually by Daniel.

## Capabilities and Constraints

- Prices in córdobas (C$). Garment data: garment type, brand, size, color,
  category, price, notes (free text, may describe condition), one photo,
  status (available / reserved / sold), created date.
- Categories (fixed in v1): Deportiva, Elegante, Casual, Calzado, Accesorios.
  All must remain reachable even though the art direction targets menswear.
- No online payment in this version (planned later). No customer accounts,
  no cart: do not show account or bag icons.
- No "drop" grouping exists in the data yet; newest items are identified by
  creation date.
- Stack: React + Vite website served by the Express API (see README).

## Brand Commitments

- Name: AVARI. Logo: serif capital wordmark in deep red on warm cream
  (provided by the user, 2026-12-01). The former logo with two crossed rackets
  is discontinued.
- Customer-facing text in natural Spanish (Nicaragua, voseo).

## Evidence on Hand

- Logo raster: `web/public/brand/avari-wordmark.png` (cropped from the image
  the user provided; replace with an official vector when available).
- Campaign photo: Unsplash `sWx6O6f8S3E` by Peter Chirkov (Unsplash License),
  used only as campaign imagery. The coat in it is NOT AVARI inventory.
- Inventory: the five items in the database are demo data with placeholder
  illustrations. There is no real inventory photography yet. Do not present
  demo items or campaign garments as real stock, and do not invent
  testimonials, press, shipping or payment conditions.

## Product Principles

1. The clothing is the protagonist; brand elements support it.
2. Every piece is unique: show what helps choose a second-hand garment
   (photo, brand, size, price, condition when recorded, availability).
3. Reaching a garment and contacting AVARI must take as few steps as possible.
4. Only show flows that actually work (WhatsApp, Apartar).
