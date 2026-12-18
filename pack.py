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
html = html.replace(
    '<link rel="stylesheet" href="style.css" />',
    "<style>" + Path("style.css").read_text() + "</style>",
)
for script in (
    "assets/tree.js",
    "app.js",
    "import.js",
    "assets/loot-data.js",
    "assets/qrcode.js",
    "console-sync.js",
    "loot.js",
    "trade.js",
):
    source = Path(script).read_text().replace("</script", r"<\/script")
    if script == "assets/qrcode.js":
        source = "/*" + Path("assets/qrcode.LICENSE.txt").read_text() + "*/\n" + source
    if script == "app.js":
        source = "window.inlineAssets=" + json.dumps(images) + ";\n" + source
    html = html.replace(
        f'<script src="{script}"></script>', "<script>" + source + "</script>"
    )
Path("PoE2.html").write_text(html)
