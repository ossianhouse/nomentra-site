# nomentra.app

Static website for Nomentra: plain HTML and one stylesheet. No build step and no cookies. One third-party file: the Cloudflare Web Analytics script on every page, which counts visits without cookies (added 28 November 2026 at the owner's request; described on the privacy page). One page runs a script of its own: the Schengen calculator (`schengen-calculator/`), which counts in the browser and sends or stores nothing.

| Path | Page |
|---|---|
| `index.html` | Homepage — https://nomentra.app/ |
| `privacy/index.html` | Privacy Policy — https://nomentra.app/privacy |
| `support/index.html` | Support — https://nomentra.app/support |
| `404.html` | Not-found page (served by GitHub Pages) |
| `style.css` | Shared style. Colours are the app's Phase B tokens from `Nomentra/DesignSystem/DesignSystemColorTokens.swift`; type is system serif (New York) for titles and system sans (SF Pro) for text. The homepage's top band is the app's brand ribbon: `homeHero` colours and `RibbonArtwork.swift` geometry at rest (single style) |
| `assets/` | App icon sizes, the sharing image (`og.png`, drawn from `tools/og.html`), five app images (`app-home-ribbon.webp`, `app-tracker-detail.webp`, `app-calendar-month.webp`, `app-country-page.webp`, `app-trip-page.webp`) and Apple's official Download on the App Store badge (`app-store-badge.svg`, unchanged English black SVG) |
| `tools/update-captures.py` | Turns `captures/<slot>.png` into the five app images (786 × 1704 WebP), with a placeholder for any slot that has no capture; `--og` also redraws `og.png`. Needs Pillow; `--og` needs Google Chrome |
| `captures/` | Local only (ignored by Git, so never published): the PNG captures the tool reads |
| `favicon.ico`, `favicon-32.png`, `apple-touch-icon.png` | Icons, made from the app's `AppIcon-Light-1024.png` |
| `CNAME`, `.nojekyll`, `robots.txt` | GitHub Pages custom domain, no Jekyll processing, allow indexing |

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
- **App Store links** (30 November 2026, owner's decision): every App Store button and link on the site uses the one `website` campaign link (`…/app/apple-store/id6806285118?pt=129376137&ct=website&mt=8`), so App Store Connect can show the downloads that come from the website (Analytics, Acquisition, Campaigns). The QR code still holds the plain App Store address. No tracking is added to the site by this.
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
