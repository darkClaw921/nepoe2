"""Cache the bilingual PoE2DB 1.0 equipment and gem indexes for prepare_catalog.py."""

from concurrent.futures import ThreadPoolExecutor
from hashlib import sha256
from pathlib import Path
import re
import subprocess
import sys
import time

from lxml import html

EXTRAS = [
    "Jewels",
    "Skill_Gems",
    "Support_Gems",
    "Spirit_Gems",
    "Body_Armours",
    "Boots",
    "Gloves",
    "Helmets",
]


def download(job):
    url, dest = job
    if dest.exists() and dest.stat().st_size:
        return
    time.sleep(0.35)
    try:
        subprocess.run(
            [
                "curl",
                "-fsSL",
                "--compressed",
                "--retry",
                "2",
                "--max-time",
                "35",
                url,
                "-o",
                str(dest) + ".part",
            ],
            check=True,
        )
        Path(str(dest) + ".part").replace(dest)
    except subprocess.CalledProcessError:
        print("Unavailable", url, flush=True)


def path_for(work, url):
    return work / "art" / (sha256(url.encode()).hexdigest() + ".webp")


def categories(db):
    return list(
        dict.fromkeys(
            re.findall(
                'href="/ru/([^"]+)#ModifiersCalc', (db / "Modifiers").read_text()
            )
        )
    )


def collect(work):
    db = work / "db"
    db.mkdir(exist_ok=True, parents=True)
    download(("https://poe2db.tw/ru/Modifiers", db / "Modifiers"))
    pages = categories(db) + EXTRAS
    with ThreadPoolExecutor(3) as ex:
        list(
            ex.map(
                download,
                [
                    (
                        f"https://poe2db.tw/{lang}/{page}",
                        db / (page if lang == "ru" else "us-" + page),
                    )
                    for page in pages
                    for lang in ("ru", "us")
                ],
            )
        )
    (work / "art").mkdir(exist_ok=True)
    urls = set()
    for page in pages:
        tree = html.fromstring((db / page).read_text())
        for a in tree.xpath(
            '//div[@class="col"]/div/div[@class="flex-shrink-0"]/a[img]'
        ):
            if a.get("class", "").split(" ")[0] not in ("whiteitem", "UniqueItems"):
                continue
            url = a.xpath("./img/@src")[0]
            if (
                url.startswith("https://cdn.poe2db.tw/image/Art/2DItems/")
                and url.endswith(".webp")
            ) or (
                url.startswith("https://web.poecdn.com/gen/image/")
                and url.endswith(".png")
            ):
                urls.add(url)
    print("item images", len(urls), flush=True)
    with ThreadPoolExecutor(3) as ex:
        list(ex.map(download, [(url, path_for(work, url)) for url in sorted(urls)]))


if __name__ == "__main__":
    collect(Path(sys.argv[1]))
