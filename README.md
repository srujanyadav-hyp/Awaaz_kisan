# Awaaz Kisan

A mobile-first, Telugu and English mandi price comparison prototype for the Scaler × Wispr Flow hackathon. A nearby mandi may report a higher price than a local trader offers, but the trip and selling fees can reduce what the farmer takes home. Awaaz Kisan brings those costs and dated government prices into the same comparison.

**Live prototype** · [awaaz-kisan.vercel.app](https://awaaz-kisan.vercel.app/)

## Technology stack

Node.js serves the HTML, CSS and JavaScript app and its AGMARKNET API proxy. The guide uses Wispr Flow for external dictation and browser speech synthesis for read-aloud. The hosted prototype runs from the project Dockerfile on Vercel in Mumbai.

## Run locally

With Docker running and the Compose plugin installed, run the included `docker-compose.yml` from the project folder.

```sh
docker compose up --build --wait
```

Open [http://127.0.0.1:4173](http://127.0.0.1:4173). Compose publishes the site on your computer’s loopback interface. If port 4173 is busy, run `AWAAZ_PORT=4180 docker compose up --build --wait` and open [http://127.0.0.1:4180](http://127.0.0.1:4180). Stop the application with `docker compose down`. The health endpoint is `/health`.

The app also runs directly on Node.js 22 or newer.

```sh
npm ci
npm test
npm start
```

The app has no external package dependencies. Both startup paths work without an `.env` file. The **Practice tour** uses fictional prices and works without a government key. For live government lookup, set the optional server-side `DATA_GOV_IN_API_KEY` in your shell or in a private local `.env` based on [the example](.env.example). Keep `.env` private.

## Use the voice guide

1. Select **English** or **తెలుగు** on the website and click **Start price guide**. Choose **Type instead** to use your keyboard. To dictate with Wispr Flow, open its **Settings → General → Languages** on Mac, turn off Auto-detect, select Telugu or English, and click **Save and close**.
2. Allow location if you want a search from your device. If location is unavailable or declined, enter your town or village. If places share a name, give the district or state as well.
3. Submit typed answers with Enter or **Answer**. Confirm the crop and place, along with any weight or offer already captured. Results group reports by variety, grade and date, with the highest rate first within each group. Enter “50 kilometres” or “100 kilometres” to change the default 100 km range.
4. On **Choose a mandi to compare**, enter a mandi name or its option number. Confirm the variety and grade, then answer about weight, offer and costs. Enter “skip” if you lack a trader offer or “zero” for an expense you do not pay. Enter “change offer” to revise the comparison, “stop” to pause read-aloud or “repeat” to resume it.

The **Practice tour** follows the same questions using a fictional example. Choose **Type instead** for keyboard entry or use Wispr Flow. Enter “Madanapalle”, “tomato”, then “yes”. Choose “option two” for Punganur and confirm the variety and grade with “yes”. Then enter “500 kilos”, “8 rupees per kilo”, “zero”, “one thousand rupees” and “two hundred rupees”. The fictional estimate is ₹6,300 at the mandi and ₹4,000 locally.

## Wispr Flow and device support

Wispr Flow inserts dictation into the focused **Ready for your answer** area and complete answers advance automatically. Tap that area to bring up the Flow keyboard on a phone. Use **Type instead** to open the text field and submit with Enter or **Answer**. The website blocks browser microphone access and uses speech synthesis for read-aloud output. [Wispr Flow dictation guide](https://docs.wisprflow.ai/articles/6409258247-starting-your-first-dictation) · [Wispr Flow language settings](https://docs.wisprflow.ai/articles/3191899797-use-flow-with-multiple-languages)

Transcript interpretation and distance calculation happen in the browser. Named place lookup sends the town name to the app server. Live price requests send the crop and states that may have a nearby mapped mandi. Device coordinates stay in the browser.

Place lookup handles known GeoNames aliases, spacing variants and common district/state word orders. It checks the supplied district and state together. For a close spelling match, the guide asks you to confirm the displayed place or say its option number before it continues. Spelling suggestions cover one insertion, deletion, substitution or neighboring-letter swap in Latin spellings. Local-script names use indexed aliases. To rebuild the suggestion index after updating the packaged GeoNames data, run `python3 scripts/extract_place_search_keys.py data`. [GeoNames gazetteer and license](https://download.geonames.org/export/dump/readme.txt) · [Unicode normalization](https://www.unicode.org/reports/tr15/) · [Spelling-error research](https://dl.acm.org/doi/10.1145/363958.363994)

## Market data and calculations

- The bundled AGMARKNET master lists **609 commodities**. Weight-based price lookup uses the **568** entries marked per quintal in that catalog. The guide explains when it cannot verify a weight-based unit. The curated vocabulary includes Telugu names or display labels for **93 entries** and common Romanized forms. The same crop aliases work in both interface languages. [AGMARKNET commodity master](https://api.agmarknet.gov.in/v1/commodities?page_size=500) · [Government of Telangana crop glossary, Appendix I](https://des.telangana.gov.in/publications/Agricultural_at_glance_2015-16.pdf)
- The India-wide place index contains **549,860** settlements and administrative places from GeoNames, retrieved **28 November 2026**. It uses published names, alternate names and approximate geographic points. Duplicate town names require clarification. The separate mandi index contains **2,702** locations across **34** states and union territories. Coverage depends on matching coordinate and price reports. [GeoNames India download](https://download.geonames.org/export/dump/IN.zip) · [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)
- For current government requests, put `DATA_GOV_IN_API_KEY` in the server environment or the ignored local `.env`. `npm start` loads the local configuration. Each confirmed search queries AGMARKNET again and shows the price check time in IST. The mandi's report date stays separate. Changing the radius filters the same search results. Saved government results can appear with their original retrieval time for up to 24 hours if the feed fails.
- The live workflow uses AGMARKNET only. The guide names the requested crop when it finds no government reports in the selected radius. Fictional data is confined to the separate practice tour. The bundled 18 October 2023 archive remains available to automated provenance checks.
- The guide matches the **4,175** AGMARKNET market registrations retrieved **29 November 2026** against mapped locations before crop lookup. A mandi can be registered and mapped even when the current feed has no price for the selected crop. [AGMARKNET market directory](https://api.agmarknet.gov.in/v1/market-district-state)
- The mandi locations come from the Bhuvan extract attributed to Bhuvan/NRSC and DataMeet, published as CC0 by the extract maintainer. The import removes conflicting shared coordinates and uses three GHMC Bhuvan pins for Hyderabad Rythu Bazar sites. Visakhapatnam, Narasaraopet and Pattikonda use Bhuvan area points for markets named in the Parliament market-yard list. The app marks these locations as approximate market areas. Use the straight-line figures as approximate distances. [Bhuvan mandi extract and reuse notice](https://github.com/ramSeraph/indian_facilities/releases/tag/agriculture) · [GHMC directory](https://bhuvan-app3.nrsc.gov.in/meal_center/files/GHMC_Annapurna_List.pdf) · [Parliament market-yard list](https://sansad.in/getFile/loksabhaquestions/annex/171/AU520.pdf?source=pqals)
- Nearby discovery keeps the newest row per mandi and classification. It groups rates by matching variety, grade and date and shows approximate straight-line distances. Incomplete classifications are visible as price references. A government modal rate represents the reported prevailing wholesale price. The app converts it to ₹/kg and shows the source rate in ₹/quintal in the manual price details where applicable.
- **Gross** = farm lot weight × reported mandi rate, rounded once to paise. **Mandi take-home** = gross − round-trip transport − other mandi selling costs. **Local take-home** = lot weight × trader offer − local costs. **Difference** = mandi take-home − local take-home. The app uses integer paise, retains losses, and withholds the final comparison until both sides have complete valid expenses.

These are estimates. Verify the rate and sale terms before travelling. Parsing supports the named crops and areas, common English and Telugu patterns, and a bounded set of mixed and Romanized Telugu phrases. An unrecognized or ambiguous detail can be entered manually. [Government price catalog](https://data.gov.in/catalog/current-daily-price-various-commodities-various-markets-mandi) · [Original AGMARKNET export](https://www.data.gov.in/files/ogd20/ogdpv2dms/s3fs-public/Date-Wise-Prices-all-Commodity.xml) · [Government Open Data License – India](https://www.data.gov.in/sites/default/files/NDSAP_OpenDataLicense.pdf)

## Design and submission

The original agricultural illustrations show farmers with a sack of pulses, a basket of vegetables and maize. Shared styles and large labelled controls keep the voice, manual and result steps visually consistent. Design research used the MIT-licensed AI Design Skills repository, GOV.UK form guidance and WCAG 2.2. No repository scripts were executed. The Manrope, Fraunces, and Noto Sans Telugu font notices are in `licenses/`. [AI Design Skills](https://github.com/kiarashmoazzez/ai-design-skills) · [MIT license](https://raw.githubusercontent.com/kiarashmoazzez/ai-design-skills/main/LICENSE) · [GOV.UK text input](https://design-system.service.gov.uk/components/text-input/) · [WCAG 2.2](https://www.w3.org/TR/WCAG22/)

For an approved public deployment, the Dockerfile binds to `0.0.0.0` and defaults to port 4173. Configure the optional government key as a runtime hosting secret. [Data attributions](licenses/DATA_SOURCES.md)
