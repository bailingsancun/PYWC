"""Stand-alone structural and contract validation for compact gallery GLBs."""

from __future__ import annotations

import argparse
import json
import struct
import sys
from pathlib import Path


SCRIPT_DIR = Path(__file__).resolve().parent
if str(SCRIPT_DIR) not in sys.path:
    sys.path.insert(0, str(SCRIPT_DIR))

from contract import (  # noqa: E402
    ANCHOR_FIELDS,
    COLLISION_COUNT_RANGE,
    EXPECTED_COUNTS,
    FILE_SIZE_BUDGET_BYTES,
    OUTPUT_FILENAMES,
    expected_anchor_metadata,
    expected_anchor_names,
)


GLB_MAGIC = b"glTF"
JSON_CHUNK = 0x4E4F534A
MAX_DIRECTIONAL_INTENSITY = 5.0
MAX_SPOT_INTENSITY = 2_000.0


def parse_args() -> argparse.Namespace:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("paths", nargs="+", type=Path, help="GLB files or directories containing GLBs")
    parser.add_argument("--report", type=Path)
    parser.add_argument("--require-complete", action="store_true", help="Require all desktop and mobile files")
    return parser.parse_args()


def discover(paths) -> list[Path]:
    files = []
    for path in paths:
        path = path.resolve()
        if path.is_dir():
            files.extend(sorted(path.glob("*.glb")))
        elif path.suffix.lower() == ".glb":
            files.append(path)
    return list(dict.fromkeys(files))


def read_glb_json(path: Path) -> dict:
    with path.open("rb") as handle:
        header = handle.read(12)
        if len(header) != 12:
            raise ValueError("file is shorter than the GLB header")
        magic, version, declared_length = struct.unpack("<4sII", header)
        if magic != GLB_MAGIC:
            raise ValueError("invalid GLB magic")
        if version != 2:
            raise ValueError(f"unsupported GLB version {version}")
        actual_length = path.stat().st_size
        if declared_length != actual_length:
            raise ValueError(f"declared length {declared_length} != file length {actual_length}")
        chunk_header = handle.read(8)
        if len(chunk_header) != 8:
            raise ValueError("missing JSON chunk")
        chunk_length, chunk_type = struct.unpack("<II", chunk_header)
        if chunk_type != JSON_CHUNK:
            raise ValueError("first GLB chunk is not JSON")
        payload = handle.read(chunk_length).rstrip(b" \t\r\n\0")
        return json.loads(payload.decode("utf-8"))


def get_accessor_count(document, accessor_index) -> int:
    try:
        return int(document["accessors"][accessor_index].get("count", 0))
    except (IndexError, KeyError, TypeError, ValueError):
        return 0


def primitive_triangles(document, primitive) -> int:
    mode = int(primitive.get("mode", 4))
    count = get_accessor_count(document, primitive.get("indices")) if "indices" in primitive else get_accessor_count(
        document, primitive.get("attributes", {}).get("POSITION")
    )
    if mode == 4:
        return count // 3
    if mode in {5, 6}:
        return max(0, count - 2)
    return 0


def classify_filename(name: str):
    for key, filename in OUTPUT_FILENAMES.items():
        if name == filename:
            return key
    return None


