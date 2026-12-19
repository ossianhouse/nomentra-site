# nomentra.app

Static website for Nomentra with plain HTML and a shared stylesheet. No build step and no cookies. Each page uses Cloudflare Web Analytics to count visits without cookies, as described on the privacy page. The homepage video, free tools and Schengen country picker use local JavaScript. Dates, day totals and selected places stay in the browser. Only the UK absence tool offers optional local saving.

| Path | Page |
|---|---|
| `index.html` | Homepage — https://nomentra.app/ |
| `states/index.html` | US states and DC map with Post and Story exports |
| `us-substantial-presence-test-calculator/index.html` | Three-year US federal tax day calculation |
| `us-travel-history/index.html` | US travel history guide and I-94 date check |
| `schengen/index.html` | Map and list of the 29 Schengen countries, linked from the Calculators and guides directory |
| `cyprus-schengen/index.html` | Cyprus membership update and a dated example of travel between Greece and Cyprus |
| `privacy/index.html` | Privacy Policy — https://nomentra.app/privacy |
| `support/index.html` | Support — https://nomentra.app/support |
| `404.html` | Not-found page (served by GitHub Pages) |
| `style.css` | Shared style. Colours are the app's Phase B tokens from `Nomentra/DesignSystem/DesignSystemColorTokens.swift`; type is system serif (New York) for titles and system sans (SF Pro) for text. The homepage's top band is the app's brand ribbon: `homeHero` colours and `RibbonArtwork.swift` geometry at rest (single style) |
| `assets/` | App icon sizes, the sharing image (`og.png`, drawn from `tools/og.html`), five app images (`app-home-ribbon.webp`, `app-tracker-detail.webp`, `app-calendar-month.webp`, `app-country-page.webp`, `app-trip-page.webp`) and Apple's official Download on the App Store badge (`app-store-badge.svg`, unchanged English black SVG) |
| `tools/update-captures.py` | Turns `captures/<slot>.png` into the five app images (786 × 1704 WebP), with a placeholder for any slot that has no capture; `--og` also redraws `og.png`. Needs Pillow; `--og` needs Google Chrome |
| `captures/` | Local only (ignored by Git, so never published): the PNG captures the tool reads |
| `favicon.ico`, `favicon-32.png`, `apple-touch-icon.png` | Icons, made from the app's `AppIcon-Light-1024.png` |
| `CNAME`, `.nojekyll`, `robots.txt` | GitHub Pages custom domain, no Jekyll processing, allow indexing |

## Schengen map and Cyprus article · 18 December 2026

Both pages load `schengen/guide.css` alongside the shared sheet. The map and full list are in the HTML. The optional `schengen/map.js` lets visitors check the 29 members plus Cyprus, Ireland and the UK with the keyboard or pointer. It sends and saves no selections. Member outlines reuse the site's Natural Earth geometry from `calculators/world.js`, with small markers for Liechtenstein and Malta. The Cyprus coast photograph is [Rob Mowe’s image on Pexels](https://www.pexels.com/photo/scenic-twilight-view-of-kouklia-beach-in-cyprus-29022020/), copied unchanged from the app’s licensed catalogue.

