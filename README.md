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

## Use the voice guide

1. Choose **Start voice guide** and allow the browser microphone. The app reads one question aloud, then listens. Answer in Telugu or English. Say “Telugu” or “English” to switch.
2. Say a crop and place, such as “I have five quintals of potatoes near Hyderabad.” The guide asks for missing details and reads the lookup back. Say “yes” to hear the matching mandi reports.
3. Say a mandi name or option number. Confirm the variety and grade, then answer the questions about weight, offer and costs. Say “skip” if you lack a trader offer or “zero” for an expense you do not pay.
4. Hear the estimated take-home amounts. Say “change offer”, name another mandi, “all prices”, “repeat”, or “stop”. Stop turns off the browser microphone. Use **Resume microphone** if you want to continue.

For a reproducible practice run, start the guide and say “try example”, “Punganur”, “yes”, “zero”, “one thousand rupees”, then “two hundred rupees”. Expect ₹6,300 at the mandi versus ₹4,000 locally. Say “change offer”, “thirteen rupees per kilo”, and “yes”. The local estimate becomes ₹6,500. The example is labelled fictional from price discovery onward.

## Wispr Flow and device support

**Use Wispr Flow** opens the same guide with a focused, single-answer field. Start each answer using the installed Wispr Flow app’s shortcut or keyboard. The guide advances after a paste or keyboard text replacement. If the device inserts the answer another way, press Enter. **Use manual controls** opens the editable sale tiles.

Browser microphone mode runs the browser’s speech recognition and the device’s text-to-speech. Microphone access needs localhost or HTTPS and browser permission. Some browsers use an online speech recognition service. Availability and language support depend on the device and browser. When a matching read-aloud voice is missing, the question stays readable. The app processes the transcript and calculations in the browser. The Awaaz Kisan server receives the selected crop, area and data source for price lookup. [Wispr Flow dictation guide](https://docs.wisprflow.ai/articles/6409258247-starting-your-first-dictation) · [Web Speech API](https://developer.mozilla.org/en-US/docs/Web/API/Web_Speech_API/Using_the_Web_Speech_API)

## Market data and calculations

- The 15 supported crops are tomato, onion, green chilli, potato, brinjal, okra, cabbage, cauliflower, banana, groundnut, maize, paddy, chickpea, green gram and cotton. Coverage depends on the available reports for the crop and selected area. Covered areas are Warangal and Hyderabad in Telangana, and Madanapalle and Punganur in Andhra Pradesh. Results use explicitly listed reporting districts. Distances and transport charges are supplied by the farmer.
- For current government requests, put `DATA_GOV_IN_API_KEY` in the server environment or a locally ignored `.env` file for Compose. The government feed’s report date determines freshness. A recently fetched report can still have an older reporting date. The server can show separately labelled saved government results after a failed request for up to 24 hours after retrieval.
- **Old government report** opens a matching extract from the **18 October 2023** Directorate of Marketing and Inspection export. The 37 original source rows, source attribution, and checksum are bundled. **Fictional prices** require an explicit action and are labelled throughout the journey. Ordinary requests can return an honest no-results state.
- A mandi’s newest row for each classification is grouped with matching crop, variety, grade, and report date. Incomplete classifications are visible as price references. A government modal rate represents the reported prevailing wholesale price. The app shows the source rate in ₹/quintal and its converted rate in ₹/kg.
- **Gross** = farm lot weight × reported mandi rate, rounded once to paise. **Mandi take-home** = gross − round-trip transport − other mandi selling costs. **Local take-home** = lot weight × trader offer − local costs. **Difference** = mandi take-home − local take-home. The app uses integer paise, retains losses, and withholds the final comparison until both sides have complete valid expenses.

These are estimates. Verify the rate and sale terms before travelling. Parsing supports the named crops and areas, common English and Telugu patterns, and a bounded set of mixed and Romanized Telugu phrases. An unrecognized or ambiguous detail can be entered manually. [Government price catalog](https://data.gov.in/catalog/current-daily-price-various-commodities-various-markets-mandi) · [Original AGMARKNET export](https://www.data.gov.in/files/ogd20/ogdpv2dms/s3fs-public/Date-Wise-Prices-all-Commodity.xml) · [Government Open Data License – India](https://www.data.gov.in/sites/default/files/NDSAP_OpenDataLicense.pdf)

## Design and submission

The original agricultural illustrations show farmers with a sack of pulses, a basket of vegetables and maize. Shared styles and large labelled controls keep the voice, manual and result steps visually consistent. Design research used the MIT-licensed AI Design Skills repository, GOV.UK form guidance and WCAG 2.2. No repository scripts were executed. The Manrope, Fraunces, and Noto Sans Telugu font notices are in `licenses/`. [AI Design Skills](https://github.com/kiarashmoazzez/ai-design-skills) · [MIT license](https://raw.githubusercontent.com/kiarashmoazzez/ai-design-skills/main/LICENSE) · [GOV.UK text input](https://design-system.service.gov.uk/components/text-input/) · [WCAG 2.2](https://www.w3.org/TR/WCAG22/)

For an approved public deployment, build from the root Dockerfile, bind to `0.0.0.0`, and use the host’s `PORT` or 4173. The health endpoint is `/health`. Configure the optional government key as a hosting secret. The hackathon submission needs both a public repository and a verified hosted URL. [Refinement report](docs/PRODUCT_REFINEMENT_REPORT.md) · [Validation report](docs/PRODUCT_VALIDATION_REPORT.md)
