# Receipts to oneFinance claim lines

A small browser app that reads expense receipts with OCR and drafts the expense
lines for an LSE oneFinance (TechnologyOne) Expenses Document. The claimant
reviews every value and then enters the lines, ticks the declaration and
submits in oneFinance themselves. The app never signs in to, or sends anything
to, oneFinance.

## What it does

1. **Claim header.** The claimant gives the claim's Description and says whether
   it is charged to the GL or the PJ ledger. That choice only sets
   *Charged to Project Ledger?* (Y/N) on every line (guide p. 12). The cost
   centre and ledger code are entered by the claimant in oneFinance's Default
   Dissection (pp. 5–8); the app keeps no code list.
2. **Receipts.** Drop photos (JPG, PNG, WebP) or PDFs. PDFs with a text layer
   (e-tickets, hotel folios) are read exactly; photos and scanned PDFs go
   through [Tesseract.js](https://github.com/naptha/tesseract.js) OCR.
3. **Proposed lines.** For each receipt it proposes Expense Date, Request Total,
   Currency, VAT shown, merchant, one of the guide's 14 expense types,
   Home/Overseas, a Description, the Nominal Code where the guide shows one, and
   type-specific fields (route, class of travel, check-in/out and nights).
   Fields that were guessed are shaded amber. Judgement fields the guide leaves
   to the claimant (Taxi Reason, hospitality names and headcounts, conference
   flag, mileage) are marked *you must add*, and each line lists what is still
   to do.
4. **Export.** CSV or JSON claim pack, receipts renamed
   `NN_date_merchant_amount.ext` for attaching to each line, and an on-screen
   entry sheet with copy buttons in oneFinance field order. "Mark these receipts
   as claimed" records file hashes in the browser so a re-used receipt is flagged.

## What it deliberately does not do

Following the process map for this project, the declaration, the coding
decision and the Submit click stay with the claimant: the declaration is a
personal attestation (p. 4) and a submitted claim cannot be recalled (p. 44).
The app does not fill oneFinance screens; it is the "claim pack" route in the
process map, the first milestone before any browser-agent step.

## Privacy

Receipts are processed in the browser and are not uploaded anywhere. The page
loads Tesseract.js 5.1.1, its English model and PDF.js 4.10.38 from
cdn.jsdelivr.net at pinned versions on first use; no receipt data goes with
those requests. Header choices and the "claimed" log are kept in the browser's
localStorage on that computer only.

## Run it

ES modules need to be served over HTTP, not opened as a file:

```bash
cd apps/expense-claim-ocr
python3 -m http.server 8080   # or: npm start
# open http://localhost:8080
```

It can also be published as a static site (for example GitHub Pages) with no
build step.

## Tests

```bash
cd apps/expense-claim-ocr
npm test        # node --test, no dependencies
```

The unit tests cover date, amount, currency, VAT and total extraction,
classification, nominal codes and CSV export. The app was also checked end to
end in headless Chromium with a synthetic till receipt photo, a ride-hailing
receipt image and a text-layer PDF e-ticket.

## Limits

- OCR quality depends on the photo. Crumpled, curved or low-light receipts
  will need more correction; the read text is shown and can be edited and
  re-parsed.
- Rules are keyword heuristics tuned to UK receipts (day-first dates). The
  Home/Overseas choice is inferred from currency and should be checked.
- Nominal codes are those printed in the guide; types for which the guide
  shows none (taxi, hospitality, mileage, vehicle hire, overseas meals and
  accommodation) must be picked from the live drop-down.
- HEIC photos from iPhones open only in Safari; export as JPG elsewhere.

## Source

LSE Finance Division, *Making an Expense Claim – Full Guide*, last updated
3 December 2019, 55 pp. Page numbers in the app refer to that guide, which is
still the latest LSE guide; screens, codes and rates should be checked against
the live system.

![Review screen with three receipts and a mileage line](docs/screenshot.png)
