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

1. Choose **Start voice guide** and allow location if you want to search from your device. If permission is declined or the position is unavailable, the first question asks for a town or village in India. You can also choose **Enter my town instead**. If several towns share a name, say the district or state.
2. Allow the browser microphone and answer one question at a time in Telugu or English. After location, say the crop and confirm the lookup. Results are ordered by highest reported rate first, with report date, grade and approximate straight-line distance. Say “50 kilometres” or “100 kilometres” to change the range. The default is 100 km.
3. Say a mandi name or option number. Confirm the variety and grade, then answer the questions about weight, offer and costs. Say “skip” if you lack a trader offer or “zero” for an expense you do not pay.
4. Hear the estimated take-home amounts. Say “change offer”, name another mandi, “all prices”, “repeat”, or “stop”. Stop turns off the browser microphone. Use **Resume microphone** if you want to continue.

For a reproducible practice run, open the separate **Practice tour** on the homepage and say “Punganur”, “yes”, “zero”, “one thousand rupees”, then “two hundred rupees”. Expect ₹6,300 at the mandi versus ₹4,000 locally. Say “change offer”, “thirteen rupees per kilo”, and “yes”. The local estimate becomes ₹6,500. The example is labelled fictional from price discovery onward.

## Wispr Flow and device support

**Use Wispr Flow** opens a focused answer field. In Wispr Flow on Mac, open **Settings → General → Languages**, turn off **Auto-detect**, choose the intended dictation language when available, and save. On the website, English and Telugu text both reach the same guided conversation. If an answer comes through in Tamil or another unsupported script, the guide asks for it again at the same step. Use **Use browser mic** with the **తెలుగు** button selected if Telugu is unavailable in your Wispr Flow language picker. **Use manual controls** lets you enter one answer at a time. [Wispr Flow language troubleshooting](https://docs.wisprflow.ai/articles/5899191431-flow-is-transcribing-in-the-wrong-language)

Browser microphone mode runs the browser’s speech recognition and the device’s text-to-speech. Microphone access needs localhost or HTTPS and browser permission. Some browsers use an online speech recognition service. Availability and language support depend on the device and browser. When a matching read-aloud voice is missing, the question stays readable. The app processes transcript, coordinates and distance calculations in the browser. Named place lookup sends the town name to the app server. Live price requests send the crop and states that may have a nearby mapped mandi. Device coordinates stay in the browser. [Wispr Flow dictation guide](https://docs.wisprflow.ai/articles/6409258247-starting-your-first-dictation) · [Web Speech API](https://developer.mozilla.org/en-US/docs/Web/API/Web_Speech_API/Using_the_Web_Speech_API)

## Market data and calculations

- The bundled AGMARKNET master lists **609 commodities**. Weight-based price lookup uses the **568** entries marked per quintal in that catalog. The guide explains when it cannot verify a weight-based unit. The curated vocabulary includes Telugu names or display labels for **93 entries** and common Romanized forms. The same crop aliases work in both interface languages. [AGMARKNET commodity master](https://api.agmarknet.gov.in/v1/commodities?page_size=500) · [Government of Telangana crop glossary, Appendix I](https://des.telangana.gov.in/publications/Agricultural_at_glance_2015-16.pdf)
- The India-wide place index contains **549,860** settlements and administrative places from GeoNames, retrieved **28 November 2026**. It uses published names, alternate names and approximate geographic points. Duplicate town names require clarification. The separate mandi index contains **2,699** locations across **34** states and union territories. Coverage depends on matching coordinate and price reports. [GeoNames India download](https://download.geonames.org/export/dump/IN.zip) · [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)
- For current government requests, put `DATA_GOV_IN_API_KEY` in the server environment or the ignored local `.env`. `npm start` loads the local configuration. The government report date determines freshness. Saved government results can appear with a saved label for up to 24 hours after retrieval if the feed fails.
- The live workflow uses AGMARKNET only. The guide names the requested crop when it finds no government reports in the selected radius. Fictional data is confined to the separate practice tour. The bundled 18 October 2023 archive remains available to automated provenance checks.
- The mandi locations come from the Bhuvan extract attributed to Bhuvan/NRSC and DataMeet, published as CC0 by the extract maintainer. The import removes conflicting shared coordinates and uses three GHMC Bhuvan pins for Hyderabad Rythu Bazar sites. Use the straight-line figures as approximate distances. [Bhuvan mandi extract and reuse notice](https://github.com/ramSeraph/indian_facilities/releases/tag/agriculture) · [GHMC directory](https://bhuvan-app3.nrsc.gov.in/meal_center/files/GHMC_Annapurna_List.pdf)
- Nearby discovery ranks the newest row per mandi and classification by reported rate. Variety, grade and report date remain visible so the farmer can identify a comparable report. Incomplete classifications are visible as price references. A government modal rate represents the reported prevailing wholesale price. The app shows the source rate in ₹/quintal and its converted rate in ₹/kg.
- **Gross** = farm lot weight × reported mandi rate, rounded once to paise. **Mandi take-home** = gross − round-trip transport − other mandi selling costs. **Local take-home** = lot weight × trader offer − local costs. **Difference** = mandi take-home − local take-home. The app uses integer paise, retains losses, and withholds the final comparison until both sides have complete valid expenses.

These are estimates. Verify the rate and sale terms before travelling. Parsing supports the named crops and areas, common English and Telugu patterns, and a bounded set of mixed and Romanized Telugu phrases. An unrecognized or ambiguous detail can be entered manually. [Government price catalog](https://data.gov.in/catalog/current-daily-price-various-commodities-various-markets-mandi) · [Original AGMARKNET export](https://www.data.gov.in/files/ogd20/ogdpv2dms/s3fs-public/Date-Wise-Prices-all-Commodity.xml) · [Government Open Data License – India](https://www.data.gov.in/sites/default/files/NDSAP_OpenDataLicense.pdf)

## Design and submission

The original agricultural illustrations show farmers with a sack of pulses, a basket of vegetables and maize. Shared styles and large labelled controls keep the voice, manual and result steps visually consistent. Design research used the MIT-licensed AI Design Skills repository, GOV.UK form guidance and WCAG 2.2. No repository scripts were executed. The Manrope, Fraunces, and Noto Sans Telugu font notices are in `licenses/`. [AI Design Skills](https://github.com/kiarashmoazzez/ai-design-skills) · [MIT license](https://raw.githubusercontent.com/kiarashmoazzez/ai-design-skills/main/LICENSE) · [GOV.UK text input](https://design-system.service.gov.uk/components/text-input/) · [WCAG 2.2](https://www.w3.org/TR/WCAG22/)

For an approved public deployment, build from the root Dockerfile, bind to `0.0.0.0`, and use the host’s `PORT` or 4173. The health endpoint is `/health`. Configure the optional government key as a hosting secret. The hackathon submission needs both a public repository and a verified hosted URL. [Refinement report](docs/PRODUCT_REFINEMENT_REPORT.md) · [Validation report](docs/PRODUCT_VALIDATION_REPORT.md)
