import re, json, sys, runpy
root, outp = sys.argv[1], sys.argv[2]
ns = {}
src = open(sys.argv[3]).read()
# reuse extract.py up to the listing loop
src = src.split("out.sort(key")[0]
sys.argv = ["x", root, outp]
exec(compile(src, "extract", "exec"), ns)
out, look, strings, entry, cat, body = ns["out"], ns["look"], ns["strings"], ns["entry"], ns["cat"], ns["body"]
td = open(root + "/Nomentra/DesignSystem/AppCopy+TrackerDefinition.swift", encoding="utf-8").read()
for m in re.finditer(r'static let (\w+) = String\(\s*localized: "((?:[^"\\]|\\.)*)"', td):
    strings["TrackerDefinition." + m.group(1)] = m.group(2)
RT = lambda n: strings.get("RuleTrackers." + n, "?? " + n)
helpers = {}
for m in re.finditer(r"\n    private static func (\w+Entry)\(", entry):
    helpers[m.group(1)] = m.start()
hs = sorted(helpers.items(), key=lambda kv: kv[1])
def hbody(n):
    for k, (name, s) in enumerate(hs):
        if name == n:
            e = hs[k + 1][1] if k + 1 < len(hs) else len(entry)
            return entry[s:e]
    return ""
sw = entry[entry.index("var entry: RulePresetEntry {"):entry.index("static let newZealandPresentYearsGroupID")]
cit = {"ukCitizenshipOrdinary": ("ukCitizenshipOrdinary", 5, 450), "ukCitizenshipSpouse": ("ukCitizenshipSpouse", 3, 270),
       "southAfricaCitizenshipOrdinary": ("zaCitizenshipOrdinary", 5, None), "southAfricaCitizenshipSpouse": ("zaCitizenshipSpouse", 10, None),
       "usCitizenshipOrdinary": ("usCitizenshipOrdinary", 5, 913), "usCitizenshipSpouse": ("usCitizenshipSpouse", 3, 548)}
for r in out:
    o = r["offer"]; fb = body(r["fn"]) if r["fn"] else ""
    m = re.search(r"let title = (AppCopy\.\w+\.\w+)\n", fb)
    if m: r["title"] = look(m.group(1))
    m = re.search(r'let title = "([^"]+)"', fb)
    if m: r["title"] = m.group(1)
    if o in cit:
        k = cit[o][0]
        r["title"], r["purpose"], r["description"] = RT(k + "Title"), RT(k + "Purpose"), RT(k + "Description")
        r["chip"] = "copy.immigrationChip->" + RT("immigrationChip")
        hb = hbody({"uk": "ukCitizenshipEntry", "so": "southAfricaCitizenshipEntry", "us": "usCitizenshipEntry"}[o[:2]])
        mm = re.search(r"catalogueIndex: ordinary \? (\d+) : (\d+)", hb)
        if mm: r["index"] = int(mm.group(1) if o.endswith("Ordinary") else mm.group(2))
    if o == "usFederalTaxPresence": r["title"] = "US federal tax presence"
    if o == "southAfricaTaxPresence": r["title"] = "South Africa tax presence"
    if o == "cyprus183": r["description"] = strings["TrackerDefinition.cyprusDescription"]
    if o == "schengen90In180": r["description"] = strings["TrackerDefinition.schengenDescription"]
    if r["chip"] is None:
        blk = re.search(r"case \.%s:\n(.*?)(?=\n        case \.|\Z)" % o, sw, flags=re.S)
        h = re.search(r"Self\.(\w+Entry)\(", blk.group(1)) if blk else None
        if h:
            c = re.search(r"chip: (?:AppCopy\.RuleTrackers|copy)\.(\w+)", hbody(h.group(1)))
            r["chip"] = RT(c.group(1)) if c else "?? helper " + h.group(1)
            if r["index"] is None:
                ci = re.search(r"catalogueIndex: (\d+)", blk.group(1))
                r["index"] = int(ci.group(1)) if ci else None
            for f in ("purpose", "description"):
                if not r[f] or str(r[f]).startswith("??"):
                    mm = re.search(f + r": (AppCopy\.\w+\.\w+)", blk.group(1))
                    if mm: r[f] = look(mm.group(1))
    r["country"] = (r["id"] or "").split(":")[1]
out.sort(key=lambda r: (r["index"] is None, r["index"] or 0))
json.dump(out, open(outp, "w"), ensure_ascii=False, indent=1)
for r in out:
    print("#%s %s [%s] {%s} %s" % (r["index"], r["title"], r["chip"], r["country"], r["offer"]))
    print("  P:", r["purpose"]); print("  D:", r["description"]); print("  S:", r["doc"], "|", r["body"], "|", r["url"])
