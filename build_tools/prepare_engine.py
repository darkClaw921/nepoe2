"""Generate a self-contained, browser-only PoB2 calculator from pinned sources."""

from pathlib import Path
import base64
import gzip
import re
import subprocess
import sys

ROOT = Path(__file__).resolve().parent
ASSETS = ROOT.parent / "assets"
REV = "18719539359dcfdc7a8121d88dbc6c2ca60ad816"


def portable(name, source):
    """Translate the few nonstandard LuaJIT extensions in this revision to Lua 5.2."""
    if name == "Launch.lua":
        # The desktop engine allows memory to quadruple. The browser worker has
        # a fixed memory ceiling, so collect unused tables incrementally sooner.
        source = source.replace(
            'collectgarbage("setpause", 400)',
            'collectgarbage("setpause", 130)\ncollectgarbage("setstepmul", 450)',
        )
        source = source.replace(
            "if not self.devMode and not firstRunFile then", "if false then"
        )
    if source.startswith("#@"):
        source = "--" + source
    if name == "Classes/Item.lua":
        lines = source.splitlines(keepends=True)
        for skip, end in [(770, 788), (1728, 1792), (1740, 1790)]:
            assert (
                lines[skip - 1].strip() == "continue"
                and lines[end - 1].strip() == "end"
            )
            lines[skip - 1] = f"goto next_{skip}\n"
            lines[end - 1] = f"::next_{skip}::\n" + lines[end - 1]
        source = "".join(lines)
    if name == "Modules/CalcOffence.lua":
        # Expose the actual per-type modifiers used for a hit in MAIN.
        # PoB normally builds a separate CALCS environment just to display them.
        marker = "local more = skillModList:More(cfg, unpack(modNames))"
        assert source.count(marker) == 1
        source = source.replace(
            marker,
            marker
            + """
        output[damageType.."HitIncreased"] = (inc - 1) * 100
        output[damageType.."HitMore"] = more""",
        )
    if name == "Modules/BuildExportPoE2.lua":
        source = source.replace(
            "if not activeGem then continue end", "if activeGem then"
        )
        source = source.replace(
            "\n\t\tend\n\tend\n\treturn out\nend\n\n-- additional_text",
            "\n\t\tend end\n\tend\n\treturn out\nend\n\n-- additional_text",
        )
    source = source.replace("or tradeName)?.:lower()", "or tradeName):lower()")
    source = source.replace(
        "|_, key| -> skillCfg.skillCond[key] or cfg.skillCond[key]",
        "function(_, key) return skillCfg.skillCond[key] or cfg.skillCond[key] end",
    )
    source = re.sub(
        r"([\w.]+(?:\[\w+\])?)\?\.(\[\w+(?:\[\w+\])?\]|\w+)",
        lambda m: f"({m[1]} or {{}})" + ("" if m[2].startswith("[") else ".") + m[2],
        source,
    )
    source = re.sub(r"(\w+) ([+-])= 1 (?=end|elseif)", r"\1 = \1 \2 1 ", source)
    source = re.sub(
        r"(?m)^(\s*)([\w.]+(?:\[\w+\])?) ([-+]|\.\.)= (.+)$",
        r"\1\2 = \2 \3 (\4)",
        source,
    )
    return source


def sources(work):
    pob = work / "pob"
    assert (
        subprocess.check_output(
            ["git", "rev-parse", "HEAD"], cwd=pob, text=True
        ).strip()
        == REV
    )
    for d in ("Classes", "Modules", "TreeData/1_0", "Data"):
        for path in sorted((pob / "src" / d).rglob("*.lua")):
            name = path.relative_to(pob / "src").as_posix()
            # PoB tooltip dictionaries and live trading are never used by MAIN.
            if (
                name.startswith("Data/StatDescriptions/")
                or name == "Data/QueryMods.lua"
            ):
                continue
            yield (
                name,
                portable(name, path.read_text())
                if d in ("Classes", "Modules")
                else path.read_text(),
            )
    for name in (
        "HeadlessWrapper.lua",
        "Launch.lua",
        "GameVersions.lua",
        "_SimpleGraphic.def.lua",
    ):
        yield name, portable(name, (pob / "src" / name).read_text())
    for name in (
        "xml.lua",
        "base64.lua",
        "dkjson.lua",
        "sha1/init.lua",
        "sha1/common.lua",
        "sha1/bit32_ops.lua",
    ):
        path = pob / "runtime/lua" / name
        if path.exists():
            yield (
                name,
                path.read_text().replace(
                    "local _ENV = nil", "local table=table; local _ENV = nil"
                ),
            )
    yield "planner.lua", (ROOT / "planner.lua").read_text()


def generate(work):
    target = work / "calc"
    target.mkdir(exist_ok=True)
    archive = bytearray()
    for name, code in sources(work):
        dest = target / name
        dest.parent.mkdir(exist_ok=True, parents=True)
        dest.write_text(code)
        contents = code.encode()
        archive.extend(f"{name}\t{len(contents)}\n".encode())
        archive.extend(contents)
    packed = base64.b64encode(
        gzip.compress(bytes(archive), compresslevel=8, mtime=0)
    ).decode()
    license = (
        pob_license(work)
        + "\nLua 5.2.4\n"
        + (work / "lua-5.2.4" / "src" / "lua.h")
        .read_text()
        .rsplit("/*", 1)[-1]
        .split("*/")[0]
        .strip("*")
    )
    license += (
        "\n\nEmscripten 4.0.21\n"
        + (work / "emsdk/upstream/emscripten/LICENSE").read_text()
    )
    (ASSETS / "pob.LICENSE.txt").write_text(
        "\n".join(line.rstrip() for line in license.rstrip().splitlines()) + "\n"
    )
    worker = (
        "// Path of Building Community PoE2 "
        + REV
        + " and Lua 5.2.4. See pob.LICENSE.txt.\n"
    )
    worker += (work / "wasm.js").read_text() + "\nlet packedSources='" + packed + "';\n"
    # file:// allows a classic sibling script, but disallows constructing
    # a Worker from a sibling file directly. Export the same function as text.
    worker = (
        "function bundledPobEngine() {\n" + worker + (ROOT / "worker.js").read_text()
    )
    worker += """
}
if (typeof document !== "undefined") {
  window.inlineEngine = "(" + bundledPobEngine.toString() + ")();";
} else bundledPobEngine();
"""
    (ASSETS / "pob-engine.js").write_text(worker)
    print("PoB worker", len(worker))


def pob_license(work):
    return (work / "pob" / "LICENSE.md").read_text()


if __name__ == "__main__":
    generate(Path(sys.argv[1]).resolve())
