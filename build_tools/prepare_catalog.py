"""Build the local PoE 2 equipment, skill and modifier indexes and WebP sheets."""

from collections import defaultdict, Counter
from hashlib import sha256
from pathlib import Path
from urllib.parse import unquote
from lxml import html as dom
from PIL import Image
import html
import json
import re
import subprocess
import sys
from concurrent.futures import ThreadPoolExecutor
from fetch_db import EXTRAS, categories, download, path_for

ROOT = Path(__file__).resolve().parent
ASSETS = ROOT.parent / "assets"
PREFIX = "Metadata/Items/Gems/SkillGem"


def clean(s):
    s = re.sub(r"<br\s*/?>", "\n", s)
    return (
        html.unescape(re.sub("<[^>]*>", "", s))
        .strip()
        .replace("—", "-")
        .replace("–", "-")
        .replace("\xa0", " ")
        .replace("−", "-")
    )


def norm(s):
    return re.sub("[^a-z0-9]", "", unquote(s).lower())


def code(s):
    return sha256(s.encode()).hexdigest()[:12]


def compact(d):
    return {k: v for k, v in d.items() if v not in (None, "", [], {}, False)}


def lines(el, cls):
    return "\n".join(
        clean(dom.tostring(d, encoding="unicode", with_tail=False))
        for d in el.xpath(f'.//div[@class="{cls}"]')
    )


def data(page):
    parts = page.split("new ModsView(", 1)
    return json.JSONDecoder().raw_decode(parts[1])[0] if len(parts) > 1 else {}


def records(page):
    result = {}
    for box in dom.fromstring(page).xpath(
        '//div[@class="col"]/div/div[contains(@class,"flex-grow")]'
    ):
        icons = box.getparent().xpath('./div[@class="flex-shrink-0"]/a[img]')
        if not icons:
            continue
        anchor = icons[0]
        kind = anchor.get("class", "").split(" ")[0]
        icon = anchor.xpath("./img/@src")[0]
        href = anchor.get("href", "").split("/")[-1]
        if not href or not box.xpath(".//a"):
            continue
        name = box.xpath(".//a")[0].text_content().strip()
        item = dict(name=name, icon=icon, href=href)
        if kind == "whiteitem":
            item.update(
                typ="base",
                implicit=lines(box, "implicitMod"),
                req=lines(box, "requirements"),
            )
        elif kind == "UniqueItems":
            title = box.xpath('.//span[@class="uniqueName"]')
            base = box.xpath('.//span[@class="uniqueTypeLine"]')
            if not title or not base:
                continue
            item.update(
                typ="unique",
                name=title[0].text_content(),
                base=base[0].text_content(),
                implicit=lines(box, "implicitMod"),
                explicit=lines(box, "explicitMod"),
                req=lines(box, "requirements"),
            )
        elif kind.startswith("gem"):
            divs = box.xpath("./div")
            if len(divs) < 2:
                continue
            desc = box.text_content()
            for node in divs:
                desc = desc.removeprefix(node.text_content())
            item.update(typ="gem", tags=divs[1].text_content(), desc=desc.strip())
        else:
            continue
        result[href] = item
    return result


def modifier_pair(a, b, source):
    sg = tuple(
        a.get(k) for k in ("ModFamilyList", "ModGenerationTypeID", "Level", "Code")
    )
    assert sg == tuple(
        b.get(k) for k in ("ModFamilyList", "ModGenerationTypeID", "Level", "Code")
    )
    return compact(
        dict(
            ru=clean(a["str"]),
            en=clean(b["str"]),
            families=b.get("ModFamilyList"),
            side=int(a["ModGenerationTypeID"]),
            lvl=int(a["Level"]),
            name=clean(a.get("Name", "")),
            english=clean(b.get("Name", "")),
            tags=b.get("fossil_no"),
            source=source if source != "normal" else None,
            weight=int(a["DropChance"])
            if str(a.get("DropChance", "")).isdigit() and int(a["DropChance"]) > 1
            else None,
            add=b.get("adds_no"),
            block=[tag for tag in b.get("spawn_no", []) if tag.startswith("no_")],
        )
    )


