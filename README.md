# Awaaz Kisan

A mobile-first mandi price comparison prototype for the Scaler × Wispr Flow hackathon. Describe a sale in Telugu or English, confirm the details, and compare your local trader’s offer with estimated proceeds at comparable mandis after costs.

## Start the app

**With Docker**

```sh
docker compose up --build
```

**With Node.js 22 or newer**

```sh
npm start
npm test
```

Open [http://127.0.0.1:4173](http://127.0.0.1:4173). No installation of application dependencies or API credential is needed. The first Docker build downloads the official Node base image. Compose publishes only to localhost. Set `AWAAZ_PORT` to change the host port.

## Two-minute walkthrough

1. Choose **Use example**. To try real dictation, focus the text box and speak using the installed Wispr Flow shortcut, mobile keyboard, or Android Flow bubble. Typing and pasting work in the same field. For Telugu dictation, select the language in Wispr Flow when available on your device.
2. Choose **Check details**. Confirm the crop, market area, quantity, price and units. The parser works with supported crop and location names, numeric prices, and units. If details are absent or ambiguous, fill them in on the form.
3. Choose **Confirm and compare**. The fictional Warangal example uses a 500 kg lot. The local offer is ₹9,000. Enumamula’s example gross is ₹12,000 and its example costs are ₹900, leaving an estimated ₹11,100.
4. Enter a new local offer of **₹24/kg** and choose **Update offer**. The local take-home becomes ₹12,000 and Enumamula now shows ₹900 less than the local offer. Open **Price and costs** to try another transport or selling cost.
5. Start a new comparison and choose **Try government data**. With no key this opens the archive. Confirm the Hyderabad tomato sale, choose **Deshi / FAQ**, and enter your own costs for a mandi. The archive report date is **18 October 2023**. With a government key, the button opens the government feed and the available varieties and report dates may differ. Switch to Telugu at any step and try **Listen to results**. Audio uses a matching voice installed or exposed by the browser. The written comparison stays available when a voice is missing or playback fails.

Wispr Flow is a separate app. This site receives only the text placed in the field and never asks for microphone access. Dictation, manual corrections, and calculations happen in the browser. The price request sends only the selected crop and market area to the app server. [Wispr Flow setup guide](https://docs.wisprflow.ai/articles/3152211871-setup-guide)

## Prices and calculations

- The covered market areas are Warangal and Hyderabad in Telangana, and Madanapalle in Andhra Pradesh. Supported crops are tomato, onion, and green chilli. Market areas use a small set of named reporting districts. The prototype does not calculate road distances.
- Without a key, applicable comparisons use the bundled government snapshot. Its **16 source records** come from the Directorate of Marketing and Inspection’s AGMARKNET export dated **18 October 2023**. The snapshot preserves source values and only changes field names. It covers tomato, onion, and green chilli rows in the selected districts where records exist. Reported market names are retained, with Telugu transliterations for known entries. Attribution and the original export’s SHA-256 are in the dataset file. The extraction script can reproduce it from the original XML.
- If no archive rows cover the selected area and crop, the app labels the prices and costs as fictional. The guided Warangal example also uses fictional prices. Neither serves as a current quote.
- Configure `DATA_GOV_IN_API_KEY` as a server environment variable to request the government feed. With Compose, this can come from a local ignored `.env` file. The app dates the returned reports and falls back to the historical snapshot or the labelled fictional scenario if the feed fails. A successful feed with no comparable records shows a no-results message. The key stays on the server.
- Government rows are grouped by exact crop, variety, grade, and report date. The app uses the newest available report date for each group and asks the farmer to select a matching group. Unknown varieties and grades, conflicting duplicate rows and invalid prices are excluded. The displayed modal price is in rupees per quintal.
- **Local take-home** = quantity × the confirmed offer per unit − the confirmed local costs.
- **Mandi take-home** = quantity in quintals × reported modal price − total round-trip transport − total selling costs. Both costs must be entered before an official estimate is shown. **Difference** = mandi take-home − local take-home. Gross is rounded once to the nearest paise. A negative result remains visible.
- These are estimates. Check the current rate, sale terms and costs with the mandi before travelling.

Sources and reuse terms: [Government price catalog](https://data.gov.in/catalog/current-daily-price-various-commodities-various-markets-mandi) · [Original AGMARKNET XML export](https://www.data.gov.in/files/ogd20/ogdpv2dms/s3fs-public/Date-Wise-Prices-all-Commodity.xml) · [Government Open Data License – India](https://www.data.gov.in/sites/default/files/NDSAP_OpenDataLicense.pdf)

## Verification and submission

- **16 automated tests passed** on Node.js 24.14.0. The suite covers novel Telugu and English transcripts, ambiguous inputs, unit conversion, paise rounding, costs and revised offers, price grouping, official response handling, retries and HTTP routes.
- **Browser checks passed** at 1,440 px desktop and 390 px and 320 px phone widths. Checks covered the guided and novel flows, validation and keyboard focus, switching historical and fictional data, official cost entry, offer revision, and the Telugu audio fallback in the test browser. Physical phone dictation and audible Telugu playback still need a device with a working language setup.
- **Government access verified** by downloading the official XML export over HTTPS. The keyless API request returned HTTP 400. A credentialed check returned HTTP 200 and the app received matching official Hyderabad and Madanapalle tomato reports dated 28 November 2026. The app also correctly showed no comparable Warangal onion rows from that request.
- **Docker Compose** YAML parsed successfully. The host had no Docker runtime, so image build and container startup still need verification. The same app and HTTP routes started successfully through Node.js.
- **Public submission** requires an approved public Git repository and a Docker-capable host. Build from the root `Dockerfile`, bind to `0.0.0.0`, use the platform’s `PORT` or the default 4173, and use `/health` for the health check. The historical and fictional demo paths require no hosting secrets. Add the optional government API key using the host’s secret settings. Submit both verified public URLs.

## Design and assets

Design research drew on Kiarash Moazzez’s [AI Design Skills](https://github.com/kiarashmoazzez/ai-design-skills) and its [MIT license](https://raw.githubusercontent.com/kiarashmoazzez/ai-design-skills/main/LICENSE), the open-source [GOV.UK Design System input guidance](https://design-system.service.gov.uk/components/text-input/) and [WCAG 2.2](https://www.w3.org/TR/WCAG22/). The team’s interface uses original code and artwork. No external design scripts were installed or run. The farmers, farmland and sale clipboard are original static 3D illustrations. The foreground shows a sack of pulses spilling beside a basket of vegetables and maize. The layout applies the design-token and usability-audit guidance through shared colors and spacing, short action labels, visible keyboard focus, and large tap targets. Manrope, Fraunces and Noto Sans Telugu are self-hosted, with their SIL Open Font License notices in `licenses/`.
