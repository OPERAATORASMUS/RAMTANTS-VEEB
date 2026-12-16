#!/usr/bin/env python3
"""Build the optimized static gallery from the archived original photographs.

Requires macOS `sips`. Originals are read from `originaalid/` and are never
modified. Run `python3 scripts/build_gallery.py` after adding or replacing JPGs.
"""

from __future__ import annotations

import argparse
import json
import subprocess
import tempfile
from concurrent.futures import ThreadPoolExecutor, as_completed
from pathlib import Path


ROOT = Path(__file__).resolve().parents[1]
ORIGINALS = ROOT / "originaalid"
OUTPUT = ROOT / "images"
MANIFEST = ROOT / "photos.json"
SCRIPT_MANIFEST = ROOT / "photos.js"
PHOTO_LAYOUT = ROOT / "photo-layout.json"
CONFIG = OUTPUT / ".processing.json"
CATEGORIES = {
    "urituse": ("üritus", "Üritus"),
    "labimangu": ("läbimäng", "Läbimäng"),
}


def collect_sources() -> dict[str, list[Path]]:
    found: dict[str, list[Path]] = {}
    for slug, (folder_name, _) in CATEGORIES.items():
        folder = ORIGINALS / slug
        if not folder.is_dir():
            raise SystemExit(f"Puudub originaalide kaust: {folder}")
        paths = sorted(p for p in folder.iterdir() if p.is_file() and p.suffix.lower() == ".jpg")
        if not paths:
            raise SystemExit(f"Kaustas pole JPG-faile: {folder}")
        found[slug] = paths
    return found


def remove_stale_jpegs(folder: Path, keep: set[str]) -> None:
    if not folder.exists():
        return
    for path in folder.glob("*.jpg"):
        if path.name not in keep:
            path.unlink()


def run_sips(source: Path, target: Path, max_edge: int, quality: int) -> None:
    target.parent.mkdir(parents=True, exist_ok=True)
    subprocess.run(
        [
            "/usr/bin/sips",
            "-s", "format", "jpeg",
            "-s", "formatOptions", str(quality),
            "-Z", str(max_edge),
            str(source), "--out", str(target),
        ],
        check=True,
        stdout=subprocess.DEVNULL,
        stderr=subprocess.PIPE,
    )