Before release, monthly while featured and after a Council announcement, the website editor should recheck the [Council list](https://www.consilium.europa.eu/en/policies/schengen-area/), the [Council decision of 15 December](https://data.consilium.europa.eu/doc/document/ST-17054-2026-INIT/en/pdf), [Cyprus entry requirements](https://www.gov.uk/foreign-travel-advice/cyprus/entry-requirements) and [UK guidance on separate limits](https://www.gov.uk/travel-to-eu-schengen-area). Record the date on both pages. The December decision closed evaluation plans. A separate decision is needed for full membership. Preserve the historical 5–12 December example and review any future effective date separately with the app team.

The [five questions](schengen/index.html#questions) cover New Year, shared days in Spain and France, non-members, return dates and overstays. Keep the first and outside-country answers open on load. The answers use native HTML disclosures. Recheck the [Commission’s calculator guidance](https://home-affairs.ec.europa.eu/policies/schengen/schengen-visas/short-stay-calculator_en) and [EU overstay guidance](https://travel-europe.europa.eu/en/ees/faq) before release. Consequences depend on national rules and individual circumstances.

Run the four checks below. The map check compares all names to the existing calculator and checks the static member shapes and country choices. The date check covers both Saturdays, the year boundary, overlapping visits, day 91 and the first return after 90 consecutive days. Both pages use the Schengen product page and the existing `web_schengen.png`. The website campaign combines all pages, so it cannot attribute a download to a particular guide.

## Sources

- **Home image** (`app-home-ribbon.webp`): the owner's own iPhone screenshot of Home on 1.0.1, supplied on 14 November 2026 to replace the outdated October Home capture; the status bar is painted over with the canvas colour so it matches the other images. It shows the owner's own history, not synthetic data. The previous capture is kept locally as `captures/home-ribbon-2026-10-16.png`.
- **Video** (`assets/nomentra-film.mp4`, poster `assets/nomentra-film-poster.webp`): the owner-accepted Reel 1 of 11 November 2026 (22 s, voice and music), re-encoded without any content change to 720 × 1280 H.264 with `avconvert --preset Preset1280x720`; the poster is its frame at 3.0 s. Owner direction, 14 November 2026: the video sits in the top-middle slot of the first row of phones and plays silently on a loop (`autoplay muted loop playsinline`), with one round sound on/off button on it; a few lines of inline script switch the sound (the site's only script) and leave the video paused for visitors who ask for reduced motion. The frame keeps the size of its neighbours; the 9:16 picture is shown whole with dark bands above and below. First row: Home, video, tracker detail. Second row: calendar, achievements, trip. The Country page image (`app-country-page.webp`) is no longer shown, by the same owner direction ("the least good"); the file is kept. The Home image is referenced with `?v=20261114` so browsers drop their cached copy of the earlier picture.
- **Two promotional videos** (`assets/nomentra-nomad.mp4`, `assets/nomentra-presenter.mp4`, stills `…-poster.webp` = their frames at 1.0 s): owner direction, 28 November 2026 ("post on the website"). The same two films as on Instagram (the digital-nomad film, version 5, and the presenter film), checked against the Instagram posts at six moments each, and re-encoded without any content change to 720 × 1280 with `avconvert --preset Preset1280x720`. They sit under the heading "Nomentra in 20 seconds" between the benefits and the second row of phones; each shows its still until the visitor presses play (`controls`, `preload="none"`), so nothing loads or plays by itself. The caption states that the presenters and narration are AI-generated.
- **Other app images**: captured on 14 October 2026 from app `main` at `7a054ed7` by the mounted capture suite `NomentraTests/Features/Verification/SiteStoreCaptureTests.swift` (`website()`), a 393 × 852 pt window rendered at 3×, light appearance. The data is benchmark persona P04 (Cyprus-based mobile resident, `NomentraTests/Fixtures/FirstScanRealityBenchmark/expected/personas/P04.json`) loaded through the app's DEBUG testing-profile loader and the shipping first-scan path, its 2025 dates moved forward by exactly one year and cut at the capture clock (14 October 2026, 18:00 in Cyprus). Its located photos show the app's own bundled catalogue pictures, added to the simulator's Photos library. Synthetic data only. Slots under `captures/`: `home-ribbon.png`, `tracker-detail.png`, `calendar-month.png`, `country-page.png`, `trip-page.png`; run `python3 tools/update-captures.py`, then describe each image in its alt text in `index.html`, with the figures it shows.
- **Regenerating the images** (after a merge to app `main`; the suite lives on app branch `tools/site-captures-20261014` until merged): from the app checkout, with an iPhone 17 Pro Max simulator booted, one command builds, prepares the simulator's synthetic Photos library, runs the suite and copies the PNGs:

  ```
  zsh Scripts/site-captures/capture.sh <simulator udid> "/Users/ossianhouse/APP Dev/nomentra-site/captures" "$HOME/Desktop/nomentra-store-screenshots"
  ```

  The suite alone, once the simulator is prepared: `TEST_RUNNER_NOMENTRA_SITE_CAPTURES=1 xcodebuild test-without-building -project Nomentra.xcodeproj -scheme Nomentra -destination 'platform=iOS Simulator,id=<udid>' -parallel-testing-enabled NO -collect-test-diagnostics never -only-testing:NomentraTests/SiteStoreCaptureTests` (store screenshots also need `Scripts/site-captures/host-screenshots.sh` running). Then here: `python3 tools/update-captures.py --og`, and check every alt text's figures against the new images.
- **Homepage copy**: the owner’s final App Store description of 14 October 2026 (tagline, lead, Collect the world, Relive every trip, Know where you stand, Private, on your phone, its not-advice paragraph and Plans). The homepage footer carries that not-advice paragraph; the other pages' footers carry the app's sentence (`AppCopy` `notAdvice`). Available on the App Store (released 13 November 2026), with Apple's badge linking to `https://apps.apple.com/app/id6806285118`, and Requires iOS 26 or later. The band's six short lines are the store screenshot captions. Corrected on 19 November 2026 so that no sentence says more than the app's code does (Codex's claims check, `Nomentra-clean/fable-dispatch/codex-audit-claims-vs-code-2026-11-19.md`); the sharing image's headline changed with it. When 1.0.2 ships with milestones free (BUG-369), the Plans paragraph's "Free: four achievements. Basic: every achievement and" must change the same day.
- **Privacy Policy**: written from the app source on `main` at `f0210f43` (1 October 2026), approved wording in `docs/PRD_wording.md`, Feature PRD 13 and WEB-01/02 in `docs/plan/settings-release-simplification.md`. Re-check it whenever the app's data practices change, and change the “Last updated” date. Last revised for launch on 14 October 2026. Revised on 19 November 2026: Apple's handling of purchases and subscription checks, and the two ways we receive information (your emails; Apple's crash and performance reports).
- **Rules page** (`rules/index.html`, 30 November 2026): the 38 legal rule trackers of the released app (1.0.2), one section per country in alphabetical order as in the app's New tracker list. Every rule's title, "Use this if" sentence, "How it is counted" text and official source is copied from the app source (`RuleTrackerOffer`, `RulePresetEntry`, `RulePresetCatalog`, `AppCopy`; branch `next` at `8e5efeb6f`, rule files last changed 24 November 2026); the four DEBUG-only research rules are left out. The Work and Travel rows are the app's five builder presets with their own one-line descriptions. The "Not advice" text is the app's acknowledgement before the first tracker and its line about official links ("this rule" changed to "a rule"). Re-make the page whenever a rule is added, removed or reworded in the app. One command: `tools/rules-page/make.sh "<path to the app repository>"` (it only reads the app's files, prints the rule list and rewrites `rules/index.html`).
- **Website attribution** uses one Apple campaign, `website`. The current destinations and QR checks are documented below.
- **Independent audit** (Codex, 30 November 2026, read-only): all 38 rules, 152 wording fields and 38 sources matched the app; selected website findings were applied (footer links wrap on narrow phones, the calculator shows no result for an empty or too-early date, the home page's Plans line follows the App Store text submitted for 1.0.2, clearer opening lines). Still open after its second audit the same evening: its remarks on the wording of some rules (they concern the app's own approved text, so the page stays identical to the app until the owner decides), a visible keyboard-editable date field in the calculator, and a sturdier generator for the rules page.
- **Review**: reconciled against app main `1ca17eda` on 1 October 2026 (`Nomentra-clean/docs/audits/website-source-review-2026-10-01.md`). Send feedback and the privacy link are implemented on main; distribution and website publication are separate.

## Preview locally

```
python3 -m http.server 8765 --bind 127.0.0.1
```

Then open http://127.0.0.1:8765/.

## Publication

Live since 2 October 2026 at https://nomentra.app, served by GitHub Pages from `main` of `ossianhouse/nomentra-site` (custom domain `nomentra.app`, HTTPS enforced).

DNS is managed in Squarespace (**Domains → nomentra.app → DNS Settings**):

```
A      @     185.199.108.153
A      @     185.199.109.153
A      @     185.199.110.153
A      @     185.199.111.153
CNAME  www   ossianhouse.github.io
MX     @     smtp.google.com  (priority 1)   — mail, do not change
TXT    @     google-site-verification=…      — do not change
```

To update the site: commit on `main`, then `git push origin main`. This repository uses its own deploy key (`core.sshCommand` in the local git config). Pages redeploys within a minute or two.

This site and the company site (ossianhouse.com) are kept independent: no links from here to the company site.

## Search and App Store destinations · 16 December 2026

**Local preview for Claude’s review, then owner review.** The two original URLs stay in place. The directory, examples, related guides and in-context App Store links help visitors continue from a free task to the app. The owner replaced the proposed split by calculator with one campaign. Nothing in this preview changes the published site.

1. [x] Check the UK settlement warning against [HC 791](https://www.gov.uk/government/publications/statement-of-changes-to-the-immigration-rules-hc-791-10-december-2026/statement-of-changes-to-the-immigration-rules-hc-791-10-december-2026-accessible), implementation and APP SW11–12. Two calculator locations and the ILR guide distinguish the five-year calculator window from the new Skilled Worker period. SW 23A.3 has multiple rows. The £50,271 example in C and D also requires the applicable going rate and other eligibility conditions. No changes to counting or the app’s rule wording.
2. [x] Check the two calculator prompts and nine new download blocks against the [App Store offer](https://apps.apple.com/gb/app/nomentra-days-abroad-tracker/id6806285118). Keep free maps, iOS 26, new-subscriber eligibility and annual renewal clear.
3. [x] Check the three Schengen pages against the [EU Entry/Exit System checker](https://travel-europe.europa.eu/ees/check-how-long-you-can-stay). The official page lists travel document type, number and issuing country, and excludes visits starting before 10 April 2026 even when they end later. Each page explains a use for the traveller’s own records.
4. [x] Route every website link, the homepage structured install URL, every Smart App Banner and all seven QR images through the same campaign. The base URL is <https://apps.apple.com/app/apple-store/id6806285118?pt=129376137&ct=website&mt=8>. A custom product page adds `ppid` to a link or QR code. Banner metadata uses the app ID and the same provider, campaign and media type.
5. [x] Regenerate Rules from the template and generator with the released app source at `assembly/136` (`cf19acedc`). Keep the rule articles unchanged. Verify the four checks below.

| Destination | Website locations | Product page ID |
|---|---|---|
| Schengen | Calculator, return planner, British passport guide and Schengen section of Rules | `f27db09a-10cf-42a1-a48a-122de4db2a86` |
| UK | ILR and citizenship calculator, both absence guides and UK section of Rules | `730c2898-b231-433c-b997-b32a4fab4d97` |
| Map | Country checklist and map guide | `ee1cc767-163d-445e-bf97-0a709afdec21` |
| Standard | Homepage, UK 183-day tax calculator, Cyprus, photo history, Rules general links, Rules QR and other rule sections | Omit `ppid` |

Public checks on 16 December returned the requested product page IDs, topic-specific introductory text and distinct lead screenshots in the US and UK storefronts. The UK page leads with settlement and citizenship. The UK tax calculator uses the standard listing for its badge and QR code. [Apple requires approval before public visibility](https://developer.apple.com/help/app-store-connect/create-custom-product-pages/configure-multiple-product-page-versions). If a custom page stops serving its own content, remove its `ppid`, keep `ct=website` and regenerate affected QR images. The asset filenames retained from the earlier preview do not define campaign tokens. [Apple campaign reporting](https://developer.apple.com/help/app-store-connect-analytics/acquisition/campaign-links/) groups this traffic under one website total.

The [directory](calculators/index.html) links every tool and guide. Update the directory, contextual links and sitemap when adding or moving a page. The guide uses the owner’s 1080 × 1350 sample of 18 countries from `Nomentra-clean/docs/design/homepage-concepts-2026-12-16/map-card.png`. The country checklist uses the 197 country-tier codes from `CountryCollectionTable.swift` at app tag/branch `assembly/136`, English names from Intl.DisplayNames and no territory rows.

Run the four checks from the website root.

```sh
python3 tools/check-description.py
python3 tools/check-search.py
node tools/check-day-counts.js
node tools/check-country-map.js
```

On macOS with Swift, the search check also decodes each PNG from disk using Core Image and checks its full destination against the expected URL. Elsewhere it announces that decoding was skipped. To intentionally rebuild the files on macOS, run `python3 tools/check-search.py --write-qr` and then repeat the read-only check. The Rules template supplies the banner and shared badge placeholders. The generator supplies the standard URL and the two section-specific links. Regenerate with `zsh tools/rules-page/make.sh "<released app export>"` only against the released source.

The two established calculator engines are unchanged. The return planner checks consecutive dates against the preceding stays entered. The tax tools count UK nights or Cyprus days only. Changes to legal assumptions require separate review.

Local review on 16 December 2026 took under three minutes of the ten approved. Safari showed the local pages at 320, 390, 700 and 1280 CSS pixels across light and dark appearances, with the remote analytics script omitted. Synthetic examples displayed 42 Schengen days left, 97 ILR days, 30 June for the return date, 10 Cyprus days and 7 UK nights. The country filter kept the selected example country. Narrow date wrapping and download panel spacing were corrected and rechecked. This was a sample across layouts, without device installation, live attribution or an enlarged-text pass.

### Calendar feedback · 16 December 2026

The owner requested visible calendars like the other trackers on the three new date tools. Keep the date fields, use a shared selection and highlight view, preserve existing counts, website campaign labels and in-tab behaviour. The owner also requested a Claude review prompt covering the full download initiative.

1. Feed the UK and Cyprus calendar highlights from the same unique dates used for the totals. Distinguish suggested Schengen travel from the stays entered.
2. Support date selection across months, revision, removal and clearing. Check date boundaries with synthetic fixtures.
3. The owner approved a separate local Safari calendar check at phone and desktop widths with sample dates, up to ten minutes including setup. Verify visible day states, editing, navigation and the updated offline preview. No deployment. The owner sends the independent review prompt.

Safari check completed in under 5 minutes 30 seconds including setup. Local synthetic examples across 320, 390, 700 and 1280 CSS pixels in light and dark appearances. An edited UK stay on 3–7 April marked two nights in the selected year, three outside it and zero after removal. Cyprus marked ten days and outlined the departure. The Schengen example marked 30 June and 1–13 July as planned. Fixed a cascade conflict that kept hidden buttons visible, then verified the visible actions and opened all three offline examples. Physical devices, screen readers and live campaigns remain unverified.

### Downloadable country map · 16 December 2026

The owner requested a world map generated from the website checklist. Keep the browser tool free, local and usable with the existing 197 countries. Use the app’s map data and visual language where possible. Offer an image to keep or share, with a clear path to automatic photo mapping on iPhone. The owner approved one separate local Safari check for up to ten minutes including setup at phone and desktop widths, sample countries only, saving one example PNG and opening the preview. Check legibility, changes on selection, layout and the saved image. No publication or external sharing.

1. [x] Generate a local map and flag sheet from the pinned app geography and assets. Match the checklist and continent entries for all 197 eligible codes. Keep territories outside the checklist and preserve asset notices.
2. [x] Connect the map, live count and portrait PNG to the same selections. Verify that a filtered list still exports all selections and that clearing it clears the map. Keep dates, photo access, accounts, uploads and new storage out of scope.
3. [x] Update the directory, related guide and privacy wording. Verify links, campaign labels, the local sample PNG, phone and desktop layout. Record any outstanding limitations before owner review.

**Implementation and verification.** The checklist in `how-many-countries-have-i-visited/index.html` drives both `calculators/countries.js` and `calculators/country-card.js`. Visitors can save the canvas as a 1080 × 1350 PNG. Searches and the visited filter affect the list only. Calendars and country choices have no new persistence. The map is all-time only. Website choices do not transfer into the app.

The data file `calculators/world.js` is already built. It contains Natural Earth land paths, small-country locators and Circle Flags from app `assembly/136` with the source and licence notices at the top. It uses one local flag sheet so selection cannot trigger requests for individual countries. The tool colours 168 land shapes and places a dot for 29 further countries, plus small shapes that would be hard to see. A dot is symbolic. The website does not reproduce the app’s zoomable small-place outlines. It keeps detached territories separate. No generator runs at site load or publication. To refresh after checking a new app release, review the source pin and data contract in `tools/build-country-map.cjs` and run `node tools/build-country-map.cjs "<app checkout>"` with Sharp available to Node. Use `node tools/check-country-map.js` for the offline coverage, sprite dimensions and flag layout checks.

Local Safari review took under two minutes and thirty seconds of the ten approved, including setup. A 320, 390 and 1280 CSS pixel sample covered light and dark presentation, small countries, checkbox selection, search, visited-only display and clearing. The offline copy exported one sample with ten countries across six continents while the list showed only South Africa. Verified ten flags, highlighted countries, Nomentra credit and 1080 × 1350 pixels. The open preview has the ten synthetic selections. No real device, enlarged-text, VoiceOver, live download attribution or published-page checks were performed.

### Claude review follow-up · 16 December 2026

1. [x] Put the short Skilled Worker warning after the UK result card. Show it only for ILR, including an empty trip list. Link it to the first fuller warning and keep both longer passages. Verify the tab logic, content and unchanged count.
2. [x] Send the UK 183-day tax link and QR to the standard listing with the same website campaign. Update the destination table and marketing record. Run the four checks and decode the PNG.
3. [x] The owner requested a local check of visibility and wrapping at 320 and 390 CSS pixels. Use the existing Safari preview setup with no saved data and only the built-in example. Verify all three tabs with and without trips, then check Read more. Source review alone cannot confirm wrapping. Limit the journey to ten minutes including setup. Local preview only, pending Claude and owner review.

**Report for Claude.** Both requested changes are ready in the local preview. In `uk-ilr-citizenship-calculator/index.html`, `tabs()` controls only the visibility of the new `#ilr-warning` alongside its existing tab and title updates. It follows `#card` and precedes “Show an example”. Read more navigates to `#skilled-worker-settlement`, the first detailed paragraph. Both full paragraphs and their official links are unchanged. Comparing the before and after scripts showed only the visibility assignment. The external scripts are identical.

The local Safari check took about four minutes including setup. At 320 CSS pixels in light mode and 390 in dark mode the warning wrapped within the calculator. At both widths it appeared on Settlement, disappeared on Citizenship and Spouse or civil partner, and reappeared on return. The empty result stayed at 0/180 and the built-in eight trips stayed at 97/180. Safari followed the link to the first detailed note. The existing date and View rule link sit very close together at 320 pixels. That separate spacing was left unchanged.

All four site checks passed. The search check verified 46 App Store links, 12 banners, the structured install URL and seven decoded QR images. `assets/web_uk183.png` and the UK tax page link both resolve to <https://apps.apple.com/app/apple-store/id6806285118?pt=129376137&ct=website&mt=8>. The ILR calculator retains the UK custom page. No commit, push or deployment.

### Homepage travel map · 16 December 2026

The owner kept the existing homepage and asked for two direct links to the country map, plus distinct search and sharing titles for the map tool and iPhone guide. The reference sketch is `Nomentra-clean/docs/design/homepage-concepts-2026-12-16/open-this-home-with-map.html`. Local preview only. Claude reviews the result through the owner. No commit, deployment or indexing.

1. [x] Add the cream Travel map button and linked sample picture. Preserve the headline, description, App Store copy, offer and ribbon. Check that both links lead straight to the same tool and that the footer keeps Privacy.
2. [x] Update the two map page titles and the guide heading. Match the sharing metadata to a 1200 × 630 sample map. Verify with the four site checks and compare tool and calculator files with the starting copy.
3. [x] Owner requested layout checks at 320, 390 and 1280 CSS pixels. Reuse the local Safari preview with sample assets and analytics omitted, up to ten minutes including setup. Source review alone cannot settle line breaks or first-screen fit. Check the homepage menu, the whole map at 390 × 760, right placement at 1280 and the links. No real visitor data.

**Report for Claude.** The homepage now links directly to `how-many-countries-have-i-visited/` from the cream Travel map button and the entire picture. The gap from the phone menu to “For iPhone · Free to download” is 20 CSS pixels. The glow and decorative strip moved up to clear the headline. The palette, homepage metadata, headline, App Store line, offer, download destinations and content from the feature list onward are unchanged.

Both responsive WebPs use the sketch’s 18-country sample in `map-card.png`. The compact phone map is 9,330 bytes and the desktop card is 28,550 bytes. The homepage loads no interactive map code. Both map pages have their requested search and sharing titles and use `assets/og-travel-map.png` (1200 × 630, 71,554 bytes) for link previews. The new guide heading matches its breadcrumb. The tool heading, tool body, 1080 × 1350 personal map export, calculator files, canonical addresses and sitemap are unchanged. `tools/check-description.py` checks both map titles, image links, alt text and dimensions separately from the general sharing image.

Local Safari review took about four minutes and ten seconds including setup. At 320 and 390 × 760 the four menu links stayed together, Privacy remained in the footer, and the entire map fitted below the offer on the first screen. An initial overlap at 320 was fixed and rechecked. At 1280 × 800 the map sat to the right and Privacy appeared in both menus. Following the phone menu and desktop picture opened the country tool. The offline comparison is `~/Desktop/Nomentra Homepage Preview 2026-12-16.html`. It uses the adjacent local preview folder. These were Safari viewport checks on a Mac. Physical iPhone and live social previews remain unverified.

The description, search, day count and country map checks passed, including all seven QR codes. The owner will relay this for review. No commit, push, publication or Search Console action. After publication and with the owner’s explicit approval, resubmit `https://nomentra.app/sitemap.xml` and request indexing of `/`, `/how-many-countries-have-i-visited/` and `/countries-visited-map/`.

### Sharing a personal map · 16 December 2026

The owner approved adding Instagram post and Story exports and a user-initiated share menu to the local website preview. This extends the earlier homepage work only on the map tool. No publication or external posting.

1. [x] Keep the 1080 × 1350 post and add a 1080 × 1920 Story with room above and below the artwork. Show the selected format and export the same picture, including every country selected.
2. [x] Offer the system share menu for supported PNG files. Preserve both downloads without requiring a sharing app or changing how country choices are stored. Check the layout, limits, fallback and cancellation paths.
3. [x] The owner approved up to ten minutes in local Safari including setup, using sample countries at phone and desktop widths, saving both PNGs and opening then cancelling the share menu if available. Verify the controls and exported pictures visually because source checks cannot establish their fit. Send nothing.

**Report for Claude.** Visitors choose Post (4:5) or Story (9:16) before using Download or Share my map. Both actions take the same selected PNG from the on-device canvas. The Story leaves space for Instagram’s controls. The Post retains its original layout. The 1200 × 630 web link image remains separate. Neither the checklist nor the map sends data to Nomentra. The share menu receives only the PNG on a user tap. The browser controls the available destinations. A direct handoff into Instagram Stories is outside the website’s control.

The four site checks passed. The country check covers 396 layouts, from zero through 197 in both formats. Additional local checks covered stale image preparation, the filtered list, reset, unsupported sharing, cancellation and errors. In local Mac Safari at 320, 390 and 1280 CSS pixels the two formats and buttons fitted the preview. The sample of 18 countries on six continents downloaded at 1080 × 1350 and 1080 × 1920 with all 18 flags and the Nomentra credit. The system share menu showed the Story PNG. Cancelling sent nothing and restored the button. The local check took under two minutes including setup. A physical iPhone and delivery to Instagram were outside the check. The offline copy starts empty. No commit, push or publication.

### Google and Bing discovery · 16 December 2026

The owner requested search improvements for the map and a final review brief for Fable. Local preview only. The owner will relay the brief.

1. [x] Compare the live sitemap, robots file and map addresses with the working copy. Use read-only public requests.
2. [x] Distinguish the free online country checklist from the iPhone photo guide in search and sharing descriptions. Keep the chosen titles, headings, URLs, homepage, map functionality and calculators. Check crawl access, canonical addresses, links and the offline copy with source checks. No additional UI test in this pass.
3. [x] Record what the owner can submit after publication and approval, plus the independent review questions. Do not submit a preview URL to a search engine.

**Search intent.** Someone looking for “free travel map maker”, “countries visited map” or “make a map of where I’ve been” should land on the checklist. The search description leads with making a free map, then explains the flags and Instagram export. The page explains how to save each size. The iPhone guide answers how to make a map from photo locations and how to include missing countries on the all-time map. There is a direct link from the travel history guide to each. These are search themes to test. There are no volume estimates.

**Checked locally.** Both map pages keep their original addresses, single main headings and chosen titles. Their search, sharing and structured descriptions match. They permit large image previews. Only the controls with the initial zero count and long country list carry `data-nosnippet`. See [Google’s snippet controls](https://developers.google.com/search/docs/crawling-indexing/robots-meta-tag#data-nosnippet-attr) and [Bing’s explanation](https://blogs.bing.com/webmaster/2025/10/Bing-Introduces-Support-for-the-data-nosnippet-HTML-Attribute/). The generators and app links stayed unchanged. All four checks passed. The updated search check verifies access for Googlebot and Bingbot, the 16-page sitemap, direct homepage links and matching map metadata. Isolated copies with blocked paths and noindex failed as expected for both crawlers. The offline preview was refreshed. No visual check was repeated for the text edits.

**Before launch.** Public GET requests on 16 December returned 200 for the homepage, robots file and seven-page sitemap. Both map addresses and the sharing PNG returned 404. Neither map page is in that public sitemap. This is the expected state of the unpublished work. Do not submit the missing pages. Include the new files when preparing the eventual release. A diff of tracked files alone omits both map pages, the pictures and the map scripts.

**After the owner publishes and approves submission**

1. Confirm HTTP 200 on each destination below and `/assets/og-travel-map.png`. Check each page’s title, canonical URL, robots meta tag, response headers and linked assets. Check that the live sitemap includes both map URLs and matches the published pages.
2. Resubmit <https://nomentra.app/sitemap.xml> in [Google Search Console](https://search.google.com/search-console) and [Bing Webmaster Tools](https://www.bing.com/webmasters/). For the three URLs below, use [Google URL Inspection](https://developers.google.com/search/docs/crawling-indexing/ask-google-to-recrawl) to test live and request indexing. On Bing use URL Inspection and URL Submission as available. See [Bing sitemap guidance](https://blogs.bing.com/webmaster/2025/7/Keeping-Content-Discoverable-with-Sitemaps-in-AI-Powered-Search/). Record actual responses and dates. A submission does not confirm indexing.
   - <https://nomentra.app/>
   - <https://nomentra.app/how-many-countries-have-i-visited/>
   - <https://nomentra.app/countries-visited-map/>
3. Check discovery and indexing first. At 7 and 28 days, separate each engine and each landing page. Record non-brand queries, impressions, clicks, click rate and position. Look for visitors who want to create maps. Record App Store first-time downloads under `ct=website` separately. That campaign pools all website traffic, so it cannot tell whether a download came from Google, Bing or either map page. Do not treat a saved PNG as an app install.

### Final map invitation and guide · 16 December 2026

Local preview for Claude’s review. No commit, push, publication or search submission.

1. [x] The [map maker](how-many-countries-have-i-visited/index.html#map-tool) reserves one space below the buttons for both messages. With no selections, visitors see “Prefer to skip the list?”. Selecting a country replaces it with “Did you forget one?”, the App Store button and the iOS 26 requirement. Clearing the list restores the first message. The hidden message cannot receive focus. On desktop the invitation reuses the download panel’s QR code. Both lead to the map product page under `ct=website`.
2. [x] The page title and both sharing titles are “Countries Visited Map: Free Travel Map Maker | Nomentra”. The main heading and description are unchanged. The instructions cover Post, Story, iPhone sharing and computer downloads. The download message depends on whether the browser offers file sharing. The year guidance covers this year and last year. “See an example” opens the [guide](countries-visited-map/index.html) with the supplied 18-country PNG, caption and alt text. The homepage, calculators, country count and exported pictures are unchanged.
3. [x] In local Mac Safari, tested zero, one and several sample countries, unchecking and Clear all at 320, 390 and 1280 CSS pixels in under six minutes including setup. Only one invitation appeared at a time. The map stayed clear and the checklist stayed in place when the message changed. Only the desktop invitation showed the QR. Download showed the expected instructions with file sharing disabled at 320 and available at 390. No physical iPhone or Instagram posting was involved.

All four site checks passed. The search check now expects two placements of the same map QR and verified 47 App Store links, 12 banners and seven decoded QR files. The offline preview matches all 16 pages after conversion to local links and removal of analytics. Separate script tests covered both sharing states, both formats, cancellation and failure.

**Year-end reminder.** The approved invitation uses the literal year 2026. Review that wording in January 2027.

### Final phone order and release · 16 December 2026

1. [x] Through 685 CSS pixels, the existing editor follows the map in the document. The count, search, country list, Post/Story, Share (when available), Download and app invitation follow in order. Switching the layout moves the editor only at the breakpoint. A smaller number on narrow screens keeps three-digit totals on one line. The sole text edit on the tool is “You’ll”. Map drawing and export files are unchanged.
2. [x] Local Mac Safari, 3 min 22 s including setup. At 390 × 760 the first row (Afghanistan) started 1,229 px from the page top before the change and 918 px after it. That is 311 px earlier, still 158 px below the initial viewport. At 320 px it moved from 1,345 to 1,009 px. At 1280 px it stayed at 570 px. Desktop positions, sizes and order matched the previous version. The layout stayed in place through selections and removals. Checked the narrow totals at 10, 100 and 197 countries. Safari’s accessibility tree followed the layout. With the list filtered to Albania, keyboard focus went from search to the checkbox, Post, Share, Download and the app link. No physical phone or spoken VoiceOver test.
3. [x] The description, search, date and map checks passed. All seven QR codes decoded. The owner authorised the reviewed site for publication and requested Google and Bing submission after live verification. Submission and indexing are separate outcomes.

### Publication and search submissions · 16 December 2026

The reviewed site was published from [3e3ee7e](https://github.com/ossianhouse/nomentra-site/commit/3e3ee7edb083dfb7320fa3c015ee17021847f9fc) on `main`. All 36 public files checked over HTTPS matched the commit byte for byte, including all 16 sitemap pages, both map pages, the sharing picture, the map scripts and seven QR images. HTTP and www redirected to the canonical HTTPS homepage. Both map paths without trailing slashes redirected to their canonical addresses. A missing path returned the site's 404 with HTTP 404. The responses checked set no cookies.

| Service | Sitemap | [Homepage](https://nomentra.app/), [map maker](https://nomentra.app/how-many-countries-have-i-visited/) and [iPhone guide](https://nomentra.app/countries-visited-map/) |
|---|---|---|
| Google Search Console | Resubmitted and read on 16 December. Success with 16 discovered pages, up from 7. | All three received “Indexing requested” and joined the priority crawl queue. At inspection the homepage was indexed, the map maker was unknown and the guide was discovered but unindexed. |
| Bing Webmaster Tools | Resubmitted on 16 December. At the 11:04 SAST check it was processing and still showed 7 URLs from the 14 December crawl. | All three addresses appeared in URL Submission on 16 December at 11:04 SAST. The daily submission counter rose to 3. |

The services accepted the requests. Index coverage for the new pages remains to be confirmed. The 7-day and 28-day comparison dates are 23 December 2026 and 13 January 2027.

## US states map

The [free states map](states/index.html) uses the app’s 50 state shapes and Washington, DC, including the Alaska and Hawaii insets. DC has its own marker and stays outside the state count. The map and searchable list share one temporary selection. The Post and Story downloads are local PNGs. Every visitor receives the same assets, including a single sheet of the 51 Nomentra illustrations.

Run node tools/build-us-map.cjs ../Nomentra-clean with sharp to reproduce calculators/us-atlas.js and the 1200 × 630 preview. The generator reads commit 85c63b968, checks the state artwork hashes and follows USMapProjectionGeometry revision 2. The [Natural Earth map data](https://www.naturalearthdata.com/about/terms-of-use/) is public domain. The source and illustration provenance are in the app repository’s docs/plan/us-map-display-resource-2026-10-06.md and docs/ideas/14 US focus/State-Icon-Designs/collection-set-2026-10-06/README.md.

The store banner, links and both QR placements use the standard App Store destination with ct=website. The world custom page describes countries. Run the four site checks before publication. The country-map check includes tools/check-us-map.js.

## US days and travel history

The [substantial presence calculator](us-substantial-presence-test-calculator/index.html) compares the two numerical conditions independently. Use countable US days only. It stores no entries. The comparison uses integer sixths and a threshold of 1,098. Review the [IRS test](https://www.irs.gov/individuals/international-taxpayers/substantial-presence-test) and [Publication 519](https://www.irs.gov/publications/p519) each January for changes to the rules. The calculator offers this and the prior calendar year. It clears inputs on a year change, including an open tab at New Year, so planned days remain separate from actuals.

The [US travel history guide](us-travel-history/index.html) points to CBP. It never requests passport data or contacts CBP on a visitor’s behalf. The optional comparison uses the device’s local calendar and a fixed date supplied by the visitor. D/S produces no date. Both input dates start at 1 January 2000 to catch incomplete years. The CBP View Compliance check is for eligible visa-waiver travellers. Check the [official entry point](https://i94.cbp.dhs.gov/), [USA.gov instructions](https://www.usa.gov/arrival-departure-record), [CBP retrieval help](https://www.help.cbp.gov/s/article/Article-1332?language=en_US) and [State Department guidance](https://travel.state.gov/content/travel/en/us-visas/visa-information-resources/visa-expiration-date.html) before release.

The standard App Store URL, banner and app-store-qr.png carry ct=website for both pages. Run the four site checks. The date checks include tools/check-us-days.js. Regenerate both 1200 × 630 previews with node tools/build-us-previews.cjs and the same local Sharp installation as the map previews.
