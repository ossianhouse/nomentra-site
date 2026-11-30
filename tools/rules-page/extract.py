import re, json, sys
root = sys.argv[1]
copy = open(root + "/Nomentra/DesignSystem/AppCopy.swift", encoding="utf-8").read()
entry = open(root + "/Nomentra/Domain/RulePresetEntry.swift", encoding="utf-8").read()
cat = open(root + "/Nomentra/Domain/RulePresetCatalog.swift", encoding="utf-8").read()
tc = open(root + "/Nomentra/Domain/RuleTrackerCatalogue.swift", encoding="utf-8").read()

# 1. AppCopy strings, keyed "Enum.name"
strings = {}
cur = None
lines = copy.split("\n")
i = 0
while i < len(lines):
    l = lines[i]
    m = re.match(r"^    (?:nonisolated )?enum (\w+)", l)
    if m: cur = m.group(1)
    m = re.match(r"^\s+static let (\w+)(?:: String)? = (.*)$", l)
    if m and cur:
        name, rest = m.group(1), m.group(2)
        blob = rest
        j = i
        while blob.count("(") > blob.count(")") and j + 1 < len(lines):
            j += 1
            blob += "\n" + lines[j]
        lits = re.findall(r'"((?:[^"\\]|\\.)*)"', blob)
        if lits:
            strings[cur + "." + name] = lits[0] if "localized" in blob or len(lits) == 1 else lits
    i += 1

def look(ref):
    if ref is None: return None
    ref = ref.strip()
    m = re.match(r"AppCopy\.(\w+)\.(\w+)", ref)
    if m: return strings.get(m.group(1) + "." + m.group(2), "?? " + ref)
    m = re.match(r'String\(localized: "((?:[^"\\]|\\.)*)"', ref)
    if m: return m.group(1)
    return "?? " + ref

# 2. offers (release only): strip #if DEBUG blocks from the enum
enum_txt = tc[tc.index("nonisolated enum RuleTrackerOffer"):tc.index("var catalogueIndex")]
enum_txt = re.sub(r"#if DEBUG.*?#endif", "", enum_txt, flags=re.S)
offers = re.findall(r"^\s+case (\w+)$", enum_txt, flags=re.M)

# definition() mapping
defmap = {}
for m in re.finditer(r"case \.(\w+): RulePresetCatalog\.(\w+)\((.*)\)\s*$", tc, flags=re.M):
    defmap[m.group(1)] = (m.group(2), m.group(3))
ids = dict(re.findall(r'case \.(\w+):\s*\n\s*StableIdentifier\(rawValue: "([^"]+)"\)', tc))

# 3. entry blocks
sw = entry[entry.index("var entry: RulePresetEntry {"):entry.index("static let newZealandPresentYearsGroupID")]
parts = re.split(r"\n        case \.(\w+):\n", sw)
blocks = {}
for k in range(1, len(parts) - 1, 2):
    blocks.setdefault(parts[k], parts[k + 1])

def field(block, name):
    m = re.search(r"\b" + name + r":\s*((?:AppCopy\.\w+\.\w+)|(?:String\(localized: \"(?:[^\"\\]|\\.)*\"\)))", block)
    return m.group(1) if m else None

# 4. catalog functions
funcs = {}
for m in re.finditer(r"\n    (?:private )?static func (\w+)\(", cat):
    funcs.setdefault(m.group(1), m.start())
order = sorted(funcs.items(), key=lambda kv: kv[1])
def body(fn):
    for k, (n, s) in enumerate(order):
        if n == fn:
            e = order[k + 1][1] if k + 1 < len(order) else len(cat)
            return cat[s:e]
    return ""

out = []
for o in offers:
    b = blocks.get(o, "")
    fn, args = defmap.get(o, (None, ""))
    fb = body(fn) if fn else ""
    def g(pat):
        m = re.search(pat, fb)
        return m.group(1) if m else None
    idx = re.search(r"catalogueIndex: (\d+)", b)
    out.append({
        "offer": o, "id": ids.get(o), "index": int(idx.group(1)) if idx else None,
        "fn": fn, "args": args,
        "titleRef": g(r"title: (AppCopy\.\w+\.\w+)"), "title": look(g(r"title: (AppCopy\.\w+\.\w+)")),
        "compactTitle": look(field(b, "compactTitle")),
        "chip": look(field(b, "chip")),
        "purpose": look(field(b, "purpose")), "purposeRef": field(b, "purpose"),
        "description": look(field(b, "description")), "descriptionRef": field(b, "description"),
        "url": g(r'officialURL: "([^"]+)"'), "doc": g(r'documentTitle: "([^"]+)"'), "body": g(r'issuingBody: "([^"]+)"'),
    })
out.sort(key=lambda r: (r["index"] is None, r["index"]))
json.dump(out, open(sys.argv[2], "w"), ensure_ascii=False, indent=1)
for r in out:
    print(r["index"], "|", r["offer"], "|", r["title"], "|", r["chip"], "|", "P" if r["purpose"] and not str(r["purpose"]).startswith("??") else "p?", "D" if r["description"] and not str(r["description"]).startswith("??") else "d?", "U" if r["url"] else "u?", "|", r["fn"], r["args"])
print(len(out), "offers")
