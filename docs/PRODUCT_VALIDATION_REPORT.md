# Awaaz Kisan validation

**READY AFTER IDENTIFIED FIXES**

Validation ran on 28 November 2026. The local app, its supported browser journeys, and its no-key behavior were verified. The final submission still needs a container smoke test, genuine dictation and supported audio on a device, and a public deployment check.

## Automated and environment checks

| Executed check | Expected | Actual |
| --- | --- | --- |
| `npm ci --ignore-scripts --offline --no-audit --no-fund` on Node 24.14.0 | Clean installation from the lockfile | Passed. No package dependencies required. |
| `npm test` | Passing parser, calculation, data, and HTTP tests | 24 passed, 0 failed, 0 skipped. 15 domain tests and 9 data/HTTP tests. |
| `node --check` for every `.mjs` and `git diff --check` | Valid syntax and clean diff whitespace | Passed. This is native JavaScript served directly. The project has no separate transpile, type-check or lint command. |
| Local Node startup and HTTP checks | App and health reachable with no API key, correct routes and source responses | Passed on loopback port 4173. `/health` returned `{"ok":true}`. The `/api/status` endpoint reported the government feed unconfigured. The suite requested the app, assets, health, invalid inputs and explicit fictional prices. |
| Parse `compose.yaml` and inspect the Dockerfile | Host port resolves to container port 4173, the app binds to all container interfaces, and an empty key is valid | YAML parsed. Found `127.0.0.1:${AWAAZ_PORT:-4173}:4173`, `HOST=0.0.0.0`, and a health probe. |
| `docker build -t awaaz-kisan:validation .` and `docker compose up --build` | Image builds and the running container responds from the host | Both commands stopped at `docker: command not found`. Docker and Podman commands were unavailable. Container build, startup, health and host reachability remain unverified. |
| Review tracked files and credential handling | Credential is server-side and absent from the repository | No tracked `.env` or unexpected long hex token in tracked text. Tests also checked that the simulated API credential stays out of normalized responses. |

The parser tests cover price-only and weight-only intents, unfamiliar English and Telugu inputs, bounded mixed inputs, Telugu digits, kg/quintal/tonne conversions, both price units, variable word order and directed multi-field corrections. They also cover unknown, conflicting, missing, negative, unsupported and out-of-range inputs. Data tests cover dates, incompatible classifications, network failures, invalid rows, malformed reports, pagination, duplicate handling and expiry. Calculation checks cover missing costs, confirmed zero costs, exact equality, loss, decimal price, conversion and paise rounding.

## Browser journeys

| Journey | Expected | Observed |
| --- | --- | --- |
| Discover with crop and place | Find prices without weight or offer | Passed with a novel English tomato query. A no-key response showed recovery only. Explicitly opening the old government report displayed three dated rows. Adding five quintals through the shared text field displayed gross estimates of ₹5,800, ₹4,500 and ₹5,000. |
| Compare a complete sale | See both take-home amounts after all costs | Passed with the explicit fictional example. Punganur had no comparison delta until expenses were confirmed. Applying the local, round-trip and selling costs produced ₹4,000 locally, ₹6,300 at the mandi and a ₹2,300 difference. |
| Change the local offer | Retain mandi costs and recalculate the comparison | Passed. A dictated-text revision to ₹13/kg produced a ₹6,500 local estimate and a ₹200 lower mandi estimate. |
| Switch markets | Preserve each market’s expenses | Passed. Madanapalle used its own ₹600 transport and ₹200 selling costs and showed ₹5,200. Returning to Punganur restored ₹6,300 with its earlier costs. |
| Go back and correct weight | Preserve other sale fields and withhold stale estimates | Passed. The ₹13 offer and selected mandi persisted. Changing weight from 500 to 700 kg retained visible expense inputs and withheld the difference until both sides were reconfirmed. The resulting comparison showed ₹200 more at the mandi. |
| Complete the Telugu flow | Read and operate the core journey in Telugu | Passed in the browser using Telugu strings, localized controls and a Telugu expense phrase entered into the dictation field. The comparison showed ₹4,000, ₹6,300 and ₹2,300 with Telugu labels. |
| Handle unavailable government data | Offer recovery and require explicit choice of example data | Passed. Price discovery without a key showed the unavailable state. No fictional row appeared until requested. The dated archive and fictional option led to visibly separate results. |
| Handle unavailable Telugu speech synthesis | Explain the issue and preserve text results | Passed in the test browser. **Listen** showed the Telugu no-voice message and the readable comparison remained in place. |
| Handle loading, incomplete classifications, and scope changes | Show status, keep incomplete rows reference-only, and clear irrelevant results | Passed against a controlled loopback fixture. The delayed response showed loading. The same-day label was displayed, and only the fully classified row had a Compare action. Changing crop cleared the former results. |

