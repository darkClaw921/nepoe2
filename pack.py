"""Create an offline version without external requests."""

from pathlib import Path
import base64
import json

html = Path("index.html").read_text()
images = {
    p.stem: "data:image/webp;base64," + base64.b64encode(p.read_bytes()).decode()
    for p in Path("assets").glob("*.webp")
}
images["accountQR"] = (
    "data:image/png;base64,"
    + base64.b64encode(Path("assets/account.png").read_bytes()).decode()
)
for sheet in ("style.css", "assets/build.css", "assets/build-top.css"):
    html = html.replace(
        f'<link rel="stylesheet" href="{sheet}" />',
        "<style>" + Path(sheet).read_text() + "</style>",
    )
for script in (
    "assets/tree.js",
    "assets/build-level.js",
    "app.js",
    "import.js",
    "assets/loot-data.js",
    "assets/qrcode.js",
    "console-sync.js",
    "loot.js",
    "assets/build-model.js",
    "assets/build-import.js",
    "assets/build-ui.js",
    "assets/build-results.js",
    "assets/build-craft.js",
    "assets/build-picker.js",
    "assets/build-top.js",
    "assets/build.js",
    "assets/scanner.js",
    "trade.js",
):
    source = Path(script).read_text().replace("</script", r"<\/script")
    if script == "assets/qrcode.js":
        source = "/*" + Path("assets/qrcode.LICENSE.txt").read_text() + "*/\n" + source
    if script == "assets/build-top.js":
        source = (
            Path("assets/build-presets.js").read_text().replace("</script", r"<\/script")
            + source
        )
    if script == "assets/build-model.js":
        source = (
            Path("assets/build-data.js").read_text().replace("</script", r"<\/script")
            + source
        )
        engine = Path("assets/pob-engine.js").read_text()
        notice = Path("assets/pob.LICENSE.txt").read_text().replace("*/", "* /")
        source = (
            "/*" + notice + "*/\nwindow.inlineEngine=" + json.dumps(engine) + ";\n"
        ).replace("</script", r"<\/script") + source
    if script == "app.js":
        source = "window.inlineAssets=" + json.dumps(images) + ";\n" + source
    html = html.replace(
        f'<script src="{script}"></script>', "<script>" + source + "</script>"
    )
Path("PoE2.html").write_text(html)
