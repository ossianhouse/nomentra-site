import json, html, sys, re
rules = json.load(open(sys.argv[1], encoding="utf-8"))
by = {r["offer"]: r for r in rules}
# Sources the automatic pass could not reach (read by hand in RulePresetCatalog.swift).
sa = by["southAfricaTaxPresence"]
fill = {
 "uaeTaxResidence183": ("Cabinet Decision No. 85 of 2022 on the Determination of Tax Residency", "the UAE Cabinet", "https://uaelegislation.gov.ae/en/legislations/1574"),
 "uaeTaxResidence90": ("Cabinet Decision No. 85 of 2022 on the Determination of Tax Residency", "the UAE Cabinet", "https://uaelegislation.gov.ae/en/legislations/1574"),
 "southAfrica330DayAbsence": (sa["doc"], sa["body"], sa["url"]),
 "southAfricaCitizenshipOrdinary": ("Citizenship Amendment Act 17 of 2010", None, "https://www.gov.za/sites/default/files/gcis_document/201409/a1720100.pdf"),
 "southAfricaCitizenshipSpouse": ("GN R.1122, 28 December 2012, reg 5", None, "https://www.gov.za/sites/default/files/gcis_document/201409/36054gon1122.pdf"),
 "usCitizenshipOrdinary": ("USCIS Policy Manual — Physical Presence", None, "https://www.uscis.gov/policy-manual/volume-12-part-d-chapter-4"),
 "usCitizenshipSpouse": ("USCIS Policy Manual — Spouses of U.S. Citizens Residing in the United States", None, "https://www.uscis.gov/policy-manual/volume-12-part-g-chapter-3"),
}
for k, (d, b, u) in fill.items():
    assert by[k]["url"] is None, k
    by[k]["doc"], by[k]["body"], by[k]["url"] = d, b, u
places = {"ar": ("Argentina", "🇦🇷"), "au": ("Australia", "🇦🇺"), "co": ("Colombia", "🇨🇴"), "de": ("Germany", "🇩🇪"),
          "id": ("Indonesia", "🇮🇩"), "jp": ("Japan", "🇯🇵"), "my": ("Malaysia", "🇲🇾"), "ph": ("Philippines", "🇵🇭"),
          "th": ("Thailand", "🇹🇭"), "vn": ("Vietnam", "🇻🇳"), "ca": ("Canada", "🇨🇦"), "cy": ("Cyprus", "🇨🇾"), "cz": ("Czechia", "🇨🇿"), "hu": ("Hungary", "🇭🇺"),
          "ie": ("Ireland", "🇮🇪"), "it": ("Italy", "🇮🇹"), "mx": ("Mexico", "🇲🇽"), "pl": ("Poland", "🇵🇱"),
          "schengen": ("Schengen area", ""), "sg": ("Singapore", "🇸🇬"), "za": ("South Africa", "🇿🇦"),
          "es": ("Spain", "🇪🇸"), "ae": ("United Arab Emirates", "🇦🇪"), "gb": ("United Kingdom", "🇬🇧"),
          "us": ("United States", "🇺🇸")}
def e(s): return html.escape(s, quote=True).replace("&#x27;", "’")
groups = {}
for r in rules:
    c = r["country"].split("-")[0]
    chip = r["chip"].split("->")[-1]
    assert chip in ("Tax residence", "Immigration"), r
    for f in ("title", "purpose", "description", "doc", "url"):
        assert r[f] and not str(r[f]).startswith("??"), (r["offer"], f)
    r["chip"] = chip
    groups.setdefault(c, []).append(r)
order = sorted(groups, key=lambda c: places[c][0].lower())
n_rules = sum(len(v) for v in groups.values()); n_countries = len(order) - 1
assert n_rules == 60 and n_countries == 24, (n_rules, n_countries)   # app 1.0.3 (build 136): RuleTrackerOffer.offered.count == 60
def slug(r): return re.sub(r"[^a-z0-9]+", "-", r["id"].replace("preset:", "")).strip("-")
store_url = "https://apps.apple.com/app/apple-store/id6806285118?pt=129376137&ct=website&mt=8"
product_pages = {
    "gb": "730c2898-b231-433c-b997-b32a4fab4d97",
    "schengen": "f27db09a-10cf-42a1-a48a-122de4db2a86",
}
jump, body = [], []
for c in order:
    name, flag = places[c]
    items = sorted(groups[c], key=lambda r: (r["title"].lower(), r["id"]))
    fl = '<span aria-hidden="true">%s</span>' % flag if flag else ""
    jump.append('<li><a href="#%s">%s%s <b>%d</b></a></li>' % (c, fl, e(name), len(items)))
    body.append('  <section aria-labelledby="%s">\n    <h2 id="%s" class="place">%s%s</h2>' % (c, c, fl, e(name)))
    for r in items:
        src = '<a href="%s" rel="noopener">%s</a>' % (e(r["url"]), e(r["doc"]))
        if r["body"]: src += ", " + e(r["body"])
        extra = ""
        if r["offer"] == "schengen90In180":
            extra = '\n      <p class="try"><a href="../schengen-calculator/">Try the free Schengen 90/180 calculator</a></p>'
        elif slug(r) in ("gb-citizenship-ordinary", "gb-citizenship-spouse", "gb-immigration-settlement-absences"):
            extra = '\n      <p class="try"><a href="../uk-ilr-citizenship-calculator/">Try the free UK ILR and citizenship calculator</a></p>'
        elif slug(r) == "cy-tax-residence-60-day-rule":
            extra = '\n      <p class="try"><a href="../cyprus-60-day-calculator/">Count your Cyprus days towards 60</a></p>'
        elif slug(r) == "gb-tax-residence-srt-day-count":
            extra = '\n      <p class="try"><a href="../uk-183-day-calculator/">Count UK midnights towards 183 days</a></p>'
        body.append('''    <article class="rule" id="%s">
      <p class="chip">%s</p>
      <h3>%s</h3>
      <p>%s</p>
      <h4>How it is counted</h4>
      <p>%s</p>
      <p class="src">Official source: %s</p>%s
    </article>''' % (slug(r), e(r["chip"]), e(r["title"]), e(r["purpose"]), e(r["description"]), src, extra))
    store = store_url + ("&ppid=" + product_pages[c] if c in product_pages else "")
    action = "Track these rules" if len(items) > 1 else "Track this rule"
    body.append('    <p class="track"><a href="%s">%s on your iPhone</a></p>' % (e(store), action))
    body.append("  </section>\n")
tpl = open(sys.argv[2], encoding="utf-8").read()
tpl = tpl.replace("{{STORE_URL}}", e(store_url))
out = tpl.replace("{{JUMP}}", "\n      ".join(jump)).replace("{{RULES}}", "\n".join(body)).replace("{{N}}", str(n_rules)).replace("{{C}}", str(n_countries))
assert "{{" not in out
open(sys.argv[3], "w", encoding="utf-8").write(out)
print(n_rules, "rules,", n_countries, "countries + Schengen;", len(out), "bytes")
for r in rules: print(r["url"])
