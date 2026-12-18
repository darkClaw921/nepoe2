"""Collect Russian base names from PoE2DB item pages for offline previews."""
from urllib.parse import unquote
import html
import json
import re
import subprocess
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

PAGES = """Amulets Belts Body_Armours Boots Bows Bucklers Charms Crest_Shields
Crossbows Daggers Foci Gloves Helmets Jewels Life_Flasks Mana_Flasks One_Hand_Maces
One_Hand_Swords Quarterstaves Quivers Rings Sceptres Spears Staves Talismans Targes
Tower_Shields Traps Two_Hand_Maces Two_Hand_Swords Wands Stackable_Currency Waystones
Flails Claws One_Hand_Axes Two_Hand_Axes Relics Map_Fragments Tablet Augment
Omen Trial_Coins Pinnacle_Keys Vault_Keys Liquid_Emotions Quest_Items""".split()


def collect(page, language="ru"):
    data = subprocess.check_output(["curl", "-fsSL", "--retry", "2", "--max-time", "18",
                                    f"https://poe2db.tw/{language}/" + page]).decode()
    style = "item_currency StackableCurrency" if page in ("Stackable_Currency","Liquid_Emotions") else 'whiteitem [^"]+'
    if language == "us":
        pairs = re.findall(r'<a [^>]*href="([^"/]+)">(?:<img [^>]+>)?([^<]+)</a>', data)
        return page.replace("_", " "), {html.unescape(unquote(key).replace("_"," ")): html.unescape(name).strip() for key,name in pairs if name.strip()}
    if page == "Quest_Items":
        style = "questitem QuestItem"
    elif page not in ("Stackable_Currency", "Liquid_Emotions"):
        style = re.escape(re.search(r'<a class="(whiteitem [^"]+)" data-hover="[^"]+/Poe_Data_BaseItemTypes_hover/', data)[1])
    pairs = re.findall(r'<a class="' + style + r'" data-hover="[^"]+/Poe_Data_BaseItemTypes_hover/[^"]+" href="([^"]+)">(?:<img [^>]+>)?([^<]+)</a>', data)
    names = {html.unescape(unquote(key).replace("_", " ")): html.unescape(name) for key,name in pairs}
    if not names:
        raise ValueError(page)
    print(page,style, len(names), list(names.items())[:1],flush=True)
    return page.replace("_"," "),names


def resolve_names(catalog):
    # URL slugs omit punctuation that matters for exact BaseType matches.
    pages = PAGES[:PAGES.index("Relics")] + ["Liquid_Emotions"]
    with ThreadPoolExecutor(max_workers=4) as pool:
        names = dict(pool.map(lambda page: collect(page, "us"), pages))
    names["Stackable Currency"].update(names.pop("Liquid Emotions"))
    for kind, english in names.items():
        def exact(key):
            name = english.get(key, key)
            clean = lambda value: re.sub("[^a-z0-9]", "", value.lower())
            return name if clean(key) == clean(name) else key
        catalog[kind] = {exact(key): ru for key, ru in catalog[kind].items()}


if __name__ == "__main__":
    with ThreadPoolExecutor(max_workers=4) as pool:
        catalog = dict(pool.map(collect, PAGES))
    catalog["Stackable Currency"].update(catalog.pop("Liquid Emotions"))
    catalog["Uncut Gems"] = {
        "Uncut Skill Gem": "Неогранённый камень умения",
        "Uncut Spirit Gem": "Неогранённый камень духа",
        "Uncut Support Gem": "Неогранённый камень поддержки",
    }
    resolve_names(catalog)
    Path("assets/loot-data.js").write_text("const LOOT_BASES=" + json.dumps(catalog,ensure_ascii=False) + ";\n")
