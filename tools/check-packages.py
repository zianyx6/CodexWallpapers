"""Check that downloadable wallpapers contain exactly their reviewed runtime files."""
import json
from pathlib import Path
from zipfile import ZipFile

ROOT = Path(__file__).resolve().parent.parent
TEXT = {".html", ".css", ".js", ".mjs", ".svg", ".json"}
contract = json.loads((ROOT / "wallpaper-companion/contract.json").read_text("utf-8"))


def compare_package(folder):
    metadata = json.loads((folder / "wallpaper.json").read_text("utf-8"))
    dependency = metadata.get("dependencies", {}).get("liveData")
    if dependency is not None:
        for key in ("id", "protocol", "snapshotVersion"):
            if dependency.get(key) != contract[key]:
                raise ValueError(f"{folder.name}: incompatible {key}")

    expected = set(metadata["runtimeFiles"])
    if not expected or len(expected) != len(metadata["runtimeFiles"]):
        raise ValueError(f"{folder.name}: runtimeFiles must be a non-empty list of unique paths")
    project = json.loads((folder / "project.json").read_text("utf-8"))
    if not {"project.json", project["file"], project["preview"]}.issubset(expected):
        raise ValueError(f"{folder.name}: package needs the project manifest, entry point and cover")
    (archive,) = folder.glob("*.zip")
    with ZipFile(archive) as package:
        seen = set()
        top_dirs = set()
        for info in package.infolist():
            parts = info.filename.rstrip("/").split("/")
            if "\\" in info.filename or ":" in info.filename or any(p in {"", ".", ".."} for p in parts):
                raise ValueError(f"{archive.name}: invalid path {info.filename}")
            top_dirs.add(parts[0])
            if info.is_dir():
                continue
            top, separator, member = info.filename.partition("/")
            if not separator or top in {"", ".", ".."} or member not in expected or member in seen:
                raise ValueError(f"{archive.name}: unexpected or duplicate entry {info.filename}")
            local = folder / member
            if not local.resolve().is_relative_to(folder.resolve()):
                raise ValueError(f"{folder.name}: source escapes the project")
            source = local.read_bytes()
            if info.file_size > 2 * len(source):
                raise ValueError(f"{archive.name}: {member} size differs from the source")
            packed = package.read(info)
            if local.suffix in TEXT:
                source = source.replace(b"\r\n", b"\n")
                packed = packed.replace(b"\r\n", b"\n")
            if source != packed:
                raise ValueError(f"{archive.name}: rebuild after editing {member}")
            seen.add(member)
        if len(top_dirs) != 1 or expected != seen:
            raise ValueError(f"{archive.name}: incomplete wallpaper folder")
    print(f"{archive.name}: verified {len(seen)} files")


for manifest in (ROOT / "wallpapers").glob("*/project.json"):
    compare_package(manifest.parent)
