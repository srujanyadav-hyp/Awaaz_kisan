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

1. Tap **Speak**. Use your phone keyboard mic or the shortcut from the installed Wispr Flow app. You can type or paste in the same field. Tap **Choose crop** to start by hand.
2. Tap **Check details**. Tap a picture tile to correct your crop, place, weight or offer. Corrections stay in the sale when you go back. Check **Local costs** if you pay any.
3. Tap **Compare prices**. For government data, choose the matching variety and grade, then one mandi. Use **Add costs** for the trip and sale fees. View the two amounts side by side or tap **Listen**.
4. Use **New offer** to compare an updated trader price. Change the selected mandi to compare a different market.
5. On the first screen, **Try a fictional example** opens a 500 kg Warangal example. Enumamula gives an example take-home of ₹11,100 against ₹9,000 locally. If government prices are unavailable, matching old reports and fictional prices are separate choices.

Wispr Flow is a separate app. This site receives only the text placed in the field and never asks for microphone access. Dictation, manual corrections, and calculations happen in the browser. The price request sends the selected crop, market area and requested data source to the app server. [Wispr Flow setup guide](https://docs.wisprflow.ai/articles/3152211871-setup-guide)

## Prices and calculations

- The covered market areas are Warangal and Hyderabad in Telangana, and Madanapalle in Andhra Pradesh. Supported crops are tomato, onion, and green chilli. Market areas use a small set of named reporting districts. The prototype does not calculate road distances.
- If a matching historical report exists, choose **Try an old government report** to open the bundled snapshot. Its **16 source records** come from the Directorate of Marketing and Inspection’s AGMARKNET export dated **18 October 2023**. The snapshot preserves source values and only changes field names. It covers tomato, onion, and green chilli rows in the selected districts where records exist. Reported market names are retained, with Telugu transliterations for known entries. Attribution and the original export’s SHA-256 are in the dataset file. The extraction script can reproduce it from the original XML.
- The app shows fictional prices only through an explicit example action. If a real request returns no comparable current rows, the app displays a no-price message.
- Configure `DATA_GOV_IN_API_KEY` as a server environment variable to request the government feed. With Compose, this can come from a local ignored `.env` file. The app dates the returned reports. If the feed is unavailable or returns no matching prices, it shows a no-results message and offers a matching archive when available. The key stays on the server.
- Government rows are grouped by exact crop, variety, grade, and report date. The app uses the newest available report date for each group and asks the farmer to select a matching group. Unknown varieties and grades, conflicting duplicate rows and invalid prices are excluded. The displayed modal price is in rupees per quintal.
- **Local take-home** = quantity × the confirmed offer per unit − the confirmed local costs.
- **Mandi take-home** = quantity in quintals × reported modal price − total round-trip transport − total selling costs. Both costs must be entered before an official estimate is shown. **Difference** = mandi take-home − local take-home. Gross is rounded once to the nearest paise. A negative result remains visible.
- These are estimates. Check the current rate, sale terms and costs with the mandi before travelling.

Sources and reuse terms: [Government price catalog](https://data.gov.in/catalog/current-daily-price-various-commodities-various-markets-mandi) · [Original AGMARKNET XML export](https://www.data.gov.in/files/ogd20/ogdpv2dms/s3fs-public/Date-Wise-Prices-all-Commodity.xml) · [Government Open Data License – India](https://www.data.gov.in/sites/default/files/NDSAP_OpenDataLicense.pdf)

## Verification and submission

- **17 automated tests passed** on Node.js 24.14.0. The suite covers novel Telugu and English transcripts, ambiguous inputs, unit conversion, paise rounding, costs and revised offers, price grouping, official response handling, retries and HTTP routes.
- **Browser checks passed** at 1,440 px desktop and 390 px and 320 px phone widths. Checks covered the guided and novel flows, validation and keyboard focus, switching historical and fictional data, official cost entry, offer revision, and the Telugu audio fallback in the test browser. Physical phone dictation and audible Telugu playback still need a device with a working language setup.
- **Government access verified** by downloading the official XML export over HTTPS. The keyless API request returned HTTP 400. A credentialed check returned HTTP 200 and the app received matching official Hyderabad and Madanapalle tomato reports dated 28 November 2026. The app also correctly showed no comparable Warangal onion rows from that request.
- **Docker Compose** YAML parsed successfully. The host had no Docker runtime, so image build and container startup still need verification. The same app and HTTP routes started successfully through Node.js.
- **Public submission** requires an approved public Git repository and a Docker-capable host. Build from the root `Dockerfile`, bind to `0.0.0.0`, use the platform’s `PORT` or the default 4173, and use `/health` for the health check. The historical and fictional demo paths require no hosting secrets. Add the optional government API key using the host’s secret settings. Submit both verified public URLs.

## Design and assets

Design research drew on Kiarash Moazzez’s [AI Design Skills](https://github.com/kiarashmoazzez/ai-design-skills) and its [MIT license](https://raw.githubusercontent.com/kiarashmoazzez/ai-design-skills/main/LICENSE), the open-source [GOV.UK Design System input guidance](https://design-system.service.gov.uk/components/text-input/) and [WCAG 2.2](https://www.w3.org/TR/WCAG22/). The team’s interface uses original code and artwork. No external design scripts were installed or run. The farmers, farmland and sale clipboard are original static 3D illustrations. The foreground shows a sack of pulses spilling beside a basket of vegetables and maize. The layout applies the design-token and usability-audit guidance through shared colors and spacing, short action labels, visible keyboard focus, and large tap targets. Manrope, Fraunces and Noto Sans Telugu are self-hosted, with their SIL Open Font License notices in `licenses/`.
