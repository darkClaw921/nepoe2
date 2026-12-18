"""Rebuild the local Russian passive tree snapshot with Python, Pillow and Lua."""

import json, re, subprocess, tempfile, pathlib
from PIL import Image

p = pathlib.Path("assets")
p.mkdir(exist_ok=True)
base = "https://raw.githubusercontent.com/PathOfBuildingCommunity/PathOfBuilding-PoE2/dev/src/TreeData/1_0/"


def fetch(url, path):
    subprocess.run(["curl", "-fsSL", "--retry", "3", url, "-o", path], check=True)


def convert(n):
    def clean(s):
        s = re.sub(r"<[^>]*>|[{}]", "", s)
        return re.sub(r"\[(?:[^\]|]+\|)?([^\]]+)\]", r"\1", s)

    return dict(
        gameId=n.get("id"),
        hash=str(n.get("skill", "")),
        name=clean(n["name"]),
        stats=list(map(clean, n.get("stats", []))),
        icon=icons.get((n.get("activeEffectImage") or n.get("icon", "")).lower()),
    )


with tempfile.TemporaryDirectory() as tmp:
    root = pathlib.Path(tmp)
    fetch(
        "https://poe2db.tw/data/passive-skill-tree/1.0/data_ru.json", root / "tree.json"
    )
    d = json.loads((root / "tree.json").read_text())
    fetch(base + "tree.lua", root / "tree.lua")
    fetch(base + "skills.webp", p / "skills.webp")
    rows = subprocess.check_output(
        [
            "lua",
            "-e",
            'for k,v in pairs(dofile("tree.lua").spriteCoords["skills.webp"]) do print(k,v.x,v.y,v.w,v.h) end',
        ],
        cwd=root,
        text=True,
    )
    fetch(base + "mastery-effect-active.webp", p / "mastery.webp")
    rows += subprocess.check_output(
        [
            "lua",
            "-e",
            'for k,v in pairs(dofile("tree.lua").spriteCoords["mastery-effect-active.webp"]) do print(k,v.x,v.y,v.w,v.h) end',
        ],
        cwd=root,
        text=True,
    )
    icons = {
        k.lower(): list(map(int, v))
        for k, *v in (line.split("\t") for line in rows.splitlines())
    }
    fetch(base + "frame.webp", p / "frame.webp")
    fetch(base + "group-background.webp", p / "ring.webp")
    art_rows = subprocess.check_output(
        [
            "lua",
            "-e",
            """
        local tree = dofile("tree.lua")
        for name, rect in pairs(tree.spriteCoords["frame.webp"]) do
            print(name, rect.x, rect.y, rect.w, rect.h)
        end
        for _,class in pairs(tree.classes) do
            local atlas = tree.spriteCoords["background-"..string.lower(class.name)..".webp"]
            local function emit(id, image)
                local r = atlas[image]
                print(id, r.x, r.y, r.w, r.h)
            end
            emit("hero"..class.integerId, class.background.image)
            for _,asc in pairs(class.ascendancies) do
                emit(asc.internalId, asc.background.image)
            end
        end
    """,
        ],
        cwd=root,
        text=True,
    )
    art = {
        key: list(map(int, values))
        for key, *values in (row.split("\t") for row in art_rows.splitlines())
    }
    nodes = {}
    for k, n in d["nodes"].items():
        if k == "root" or n.get("isBlighted"):
            continue
        a = convert(n)
        if n.get("isAscendancyStart"):
            g = d["groups"][str(n["group"])]
            a["center"] = [g["x"], g["y"]]
        for key in "x y out hideConnection ascendancyName isAscendancyStart classStartIndex isMastery isNotable isKeystone isGenericAttribute isJewelSocket unlockConstraint multipleChoiceParent isFree passivePointsGranted grantedPassivePoints grantedStrength grantedIntelligence grantedDexterity".split():
            if key in n:
                a[key] = n[key]
        a["arcs"] = {
            c["to"]: [c.get("orbitX"), c.get("orbitY")]
            for c in n.get("connections", [])
            if c.get("orbitX") != None
        }
        nodes[k] = a
    names = subprocess.check_output(
        [
            "lua",
            "-e",
            """
    for _, c in ipairs(dofile("tree.lua").classes) do
      print(c.integerId, c.name)
      for _, a in ipairs(c.ascendancies) do print(a.internalId, a.name) end
    end
    """,
        ],
        cwd=root,
        text=True,
    )
    aliases = dict(row.split("\t") for row in names.splitlines())
    classes = {}
    for i, c in enumerate(d["classes"]):
        if i in [0, 5]:
            continue
        slug = c["image"].split("/")[-1].split("Base")[0].lower()
        print(i, slug, flush=True)
        fetch(base + "background-" + slug + ".webp", root / "portrait.webp")
        (p / f"art{i}.webp").write_bytes((root / "portrait.webp").read_bytes())
        Image.open(root / "portrait.webp").crop((375, 150, 1125, 900)).resize(
            (512, 512)
        ).save(p / f"{i}.webp", quality=91)
        asc = {a["id"]: a["name"] for a in c["ascendancies"] if a.get("name")}
        variants = {
            a["id"]: {
                k: convert(d["skillOverrides"][str(v)])
                for k, v in (a.get("overridePairs") or {}).items()
            }
            for a in c["ascendancies"]
            if a.get("overridePairs")
        }
        classes[i] = dict(
            variants=variants,
            name=c["name"],
            base=[c["base_str"], c["base_dex"], c["base_int"]],
            asc=asc,
            overrides={
                k: convert(d["skillOverrides"][str(v)])
                for k, v in (c["overridePairs"] or {}).items()
            },
        )
    print(len(nodes), sum(not a["icon"] for a in nodes.values()))
    (p / "tree.js").write_text(
        "const DATA="
        + json.dumps(
            dict(nodes=nodes, classes=classes, art=art, aliases=aliases),
            ensure_ascii=False,
            separators=(",", ":"),
        )
        + ";"
    )
