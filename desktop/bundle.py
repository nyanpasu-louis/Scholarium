"""Bundle the locally installed Windows Python and only the crawler dependencies."""
from importlib.metadata import distribution
from pathlib import Path
import shutil
import sys
from packaging.requirements import Requirement

root = Path(__file__).resolve().parents[1]
target = root / "dist" / "Scholarium" / "engine"
base = Path(sys.base_prefix)
target.mkdir(parents=True, exist_ok=True)
for pattern in ("python.exe", "*.dll", "LICENSE.txt"):
    for path in base.glob(pattern):
        shutil.copy2(path, target)
ignore = shutil.ignore_patterns("site-packages", "__pycache__", "test", "tests", "idlelib", "tkinter", "turtledemo", "ensurepip")
for name in ("DLLs", "Lib"):
    shutil.copytree(base / name, target / name, ignore=ignore, dirs_exist_ok=True)

seen = set()


def bundle(name):
    package = distribution(name)
    key = package.metadata["Name"]
    if key in seen:
        return
    seen.add(key)
    print(key, package.version, flush=True)
    for file in package.files or []:
        if ".." in file.parts or file.suffix == ".pyc" or file.is_absolute():
            continue
        dest = target / "Lib" / "site-packages" / file
        dest.parent.mkdir(parents=True, exist_ok=True)
        shutil.copy2(package.locate_file(file), dest)
    for dep in package.requires or []:
        req = Requirement(dep)
        if not req.marker or req.marker.evaluate():
            bundle(req.name)


for name in ("Flask", "requests", "beautifulsoup4", "trafilatura", "openpyxl", "pdfplumber", "lxml_html_clean"):
    bundle(name)
(target / "src").mkdir(exist_ok=True)
for path in (root / "src").glob("*.py"):
    shutil.copy2(path, target / "src")
(target / "python._pth").write_text(".\nLib\nDLLs\nLib/site-packages\n", encoding="ascii")
