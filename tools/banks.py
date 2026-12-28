"""Bank logos and official names.
  python3 tools/banks.py <indian-banks checkout>   copy logos into banks/ (96px PNG) and banks.json
  python3 tools/banks.py                           write them into assets/app.css and assets/logic.js
The app's self-update only carries its original files, so logos travel inside app.css."""
import base64, json, os, re, sys

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..")
DEFUNCT = {"pytm"}  # licence cancelled by RBI in April 2026
NAMES = {"aubl": "AU Small Finance Bank", "dlxb": "Dhanlaxmi Bank", "fino": "Fino Payments Bank", "idfb": "IDFC FIRST Bank",
         "jaka": "Jammu & Kashmir Bank", "ntbl": "Nainital Bank", "psib": "Punjab & Sind Bank", "yesb": "YES Bank"}
# other spellings seen in alerts
ALIASES = {"sbin": ["SBI"], "hdfc": ["HDFC"], "icic": ["ICICI"], "utib": ["Axis"], "kkbk": ["Kotak"], "cnrb": ["Canara"],
           "punb": ["PNB"], "barb": ["Baroda", "BOB"], "ubin": ["Union"], "idfb": ["IDFC"], "fdrl": ["Federal"],
           "idib": ["Indian"], "yesb": ["Yes"], "bkid": ["BOI"], "ioba": ["IOB"], "mahb": ["BOM"], "cbin": ["CBI"],
           "ibkl": ["IDBI"], "ratn": ["RBL"], "aubl": ["AU"], "ipos": ["IPPB"], "scbl": ["StanChart"], "indb": ["IndusInd"]}

def path(*p): return os.path.join(ROOT, *p)

def collect(src):
    from PIL import Image
    listed = json.load(open(os.path.join(src, "data", "banks.json")))
    out = {}
    for slug, name in sorted(listed.items()):
        if slug in DEFUNCT or not re.fullmatch(r"[a-z]{4}", slug): continue
        files = [os.path.join(src, "assets", "logos", slug, f) for f in ("symbol.png", "logo.png")]
        file = next((f for f in files if os.path.isfile(f) and not os.path.islink(f)), None)
        if not file: continue
        im = Image.open(file).convert("RGBA")
        im = im.crop(im.getbbox())
        k = 96 / max(im.size)
        im = im.resize((max(1, round(im.width * k)), max(1, round(im.height * k))), Image.LANCZOS)
        tile = Image.new("RGBA", (96, 96))
        tile.paste(im, ((96 - im.width) // 2, (96 - im.height) // 2))
        tile.quantize(128, method=Image.FASTOCTREE).save(path("banks", slug + ".png"))
        out[slug] = NAMES.get(slug, re.sub(r"\s+(Limited|Ltd)\.?$", "", name))
    json.dump(out, open(path("banks", "banks.json"), "w"), indent=1, ensure_ascii=False)

def block(file, text, before=None):
    s = open(path(file)).read()
    start, end = "/* banks:start (tools/banks.py) */", "/* banks:end */"
    new = f"{start}\n{text}\n{end}"
    if start in s: s = s[:s.index(start)] + new + s[s.index(end) + len(end):]
    elif before: s = s.replace(before, new + "\n" + before, 1)
    else: s += new + "\n"
    open(path(file), "w").write(s)

def write():
    banks = json.load(open(path("banks", "banks.json")))
    css = "\n".join(".b-%s{background-image:url(data:image/png;base64,%s)}" % (s, base64.b64encode(open(path("banks", s + ".png"), "rb").read()).decode()) for s in banks)
    block("assets/app.css", css)
    rows = {s: [n] + ALIASES.get(s, []) for s, n in banks.items()}
    block("assets/logic.js", "  const BANKS = " + json.dumps(rows, ensure_ascii=False, separators=(",", ":")) + ";", before="  function merge(")

if len(sys.argv) > 1: collect(sys.argv[1])
write()