def validate_file(path: Path) -> dict:
    messages = []

    def emit(severity, code, message):
        messages.append({"severity": severity, "code": code, "message": message})

    try:
        document = read_glb_json(path)
    except (OSError, ValueError, json.JSONDecodeError, UnicodeDecodeError) as exc:
        return {
            "path": str(path),
            "ok": False,
            "errors": 1,
            "warnings": 0,
            "stats": {},
            "messages": [{"severity": "error", "code": "glb-invalid", "message": str(exc)}],
        }

    asset_key = classify_filename(path.name)
    if asset_key:
        budget = FILE_SIZE_BUDGET_BYTES[asset_key]
        if path.stat().st_size > budget:
            emit("error", "file-size-budget", f"{path.stat().st_size} bytes exceed {budget} byte budget.")
    else:
        emit("warning", "filename-unrecognized", "Filename is outside the compact gallery runtime manifest.")

    nodes = document.get("nodes", [])
    named_nodes = [(str(node.get("name", "")), node) for node in nodes]
    node_names = [name for name, _ in named_nodes]
    leaked_bake_nodes = [name for name in node_names if name.startswith("CSG_L3_BAKE_")]
    if leaked_bake_nodes:
        emit(
            "error",
            "bake-light-runtime-leak",
            f"Cycles-only lights leaked into GLB: {', '.join(leaked_bake_nodes[:20])}",
        )
    duplicate_names = sorted({name for name in node_names if name and node_names.count(name) > 1})
    if duplicate_names:
        emit("error", "node-name-duplicate", f"Duplicate node names: {', '.join(duplicate_names[:20])}")

    is_shell = bool(asset_key and asset_key[0] == "shell") or any(name.startswith("SPAWN_") for name in node_names)
    semantic_counts = {prefix: sum(name.startswith(prefix) for name in node_names) for prefix in EXPECTED_COUNTS}
    collisions = sum(name.startswith("COLLISION_") for name in node_names)
    if is_shell:
        for prefix, expected in EXPECTED_COUNTS.items():
            if semantic_counts[prefix] != expected:
                emit("error", "semantic-count", f"{prefix} expected {expected}, found {semantic_counts[prefix]}.")
        if not COLLISION_COUNT_RANGE[0] <= collisions <= COLLISION_COUNT_RANGE[1]:
            emit("error", "collision-count", f"COLLISION_ expected 20-28, found {collisions}.")
        anchors = {name: node for name, node in named_nodes if name.startswith("ANCHOR_")}
        expected = set(expected_anchor_names())
        actual = set(anchors)
        if expected != actual:
            missing = sorted(expected - actual)
            extra = sorted(actual - expected)
            if missing:
                emit("error", "anchors-missing", f"Missing anchors: {', '.join(missing)}")
            if extra:
                emit("error", "anchors-extra", f"Unexpected anchors: {', '.join(extra)}")
        for name, node in anchors.items():
            extras = node.get("extras", {})
            missing_fields = [field for field in ANCHOR_FIELDS if field not in extras]
            if missing_fields:
                emit("error", "anchor-extras-missing", f"{name} missing extras: {', '.join(missing_fields)}")
                continue
            expected_metadata = expected_anchor_metadata().get(name, {})
            mismatches = [
                f"{key}={extras.get(key)!r} (expected {value!r})"
                for key, value in expected_metadata.items()
                if extras.get(key) != value
            ]
            if mismatches:
                emit("error", "anchor-extras-invalid", f"{name}: {', '.join(mismatches)}")
            radius = extras.get("interactionRadius")
            if not isinstance(radius, (int, float)) or not 1.0 <= float(radius) <= 4.0:
                emit("error", "anchor-radius-invalid", f"{name} has invalid interactionRadius {radius!r}.")
    elif any(semantic_counts.values()) or collisions:
        emit("error", "semantic-in-secondary", "Contract/collision nodes may only be exported in Shell.")

    if document.get("cameras"):
        emit("error", "runtime-cameras", "QA/runtime cameras must not be exported.")

    primitives = [primitive for mesh in document.get("meshes", []) for primitive in mesh.get("primitives", [])]
    triangles = sum(primitive_triangles(document, primitive) for primitive in primitives)
    extensions_used = set(document.get("extensionsUsed", []))
    if asset_key and primitives and "EXT_meshopt_compression" not in extensions_used:
        emit("error", "meshopt-missing", "Runtime mesh data must use EXT_meshopt_compression.")
    textures = document.get("textures", [])
    if asset_key and textures:
        non_ktx_images = [
            str(image.get("name") or image.get("uri") or index)
            for index, image in enumerate(document.get("images", []))
            if image.get("mimeType") != "image/ktx2"
        ]
        if "KHR_texture_basisu" not in extensions_used:
            emit("error", "ktx2-extension-missing", "Textured runtime files must use KHR_texture_basisu.")
        if non_ktx_images:
            emit("error", "texture-uncompressed", f"Non-KTX2 images: {', '.join(non_ktx_images[:20])}")
    lights = document.get("extensions", {}).get("KHR_lights_punctual", {}).get("lights", [])
    if is_shell and len(lights) > 9:
        emit("error", "light-count", f"Shell contains {len(lights)} punctual lights; maximum is 9.")
    if is_shell:
        for index, light in enumerate(lights):
            light_type = str(light.get("type", ""))
            intensity = light.get("intensity", 1.0)
            name = str(light.get("name") or f"light[{index}]")
            if not isinstance(intensity, (int, float)) or intensity < 0:
                emit("error", "light-intensity-invalid", f"{name} has invalid intensity {intensity!r}.")
            elif light_type == "directional" and intensity > MAX_DIRECTIONAL_INTENSITY:
                emit(
                    "error",
                    "light-intensity-excessive",
                    f"{name} directional intensity {intensity:.3f} exceeds {MAX_DIRECTIONAL_INTENSITY:.3f}.",
                )
            elif light_type == "spot" and intensity > MAX_SPOT_INTENSITY:
                emit(
                    "error",
                    "light-intensity-excessive",
                    f"{name} spot intensity {intensity:.3f} exceeds {MAX_SPOT_INTENSITY:.3f}.",
                )

    errors = sum(message["severity"] == "error" for message in messages)
    warnings = sum(message["severity"] == "warning" for message in messages)
    stats = {
        "bytes": path.stat().st_size,
        "nodes": len(nodes),
        "meshes": len(document.get("meshes", [])),
        "primitives": len(primitives),
        "triangles": triangles,
        "materials": len(document.get("materials", [])),
        "textures": len(textures),
        "animations": len(document.get("animations", [])),
        "lights": len(lights),
        "semanticCounts": semantic_counts,
        "collisions": collisions,
    }
    return {
        "path": str(path),
        "ok": errors == 0,
        "errors": errors,
        "warnings": warnings,
        "stats": stats,
        "messages": messages,
    }