def read_pages(work):
    db = work / "db"
    pools = {}
    mods = {}
    cards = defaultdict(dict)
    pages = categories(db)
    for page in pages + EXTRAS:
        ru, en = [(db / f).read_text() for f in (page, "us-" + page)]
        if page in pages:
            pools[page] = []
            a, b = data(ru), data(en)
            assert a.get("normal") and b.get("normal"), page
            for src, rows in a.items():
                if (
                    not rows
                    or not isinstance(rows, list)
                    or not isinstance(rows[0], dict)
                    or "str" not in rows[0]
                ):
                    continue
                for n, x in enumerate(rows):
                    y = b[src][n]
                    if x.get("Code") and x["Code"] != y.get("Code"):
                        y = next(
                            (t for t in b[src] if t.get("Code") == x["Code"]), None
                        )
                        if not y:
                            continue
                    mod = modifier_pair(x, y, src)
                    ident = code(json.dumps(mod, sort_keys=True))
                    mods[ident] = mod
                    if ident not in pools[page]:
                        pools[page].append(ident)
        rus = records(ru)
        for href, eng in records(en).items():
            if href not in rus:
                continue
            loc = rus[href]
            if loc["typ"] != eng["typ"]:
                continue
            rec = (eng, loc, page)
            for key in {norm(eng["name"]), norm(href)}:
                if not key:
                    continue
                table = cards[eng["typ"]]
                if (
                    key not in table
                    or (page in pages and eng["typ"] == "base")
                    or (eng["typ"] == "gem" and page in EXTRAS)
                ):
                    table[key] = rec
    return pools, mods, cards


def gems(work, cards):
    raw = json.loads((work / "gems.json").read_text())
    grants = json.loads((work / "grants.json").read_text())
    table = {}
    missing = []
    for ident, g in sorted(raw.items()):
        key = ident.removeprefix(PREFIX)
        support = g["gemType"] == "Support"
        pair = cards.get(norm(g["name"])) or cards.get(norm(g.get("baseTypeName", "")))
        if not pair:
            if g["Tier"] or support:
                missing.append(g["name"])
            continue
        en, ru, page = pair
        if not support and g["Tier"] == 0 and "Unique" in key:
            continue
        table[key] = compact(
            dict(
                en=g["name"],
                ru=ru["name"],
                type=g["gemType"],
                tier=g["Tier"],
                desc=ru["desc"],
                tags=ru["tags"],
                descriptionEnglish=en["desc"],
                icon=ru["icon"],
                family=g.get("gemFamily"),
                weapon=g.get("weaponRequirements"),
                stat=[g["reqStr"], g["reqDex"], g["reqInt"]],
                max=g["naturalMaxLevel"],
                game=g["gameId"].split("/")[-1],
                effect=g["grantedEffectId"],
                grant=grants.get(ident),
                url=en["href"],
            )
        )
    print(
        "gems",
        Counter(g["type"] for g in table.values()),
        "unmatched",
        len(missing),
        missing[:15],
    )
    return table


def items(work, cards, pools):
    table = {}
    misses = []
    named = defaultdict(list)
    for ident, item in sorted(json.loads((work / "items.json").read_text()).items()):
        name = item["name"]
        pair = cards["base"].get(norm(name))
        if not pair:
            misses.append(name)
            continue
        eng, ru, page = pair
        if item["type"] == "Belt":
            page = "Belts"
        if item["type"] == "Jewel":
            page = name.replace(" ", "_")
        if page not in pools:
            misses.append(name)
            continue
        tags = item["tags"]
        req = item["req"] or {}
        if any(tags.get(k) for k in ["demigods"]) or "VerisiumUnique" in ident:
            continue
        implicit = item.get("implicit", "")
        local = ru["implicit"]
        # The amulet bases have a single rolled skill, not a simultaneous
        # grant of every entry in the data file.
        choices = []
        if "{variant:" in implicit:
            common = []
            for line in implicit.splitlines():
                if line.startswith("{variant:"):
                    skill = line.split("Grants Skill: Level (1-20) ")[1]
                    eng, loc, _ = cards["gem"][norm(skill)]
                    assert loc["name"] in local and eng["name"] == skill
                    choices.append([skill, loc["name"]])
                else:
                    common.append(line)
            implicit = "\n".join(common)
            local = "\n".join(
                line
                for line in local.splitlines()
                if not line.startswith("Дарует умение:")
            )
        key = ident.split("/")[-1]
        assert key not in table
        table[key] = compact(
            dict(
                en=name,
                ru=ru["name"],
                url=eng["href"],
                baseId=ident,
                page=page,
                icon=ru["icon"],
                type="Quarterstaff"
                if item.get("subType") == "Warstaff"
                else item["type"],
                two=tags.get("twohand"),
                level=req.get("level", 1),
                req=[req.get(s, 0) for s in ("str", "dex", "int")],
                weapon=item.get("weapon"),
                armour=item.get("armour"),
                implicit=implicit,
                implicitRu=local if implicit else "",
                choices=choices,
                spirit=item.get("spirit"),
                flask=item.get("flask"),
                charm=item.get("charm"),
                quality=item.get("quality"),
                sockets=item.get("socketLimit"),
                block=[i for i in tags if i.startswith("no_")],
                special=tags.get("not_for_sale"),
            )
        )
        named[norm(name)].append(key)
    unique = {}
    for eng, ru, page in sorted(
        cards["unique"].values(), key=lambda pair: pair[0]["href"]
    ):
        ids = named[norm(eng["base"])]
        if not ids or not eng["explicit"]:
            continue
        req = re.search(r"Level (\d+)", eng["req"])
        key = eng["href"]
        unique[key] = compact(
            dict(
                en=eng["name"],
                ru=ru["name"],
                base=ids[0],
                url=key,
                icon=ru["icon"],
                level=int(req[1]) if req else table[ids[0]].get("level", 1),
                implicit=eng["implicit"],
                implicitRu=ru["implicit"],
                explicit=eng["explicit"],
                explicitRu=ru["explicit"],
            )
        )
    print(
        "items",
        len(table),
        "unmatched",
        len(misses),
        misses[:12],
        "unique",
        len(unique),
    )
    print("pages with no items", set(pools) - set(i["page"] for i in table.values()))
    return table, unique