## Calculation evidence

The following is a **fictional** 500 kg tomato scenario. The local offer is ₹8/kg and local expenses are explicitly zero, so the local take-home is ₹4,000.

| Mandi | Rate | Gross | Round-trip + other selling costs | Take-home |
| --- | ---: | ---: | ---: | ---: |
| Madanapalle | ₹12/kg | ₹6,000 | ₹600 + ₹200 | ₹5,200 |
| Punganur | ₹15/kg | ₹7,500 | ₹1,000 + ₹200 | ₹6,300 |
| Palamaner | ₹17/kg | ₹8,500 | ₹2,500 + ₹200 | ₹5,800 |

All three lines passed the automated exact-value fixture. The browser independently verified Punganur, Madanapalle and the offer revision. Punganur had the highest estimated take-home in this scenario. At the revised ₹13/kg local rate, the local side was ₹6,500 and Punganur was ₹200 lower. These figures exercise the calculations and carry no claim about actual wholesale rates.

## Government provenance

- The public API endpoint returned HTTP 400 without a key. A prior credentialed check for this project returned HTTP 200 and matching Hyderabad and Madanapalle tomato records with a reporting date of 28 November 2026. This refinement run used a clean no-key startup and controlled fixtures for the configured-feed cases. A fresh credentialed check on the final deployment remains pending.
- The bundled official extract contains 16 records dated **18 October 2023**. Regenerating it from the downloaded original XML produced a byte-for-byte match. The XML SHA-256 was `0df451235fe6f11c517947daea136254c937a20703425f377ca69310dbc2cb06`. The actual archive was opened in the app and displayed the original date and unit.
- Controlled tests covered today’s date treatment, older reports, timestamps and cached fallback after failure. Synthetic records were used only in test runs. Government and example responses remain distinct. [Official government catalog](https://data.gov.in/catalog/current-daily-price-various-commodities-various-markets-mandi) · [Official report resource](https://data.gov.in/resource/current-daily-price-various-commodities-various-markets-mandi) · [Original XML](https://www.data.gov.in/files/ogd20/ogdpv2dms/s3fs-public/Date-Wise-Prices-all-Commodity.xml)

## Visual and accessibility checks

The rendered comparison was checked in English and Telugu at 360, 390, 768 and 1440 CSS pixels. Each viewport showed both amounts without horizontal overflow. A 360 px stress case used `999 tonnes` and an offer of `₹1000000 per kg`. The amounts used the stacked layout and the document width stayed at 360 px. The accompanying evidence includes 360 px English large totals, 390 px Telugu comparison, and 768 px and 1440 px English discovery.

Keyboard Enter on **Speak** focused the editable field. The checked forms use named controls, field error relationships and a visible focus ring. Loading and result-change regions have status semantics. Main controls use a minimum 44 px target, and styles contain no animation or motion transitions. Calculated contrast for sampled color tokens was at least 6.41:1 for body text, 5.45:1 for focus against the canvas, and 3.84:1 for control borders against paper. A screen-reader speech walkthrough and native phone keyboard interaction remain unexecuted. Accessibility verification was limited to the sampled states.

## Remaining release checks

| Priority | Finding or open verification |
| --- | --- |
| P0 | No critical issue reproduced in the exercised local workflows. The public submission remains gated by the outstanding deployment and runtime verification. |
| P1 | Run the container build and Compose startup on a Docker-capable host. Verify direct navigation to the app and `/health`, no-secret startup, unavailable government data, and the explicit fictional comparison. Verify public HTTPS routes and a credentialed government lookup after a deployment is authorized. |
| P1 | Run genuine Wispr Flow dictation with a microphone and supported device configuration. The browser verified the editable handoff and resulting text behavior. Native recognition of English, Telugu, crop names, place names and units is pending. |
| P2 | Verify audible Telugu and English results, stop playback, native phone keyboard behavior and screen-reader announcements on the intended device. The incompatible-voice fallback passed. |
| P2 | Crop, area and language-pattern coverage are bounded. Independent inputs outside the supported scope may require manual entry or a different reporting area. |
| P3 | The English compact weight label uses the singular unit name in the 999-tonne stress case. |

### Exact device checks

1. Install and enable Wispr Flow and choose the relevant language. Open Awaaz Kisan, tap **Speak**, then start the native shortcut or keyboard. Say “What price are tomatoes fetching near Madanapalle?” in English. Verify Wispr inserts real text and only crop and place are needed to proceed.
2. Switch to Telugu in the site and in the device’s dictation settings as applicable. Say “నేను మదనపల్లెలో ఐదు క్వింటాళ్ల టమాటా అమ్మాలి. స్థానిక వ్యాపారి కిలోకు ఎనిమిది రూపాయలు ఇస్తున్నారు.” On **Check details**, review tomato, Madanapalle, 5 quintals and ₹8/kg. Correct a mistranscription with a tile if needed.
3. Explicitly choose fictional prices and select Punganur. In **Speak a change**, use native dictation to say “Local selling costs are zero rupees. Transport to Punganur is one thousand rupees. Other expenses are two hundred rupees.” Review and apply. Expect ₹6,300 versus ₹4,000. Dictate “The trader now offers thirteen rupees per kilogram” and expect ₹200 less at the mandi.
4. With matching Telugu and English voices enabled, press **Listen** before and after revising the offer. Confirm the voiced market, currency and updated cost comparison match the screen, and **Stop** works. With Telugu unavailable, confirm the readable fallback. Tab or use VoiceOver/TalkBack through Speak, confirmation, market selection, costs and results, and check that state updates and errors are announced. [Wispr Flow dictation guide](https://docs.wisprflow.ai/articles/6409258247-starting-your-first-dictation)

## Earlier guided voice checks

- The follow-up suite passed 31 tests on Node.js 24.14.0. It covers the English fictional comparison, a Telugu official archive comparison, spoken offer revision, expense confirmation, changing markets, a stale lookup after reset, crop expansion, and speech sequencing and permission failure.
- Chrome rendering at 390 px and 1440 px passed with simulated browser recognition and narration events. The microphone path displayed no input field. After the initial click, simulated English answers completed the ₹6,300 versus ₹4,000 comparison and revised the offer to ₹13/kg. Switching to Telugu selected the Telugu narration locale and the newly calculated ₹6,500 local result. The stop command ended the test listening session. Simulated external dictation paste advanced without a submit click and retrieved a dated official potato report.
- The real Chrome environment exposed speech recognition and synthesis on localhost, and its document policy allowed microphone access. The browser automation checked behavior through its speech-event interfaces. Live microphone transcription, audible Telugu playback and native Wispr Flow insertion remain device checks.
- The expanded original AGMARKNET extract was regenerated from the same source XML and checked byte for byte. It contains 37 dated records across 11 commodities. The app recognizes 15 commodities, including some that have no records in this particular archive. The two source categories remain explicitly distinguished.
- For a native hands-free check, open the app on localhost or HTTPS, start the guide, grant permission, and answer aloud using the practice script in the README. Verify the microphone status alternates between reading and listening, the estimate updates, and saying “stop” disables capture. Repeat in Telugu and try **Use Wispr Flow** with its external shortcut. Deployment and container status remain as previously documented.

## Nearby live prices and practice separation

The nearby release was verified on 28 November 2026. The browser keeps device or town coordinates and sends only crop and state selections to the server. The app defaults to 100 km and accepts 50 km or 100 km through speech and optional buttons. Search orders matched reports by reported rate. Each result retains its report date, variety, grade and approximate straight-line distance.

The live credentialed check found six mapped tomato reports within 100 km of Madanapalle, including ₹3,200/quintal at Madanapalli APMC on 28 November. The Hyderabad onion check returned three reports dated 28 November, with straight-line distances of roughly 5–11 km from the named city point. The Warangal paddy check had no matched reports. Live flows did not substitute example or archive rates.

The location import kept 1,204 mandi points across seven states. It rejects points shared by different market names and uses three verified GHMC directory pins at named Hyderabad market sites. Published points have gaps and distances are approximate. The source archive checksum is `2b42bc6a1cb43b52fab3f94a72acfbcdf05a629879938e28419a3afe95488033`. [Bhuvan mandi release and reuse notice](https://github.com/ramSeraph/indian_facilities/releases/tag/agriculture) · [GHMC Bhuvan directory](https://bhuvan-app3.nrsc.gov.in/meal_center/files/GHMC_Annapurna_List.pdf) · [Official price resource](https://data.gov.in/resource/current-daily-price-various-commodities-various-markets-mandi)


All 38 automated tests passed. Chrome checks used simulated location permission and speech events with the real price server. The denied path asked for a town first, the granted path went straight to crop, the 50 km spoken filter updated the results, and the practice tour opened without requesting location. Real GPS and microphone recognition on a phone remain device checks.

## National crop and place search

The AGMARKNET master retrieved on **28 November 2026** contained **609 distinct commodity IDs**. The guide recognizes those entries. **568** have a quintal price unit in the master and use the existing weight-based comparison. The other 41 entries are recognized and receive a unit-specific explanation. The supplied master contained zero Telugu-script labels. The app provides curated Telugu names for **93** commodities and explicit aliases for common Romanized names, with separate identities for raw and processed produce. [AGMARKNET master](https://api.agmarknet.gov.in/v1/commodities?page_size=500) · [Telangana crop glossary](https://des.telangana.gov.in/publications/Agricultural_at_glance_2015-16.pdf)

The place index compiled **549,860** current populated or administrative places from GeoNames and kept alternate place names. The mandi index now has **2,699** locations across **34** states and union territories from the Bhuvan extract after removing conflicting points. The app asks for the district or state for ambiguous names and uses town points for approximate distances. The two import datasets were checked by SHA-256. GeoNames India archive: `b6c670d896abe85fa2ad1b4f0b0042593d12a6a8263d099859f7d5a482861f99`. AGMARKNET master: `2b029bf2390319aa5d573e8b85555df574c16cae19a267fc4d1b2514e9a52b07`. [GeoNames India](https://download.geonames.org/export/dump/IN.zip) · [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) · [Bhuvan mandi extract](https://github.com/ramSeraph/indian_facilities/releases/tag/agriculture)

Live checks on 28 November found 1 mapped onion report near Lasalgaon, 2 wheat reports near Lucknow, 2 potato reports near Kolkata, and 4 carrot reports near Hyderabad. Agartala turmeric and Amritsar wheat had no mapped reports in the checked radius. Headless Chrome with simulated dictation verified the duplicate-place prompt, Lucknow results, and recognition of `పసుపు` in the English interface followed by the named no-report message for Agartala. Reading aloud and microphone quality still depend on the user’s device.

The full automated suite passed 42 tests. The Dockerfile includes the place index and server module. Its container build was not executed because Docker is unavailable in the test environment.

## Telugu dictation handoff

The guide accepts English and Telugu transcript text. An unsupported script leaves the current question and confirmed details in place. Tamil-script text receives a language-specific recovery message. Tests cover natural Telugu place sentences, quantity and price units, confirmations and selling costs. On 28 November 2026, a Telugu transcript for Hyderabad and carrots produced the expected 16 kg and ₹19/kg offer and returned four official nearby carrot reports. All 45 tests passed. This verifies the website after it receives transcript text. The native Wispr Flow language picker and live acoustic dictation were not verified. [Wispr Flow language troubleshooting](https://docs.wisprflow.ai/articles/5899191431-flow-is-transcribing-in-the-wrong-language)

## Earlier browser microphone experiment

The site’s English/Telugu control selects the browser speech-recognition locale and the matching read-aloud voice. An automated guide test switched from external dictation to Telugu browser recognition, accepted a Telugu crop answer, then switched back to English and retained the same place and crop. A stopped microphone stayed stopped when the display language changed. A second test checked the unsupported-language recovery. All 47 tests passed. Live recognition depends on the device and browser. Wispr Flow’s external language preference is controlled by its app. [Wispr Flow language documentation](https://docs.wisprflow.ai/articles/3191899797-use-flow-with-multiple-languages) · [Browser recognition language](https://developer.mozilla.org/en-US/docs/Web/API/SpeechRecognition/lang)


## Wispr Flow-only hackathon path

The live guide opens a focused Wispr Flow answer field, and the HTTP Permissions-Policy blocks the website’s microphone. A guided integration test injected pasted, replaced and inserted text through the answer field, switched from Telugu narration to English while preserving Hyderabad and the selected crop, and completed a ₹5,200 versus ₹4,000 comparison. Read-aloud uses speech synthesis and keeps a text fallback when a matching voice is unavailable. All 44 current tests passed. The insertion test simulates Wispr Flow’s text handoff and does not verify live device transcription.