def validate_paths(paths, require_complete=False) -> dict:
    files = discover(paths)
    results = [validate_file(path) for path in files]
    messages = []
    if not files:
        messages.append({"severity": "error", "code": "no-glb", "message": "No GLB files found."})
    if require_complete:
        found = {path.name for path in files}
        required = set(OUTPUT_FILENAMES.values())
        missing = sorted(required - found)
        if missing:
            messages.append(
                {"severity": "error", "code": "runtime-files-missing", "message": f"Missing runtime files: {', '.join(missing)}"}
            )

    desktop_total = sum(path.stat().st_size for path in files if "mobile" not in path.name)
    mobile_total = sum(
        path.stat().st_size
        for path in files
        if "mobile" in path.name or path.name == OUTPUT_FILENAMES[("shell", "desktop")]
    )
    result_by_name = {Path(result["path"]).name: result for result in results}
    shell_name = OUTPUT_FILENAMES[("shell", "desktop")]
    desktop_names = {
        shell_name,
        OUTPUT_FILENAMES[("details", "desktop")],
        OUTPUT_FILENAMES[("hero", "desktop")],
    }
    mobile_names = {
        shell_name,
        OUTPUT_FILENAMES[("details", "mobile")],
        OUTPUT_FILENAMES[("hero", "mobile")],
    }
    desktop_draw_calls = sum(result_by_name.get(name, {}).get("stats", {}).get("primitives", 0) for name in desktop_names)
    mobile_draw_calls = sum(result_by_name.get(name, {}).get("stats", {}).get("primitives", 0) for name in mobile_names)
    desktop_triangles = sum(result_by_name.get(name, {}).get("stats", {}).get("triangles", 0) for name in desktop_names)
    mobile_triangles = sum(result_by_name.get(name, {}).get("stats", {}).get("triangles", 0) for name in mobile_names)
    if desktop_total > 28 * 1024 * 1024:
        messages.append({"severity": "error", "code": "desktop-total-budget", "message": "Desktop GLBs exceed 28 MiB total."})
    if mobile_total > 16 * 1024 * 1024:
        messages.append({"severity": "error", "code": "mobile-total-budget", "message": "Mobile GLBs exceed 16 MiB total."})
    if desktop_draw_calls > 160:
        messages.append({"severity": "error", "code": "desktop-draw-call-budget", "message": f"Desktop GLBs use {desktop_draw_calls} primitives; maximum is 160."})
    if mobile_draw_calls > 90:
        messages.append({"severity": "error", "code": "mobile-draw-call-budget", "message": f"Mobile GLBs use {mobile_draw_calls} primitives; maximum is 90."})
    if desktop_triangles > 550_000:
        messages.append({"severity": "error", "code": "desktop-triangle-budget", "message": f"Desktop GLBs use {desktop_triangles} triangles; maximum is 550,000."})
    if mobile_triangles > 280_000:
        messages.append({"severity": "error", "code": "mobile-triangle-budget", "message": f"Mobile GLBs use {mobile_triangles} triangles; maximum is 280,000."})

    errors = sum(result["errors"] for result in results) + sum(message["severity"] == "error" for message in messages)
    warnings = sum(result["warnings"] for result in results) + sum(message["severity"] == "warning" for message in messages)
    return {
        "ok": errors == 0,
        "errors": errors,
        "warnings": warnings,
        "totals": {
            "files": len(files),
            "desktopBytes": desktop_total,
            "mobileBytes": mobile_total,
            "desktopDrawCalls": desktop_draw_calls,
            "mobileDrawCalls": mobile_draw_calls,
            "desktopTriangles": desktop_triangles,
            "mobileTriangles": mobile_triangles,
        },
        "files": results,
        "messages": messages,
    }


def main():
    args = parse_args()
    result = validate_paths(args.paths, require_complete=args.require_complete)
    payload = json.dumps(result, ensure_ascii=False, indent=2) + "\n"
    if args.report:
        args.report.resolve().parent.mkdir(parents=True, exist_ok=True)
        args.report.resolve().write_text(payload, encoding="utf-8")
    print(payload, end="")
    if not result["ok"]:
        raise SystemExit(1)


if __name__ == "__main__":
    main()
