# Awaaz Kisan

A mobile-first, Telugu and English mandi price comparison prototype for the Scaler × Wispr Flow hackathon. A farmer offered a price by a local trader can see reported mandi prices and compare what they might take home after transport and selling costs.

## Run locally

Use Docker Compose:

```sh
docker compose up --build
```

Or use Node.js 22 or newer:

```sh
npm ci
npm test
npm start
```

Open [http://127.0.0.1:4173](http://127.0.0.1:4173). The app has no external package dependencies. Both startup paths accept an empty API key. Compose publishes to the host’s loopback address. Set `AWAAZ_PORT` to change the Compose host port.

## Try it as a farmer

1. Tap **Speak** and dictate into the field using the installed Wispr Flow app, or type in the same field. **Choose crop** starts with the editable tiles. At minimum, tell the app a crop and place, such as “What is the price of tomatoes near Madanapalle?”
2. Tap **Check details** and review the four picture tiles for crop, place, weight and local offer. Tap any tile to correct it. Only crop and place are required for **Discover prices**.
3. Browse reported rates together. Each group shows its variety, grade and report date. Adding weight reveals estimated gross proceeds. Select a mandi to focus on its comparison.
4. Confirm the local offer, local selling costs, round-trip transport, and other mandi selling costs. Use zero when an expense really is zero. The two take-home amounts then appear together. **Listen** reads the comparison with a compatible system voice.
5. Use **Speak a change** or the manual controls to revise a value. Preview and apply supported dictated changes. Back navigation keeps your sale details. Switching mandis keeps each market’s saved costs, and changing weight asks you to reconfirm them.

**Try a fictional example** starts the Madanapalle-area tomato scenario. At 500 kg and a local offer of ₹8/kg, explicitly confirm zero local costs. Select Punganur, enter ₹1,000 transport and ₹200 selling costs, and expect ₹6,300 at the mandi versus ₹4,000 locally. Revise the offer to ₹13/kg and the local estimate rises to ₹6,500. You can also start independently and choose fictional prices after a government lookup returns unavailable. [Validation and manual test cases](docs/PRODUCT_VALIDATION_REPORT.md)

## Wispr Flow

**Speak** and **Speak a change** open standard editable text fields. Start dictation with the installed Wispr Flow app’s device shortcut or keyboard. The site receives the resulting text and asks you to review it. Typing and pasting work in those same fields. The app processes the transcript and calculations in the browser, and sends crop, area, and data-source selection to the price server. The **Listen** button uses device speech synthesis. When a compatible voice is unavailable, the comparison stays readable and the app explains the fallback. [Wispr Flow dictation guide](https://docs.wisprflow.ai/articles/6409258247-starting-your-first-dictation)

## Market data and calculations

- Supported crops are tomato, onion, and green chilli. Covered areas are Warangal and Hyderabad in Telangana, and Madanapalle and Punganur in Andhra Pradesh. Results use explicitly listed reporting districts. Distances and transport charges are supplied by the farmer.
- For current government requests, put `DATA_GOV_IN_API_KEY` in the server environment or a locally ignored `.env` file for Compose. The government feed’s report date determines freshness. A recently fetched report can still have an older reporting date. The server can show separately labelled saved government results after a failed request for up to 24 hours after retrieval.
- **Old government report** opens a matching extract from the **18 October 2023** Directorate of Marketing and Inspection export. The 16 original source rows, source attribution, and checksum are bundled. **Fictional prices** require an explicit action and are labelled throughout the journey. Ordinary requests can return an honest no-results state.
- A mandi’s newest row for each classification is grouped with matching crop, variety, grade, and report date. Incomplete classifications are visible as price references. A government modal rate represents the reported prevailing wholesale price. The app shows the source rate in ₹/quintal and its converted rate in ₹/kg.
- **Gross** = farm lot weight × reported mandi rate, rounded once to paise. **Mandi take-home** = gross − round-trip transport − other mandi selling costs. **Local take-home** = lot weight × trader offer − local costs. **Difference** = mandi take-home − local take-home. The app uses integer paise, retains losses, and withholds the final comparison until both sides have complete valid expenses.

These are estimates. Verify the rate and sale terms before travelling. Parsing supports the named crops and areas, common English and Telugu patterns, and a bounded set of mixed and Romanized Telugu phrases. An unrecognized or ambiguous detail can be entered manually. [Government price catalog](https://data.gov.in/catalog/current-daily-price-various-commodities-various-markets-mandi) · [Original AGMARKNET export](https://www.data.gov.in/files/ogd20/ogdpv2dms/s3fs-public/Date-Wise-Prices-all-Commodity.xml) · [Government Open Data License – India](https://www.data.gov.in/sites/default/files/NDSAP_OpenDataLicense.pdf)

## Design and submission

The original agricultural illustrations show farmers with a sack of pulses, a basket of vegetables and maize. Shared styles and large labelled controls keep the voice, manual and result steps visually consistent. Design research used the MIT-licensed AI Design Skills repository, GOV.UK form guidance and WCAG 2.2. No repository scripts were executed. The Manrope, Fraunces, and Noto Sans Telugu font notices are in `licenses/`. [AI Design Skills](https://github.com/kiarashmoazzez/ai-design-skills) · [MIT license](https://raw.githubusercontent.com/kiarashmoazzez/ai-design-skills/main/LICENSE) · [GOV.UK text input](https://design-system.service.gov.uk/components/text-input/) · [WCAG 2.2](https://www.w3.org/TR/WCAG22/)

For an approved public deployment, build from the root Dockerfile, bind to `0.0.0.0`, and use the host’s `PORT` or 4173. The health endpoint is `/health`. Configure the optional government key as a hosting secret. The hackathon submission needs both a public repository and a verified hosted URL. [Refinement report](docs/PRODUCT_REFINEMENT_REPORT.md) · [Validation report](docs/PRODUCT_VALIDATION_REPORT.md)