def render(work, groups, dest, size):
    urls = sorted({entry["icon"] for group in groups for entry in group.values()})
    print(dest, len(urls), flush=True)
    if dest == "build-gems":
        with ThreadPoolExecutor(3) as ex:
            list(
                ex.map(
                    download,
                    [
                        (u, path_for(work, u))
                        for u in urls
                        if u.startswith("https://cdn.poe2db.tw/image/")
                    ],
                )
            )
    sheet = Image.new("RGBA", (size * 32, size * ((len(urls) + 31) // 32)))
    pos = {}
    for i, url in enumerate(urls):
        path = path_for(work, url)
        if path.exists():
            icon = Image.open(path).convert("RGBA")
            icon.thumbnail((size - 2, size - 2), Image.Resampling.LANCZOS)
            sheet.alpha_composite(
                icon,
                (
                    size * (i % 32) + (size - icon.width) // 2,
                    size * (i // 32) + (size - icon.height) // 2,
                ),
            )
            pos[url] = i
        else:
            print("missing image", url)
    for table in groups:
        for entry in table.values():
            entry["icon"] = pos.get(entry["icon"], -1)
    sheet.save(ASSETS / (dest + ".webp"), quality=84, method=5)


def currencies(work):
    path = work / "db" / "Currency_Tab"
    download(("https://poe2db.tw/ru/Currency_Tab", path))
    names = {
        "exalt": "Exalted_Orb",
        "chaos": "Chaos_Orb",
        "regal": "Regal_Orb",
        "divine": "Divine_Orb",
        "fracture": "Fracturing_Orb",
        "alchemy": "Orb_of_Alchemy",
        "augment": "Orb_of_Augmentation",
        "transmute": "Orb_of_Transmutation",
        "annul": "Orb_of_Annulment",
    }
    links = {
        prefix + slug: key + str(i)
        for i, prefix in enumerate(("", "Greater_", "Perfect_"))
        for key, slug in names.items()
    }
    output = {}
    for el in dom.fromstring(path.read_text()).xpath(
        '//div[@class="flex-shrink-0"]/a[img]'
    ):
        slug = el.get("href")
        if slug not in links:
            continue
        image = el.xpath("./img/@src")[0]
        if not image.startswith("https://cdn.poe2db.tw/image/Art/2DItems/Currency/"):
            continue
        output[links[slug]] = {"icon": image, "url": slug}
    with ThreadPoolExecutor(3) as ex:
        list(
            ex.map(
                download,
                [
                    (url, path_for(work, url))
                    for url in {row["icon"] for row in output.values()}
                ],
            )
        )
    return output


def generate(work):
    subprocess.run(
        [work / "lua-5.2.4/src/lua", ROOT / "dump.lua"], cwd=work / "calc", check=True
    )
    pools, mods, cards = read_pages(work)
    gem = gems(work, cards["gem"])
    base, unique = items(work, cards, pools)
    orbs = currencies(work)
    catalog = dict(
        orbs=orbs,
        jewelSlots=json.loads((work / "jewels.json").read_text()),
        pools=pools,
        mods=mods,
        gems=gem,
        bases=base,
        uniques=unique,
    )
    (work / "catalog.json").write_text(json.dumps(catalog, ensure_ascii=False))
    if "--dry" in sys.argv:
        return
    render(work, [gem], "build-gems", 64)
    render(work, [base, unique, orbs], "build-items", 80)
    data = json.dumps(catalog, ensure_ascii=False, separators=(",", ":"))
    (ASSETS / "build-data.js").write_text(
        "// GGG · PoE2DB · Path of Building Community · 1.0\nwindow.BUILD_DB="
        + data
        + ";\n"
    )
    print("catalog", len(data), "mods", len(mods))


if __name__ == "__main__":
    generate(Path(sys.argv[1]).resolve())