def build_photo_layout(source_groups: dict[str, list[Path]]) -> dict[str, dict[str, dict[str, float]]]:
    newest_thumb = max(
        (OUTPUT / "thumbs" / slug / source.name).stat().st_mtime
        for slug, sources in source_groups.items()
        for source in sources
    )
    try:
        previous = json.loads(PHOTO_LAYOUT.read_text(encoding="utf-8"))
        previous_keys_match = all(
            set(previous.get(slug, {})) == {source.name for source in sources}
            for slug, sources in source_groups.items()
        )
        layout_is_current = previous_keys_match and PHOTO_LAYOUT.stat().st_mtime >= newest_thumb
    except (OSError, json.JSONDecodeError):
        layout_is_current = False

    if not layout_is_current:
        script = ROOT / "scripts" / "photo_layout.swift"
        with tempfile.TemporaryDirectory(prefix="ramtants-layout-") as temp_dir:
            executable = Path(temp_dir) / "photo-layout"
            subprocess.run(
                ["swiftc", "-framework", "Vision", "-framework", "ImageIO", str(script), "-o", str(executable)],
                cwd=ROOT,
                check=True,
            )
            subprocess.run([str(executable)], cwd=ROOT, check=True)

    return json.loads(PHOTO_LAYOUT.read_text(encoding="utf-8"))


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--max-edge", type=int, default=2200, help="Full image maximum side in pixels (default: 2200)")
    parser.add_argument("--quality", type=int, default=88, help="Full JPEG quality from 1 to 100 (default: 88)")
    parser.add_argument("--thumb-edge", type=int, default=1200, help="Preview maximum side in pixels (default: 1200)")
    parser.add_argument("--thumb-quality", type=int, default=88, help="Preview JPEG quality from 1 to 100 (default: 88)")
    parser.add_argument("--workers", type=int, default=4, help="Parallel image workers (default: 4)")
    args = parser.parse_args()
    if not all(1 <= q <= 100 for q in (args.quality, args.thumb_quality)):
        parser.error("JPEG quality must be between 1 and 100")

    source_groups = collect_sources()
    OUTPUT.mkdir(exist_ok=True)
    settings = {
        "max_edge": args.max_edge,
        "quality": args.quality,
        "thumb_edge": args.thumb_edge,
        "thumb_quality": args.thumb_quality,
    }
    try:
        previous_settings = json.loads(CONFIG.read_text(encoding="utf-8"))
    except (OSError, json.JSONDecodeError):
        previous_settings = None
    previous_settings = previous_settings or {}
    full_settings_changed = any(
        previous_settings.get(key) != settings[key]
        for key in ("max_edge", "quality")
    )
    thumb_settings_changed = any(
        previous_settings.get(key) != settings[key]
        for key in ("thumb_edge", "thumb_quality")
    )

    tasks: list[tuple[str, Path, Path, Path, bool, bool]] = []
    for slug, sources in source_groups.items():
        names = {path.name for path in sources}
        if len(names) != len(sources):
            raise SystemExit(f"Failinimed korduvad kaustas originaalid/{slug}")
        full_folder = OUTPUT / slug
        thumb_folder = OUTPUT / "thumbs" / slug
        remove_stale_jpegs(full_folder, names)
        remove_stale_jpegs(thumb_folder, names)
        for source in sources:
            full = full_folder / source.name
            thumb = thumb_folder / source.name
            needs_full = full_settings_changed or not full.exists()
            needs_thumb = thumb_settings_changed or not thumb.exists()
            if full.exists() and full.stat().st_mtime < source.stat().st_mtime:
                needs_full = True
            if thumb.exists() and thumb.stat().st_mtime < source.stat().st_mtime:
                needs_thumb = True
            if needs_full or needs_thumb:
                tasks.append((slug, source, full, thumb, needs_full, needs_thumb))

    total = sum(len(paths) for paths in source_groups.values())
    print(f"Pilte kokku: {total}; täissuuruses pilte uuendada: {sum(task[4] for task in tasks)}; eelvaateid uuendada: {sum(task[5] for task in tasks)}")
    completed = 0
    with ThreadPoolExecutor(max_workers=max(1, args.workers)) as pool:
        futures = {}
        for _, source, full, thumb, needs_full, needs_thumb in tasks:
            if needs_full:
                futures[pool.submit(run_sips, source, full, args.max_edge, args.quality)] = source
            if needs_thumb:
                futures[pool.submit(run_sips, source, thumb, args.thumb_edge, args.thumb_quality)] = source
        for future in as_completed(futures):
            source = futures[future]
            future.result()
            completed += 1
            if completed % 100 == 0 or completed == len(futures):
                print(f"Töötlus: {completed}/{len(futures)} faili")

    photo_layout = build_photo_layout(source_groups)
    manifest: dict[str, object] = {"categories": {}}
    category_data: dict[str, list[dict[str, str]]] = {}
    for slug, sources in source_groups.items():
        category_data[slug] = [
            {
                "name": source.name,
                "src": f"images/{slug}/{source.name}",
                "thumb": f"images/thumbs/{slug}/{source.name}",
                **photo_layout.get(slug, {}).get(source.name, {"width": 900.0, "height": 600.0, "focusX": 0.5, "focusY": 0.5}),
            }
            for source in sources
        ]
    manifest["categories"] = category_data
    serialized_manifest = json.dumps(manifest, ensure_ascii=False, indent=2)
    MANIFEST.write_text(serialized_manifest + "\n", encoding="utf-8")
    SCRIPT_MANIFEST.write_text(f"window.RAMTANTS_PHOTOS = {serialized_manifest};\n", encoding="utf-8")
    CONFIG.write_text(json.dumps(settings, indent=2) + "\n", encoding="utf-8")

    bytes_full = sum(p.stat().st_size for slug in CATEGORIES for p in (OUTPUT / slug).glob("*.jpg"))
    bytes_thumbs = sum(p.stat().st_size for p in (OUTPUT / "thumbs").glob("**/*.jpg"))
    print(f"Valmis. Täissuuruses pildid: {bytes_full / 1024**2:.1f} MB; eelvaated: {bytes_thumbs / 1024**2:.1f} MB")


if __name__ == "__main__":
    main()
