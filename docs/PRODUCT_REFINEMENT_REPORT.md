# Awaaz Kisan product refinement

## Inspection and changes

The baseline served a mobile-first, single-page application through a dependency-free Node server. It already had Telugu and English copy, static agricultural artwork, a first-screen dictation field, four editable sale tiles, an individual mandi detail, sourced government and fictional data, a paise-based calculator, and Docker Compose. The refinement builds on that application.

| Baseline finding | Refinement implemented |
| --- | --- |
| Discovering prices required a weight and local offer | Crop and reporting area now unlock price discovery. Weight adds estimated gross proceeds. A local offer and explicit expenses unlock net comparisons. |
| The interface showed one mandi before farmers could discover the other rates | Discovery displays the available mandi rates together, grouped by matching variety, grade and report date. Selecting one mandi opens a focused comparison. |
| Current and archive reports were dated but freshness and incomplete classifications were difficult to assess | The interface distinguishes reported today, earlier reports, saved results, the dated government archive and fictional examples. Missing classification gives a reference-only result. Invalid or conflicting rates are discarded. |
| Local costs were prefilled at zero, and there was no guided way to reconfirm costs after weight changes | Local costs and both mandi expenses require a confirmed value, including explicit zero. Per-mandi drafts and saved values remain when switching mandis. Quantity changes retain the values and require reconfirmation before net totals return. |
| The first transcript could be dictated, but follow-up changes required manual editing | The same standard text interaction accepts supported corrections during confirmation, discovery and comparison. A review step shows the intended updates and requires Apply. |
| The initial parser handled key phrases but had gaps in spoken numbers, corrections and mixed input | Added bounded English and Telugu number phrases, selected Romanized Telugu aliases, explicit correction handling, offer units, location and mandi selection, and multiple updates. Ambiguity highlights the field needing attention. |
| The feature worked with the existing visual system, but discovery and results needed clearer hierarchy | Preserved the agricultural imagery, typography and style tokens. Added four visible stages, grouped rate rows, prominent take-home totals, outcome text, expense breakdown and responsive treatment for long amounts and Telugu labels. |

## Technical decisions

- The browser’s state holds the sale, source selection and per-mandi costs. A crop or reporting-area change invalidates inapplicable results and expenses. Offer-only edits recalculate the local side and keep confirmed market costs. The parser and calculator are independently testable.
- A modal price and its report date come from the government row. ₹/kg is a display conversion from ₹/quintal. Calculations use the source rate, an exact weight conversion to grams, and integer paise. Incomplete expenses leave gross visible and final take-home figures unavailable.
- Report groups compare like classifications and dates. Separate groups let a farmer examine different varieties and grades. A visually labelled reference row can still communicate a reported price when market comparability cannot be established.
- Wispr Flow is external. The browser exposes a text field and manual controls. It neither receives live recognition events nor accesses microphone input. Local speech synthesis reads the current comparison with a matching language voice where available.
- The stationary 3D agricultural art, four editable tiles, manual entry, English and Telugu, official snapshot, explicit fictional prices, dependency-free HTTP server, and root Docker/Compose layout were retained. Accounts, predictions, trading, payments, weather and telephone flows remain outside the product.
- Design guidance was reviewed for interaction patterns, content hierarchy and accessible controls. The referenced repository identifies an MIT license. No repository scripts or templates were installed. [AI Design Skills repository](https://github.com/kiarashmoazzez/ai-design-skills) · [MIT notice](https://raw.githubusercontent.com/kiarashmoazzez/ai-design-skills/main/LICENSE) · [GOV.UK form guidance](https://design-system.service.gov.uk/components/text-input/) · [W3C cognitive accessibility guidance](https://www.w3.org/TR/coga-usable/)

## Files changed

| Area | Files |
| --- | --- |
| Government normalization, fetch and saved fallback | `agmarknet.mjs` |
| Language, calculations and discovery grouping | `public/domain.mjs` |
| State, interactions, localization and presentation | `public/app.mjs`, `public/strings.mjs`, `public/styles.css` |
| Tests and reproducible dependency command | `test/domain.test.mjs`, `test/agmarknet.test.mjs`, `package-lock.json` |
| Product and validation notes | `README.md`, `docs/PRODUCT_REFINEMENT_REPORT.md`, `docs/PRODUCT_VALIDATION_REPORT.md` |

Supported geography and crop names are intentionally finite. The speech parser handles supported phrasing and common aliases. Saved government responses last only within the running server, and the bundled archive represents one date. Container execution, native dictation recognition, device audio and hosted deployment are tracked in the [validation report](PRODUCT_VALIDATION_REPORT.md).


## Guided voice follow-up

The homepage now opens a spoken conversation. The app asks one question at a time, accepts voice confirmations and commands, reads the relevant reports aloud, then asks for the offer and costs needed for a selected mandi. English and Telugu share the same conversation logic. The original four sale tiles are available through the manual path.

Browser speech recognition enables turn-by-turn hands-free operation after the initial action and microphone permission. The browser stops listening during each spoken prompt, and “stop” pauses subsequent capture. The Wispr Flow option keeps the same questions and gives external dictation a focused answer field. Recognition and narration are separated from the conversation logic so they can be verified independently.

The crop vocabulary now includes 15 commodities. The official archive was regenerated with 37 original records across 11 commodities for the supported areas. Queries for recognized crops return an unavailable state when the requested report is missing. Hosted deployment and native-device speech checks are tracked in the [validation report](PRODUCT_VALIDATION_REPORT.md).
