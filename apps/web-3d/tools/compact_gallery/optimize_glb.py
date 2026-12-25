"""Meshopt/KTX2 post-processing for compact gallery runtime GLBs.

Contract node names are preserved.  Secondary packs may be joined freely;
Shell joining first removes names only from ordinary render meshes, leaving
the SPAWN/NAV/ZONE/ANCHOR/COLLISION interface untouched.  Textures whose names
contain ``_UASTC_`` and all normal maps use UASTC; remaining Base Color/ORM
textures use ETC1S.
"""

from __future__ import annotations

import argparse
import copy
import json
import os
import shutil
import struct
import subprocess
import sys
from pathlib import Path


SCRIPT_DIR = Path(__file__).resolve().parent
if str(SCRIPT_DIR) not in sys.path:
    sys.path.insert(0, str(SCRIPT_DIR))

from contract import project_root  # noqa: E402
from validate_glb import read_glb_json, validate_file  # noqa: E402


ROOT = project_root(__file__)
CLI_JS = ROOT / "node_modules" / "@gltf-transform" / "cli" / "bin" / "cli.js"
GLB_MAGIC = b"glTF"
JSON_CHUNK = 0x4E4F534A
CONTRACT_NODE_PREFIXES = ("SPAWN_", "NAV_", "ZONE_", "ANCHOR_", "COLLISION_")
NORMAL_RESIZE_MARKER = "_CSG_NORMAL_"


def parse_args():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("input", type=Path)
    parser.add_argument("output", type=Path)
    parser.add_argument("--profile", choices=("desktop", "mobile"), default="desktop")
    parser.add_argument("--texture-size", type=int, choices=(512, 1024, 2048))
    parser.add_argument("--normal-texture-size", type=int, choices=(512, 1024, 2048))
    parser.add_argument("--join-secondary", action="store_true", help="Join non-contract Details/Hero meshes by material")
    parser.add_argument(
        "--join-shell",
        action="store_true",
        help="Join ordinary Shell render meshes while preserving named contract nodes",
    )
    parser.add_argument("--report", type=Path)
    return parser.parse_args()


def require_tooling(textures: int):
    node = shutil.which("node")
    if not node:
        raise RuntimeError("Node.js is required for GLB optimization.")
    if not CLI_JS.exists():
        raise RuntimeError("Missing @gltf-transform/cli. Run `npm install` in the creative-web project.")
    local_toktx = ROOT / ".local-tools" / "ktx" / "install" / "bin" / "toktx.exe"
    toktx = os.environ.get("TOKTX") or shutil.which("toktx") or (str(local_toktx) if local_toktx.exists() else None)
    if textures and not toktx:
        raise RuntimeError(
            "This GLB contains textures but KTX-Software `toktx` is unavailable. "
            "Install KTX-Software or set TOKTX to the toktx executable; uncompressed "
            "textures are not allowed in public runtime assets."
        )
    return node, toktx


def run_command(command, env=None):
    completed = subprocess.run(
        [str(value) for value in command],
        cwd=str(ROOT),
        env=env,
        text=True,
        encoding="utf-8",
        errors="replace",
        stdout=subprocess.PIPE,
        stderr=subprocess.STDOUT,
        check=False,
    )
    output = completed.stdout
    if len(output) > 12_000:
        output = f"[truncated {len(output) - 12_000} characters]\n" + output[-12_000:]
    record = {"command": [str(value) for value in command], "exitCode": completed.returncode, "output": output}
    if completed.returncode:
        raise RuntimeError(f"glTF Transform failed ({completed.returncode}):\n{completed.stdout}")
    return record


def uastc_name(name: str, fallback: str) -> str:
    name = name or fallback
    return name if "_UASTC_" in name else f"{name}_UASTC_"


def normal_resize_name(name: str, fallback: str) -> str:
    name = name or fallback
    return name if NORMAL_RESIZE_MARKER in name else f"{name}{NORMAL_RESIZE_MARKER}"


def prepare_glb_for_optimization(
    input_path: Path,
    output_path: Path,
    strip_non_contract_mesh_names: bool = False,
) -> dict:
    """Copy a GLB and add the markers needed by deterministic transforms.

    Blender derives exported texture names from the source filename, not the
    image datablock name.  Propagating the marker after export keeps source
    files external/licensable while allowing the later glTF-Transform pattern
    passes to distinguish translucent Base Color maps and normal maps.

    Blender also names every exported mesh and node.  glTF-Transform therefore
    cannot join any Shell geometry with ``--keepNamed`` enabled.  When asked,
    remove names only from non-contract mesh nodes and their exclusively
    referenced mesh definitions.  Runtime lights and the five semantic node
    families keep their authored names.
    """

    payload = input_path.read_bytes()
    if len(payload) < 20:
        raise ValueError(f"Invalid GLB header: {input_path}")
    magic, version, declared_length = struct.unpack_from("<4sII", payload, 0)
    if magic != GLB_MAGIC or version != 2 or declared_length != len(payload):
        raise ValueError(f"Invalid GLB container: {input_path}")

    offset = 12
    chunks = []
    while offset < len(payload):
        chunk_length, chunk_type = struct.unpack_from("<II", payload, offset)
        offset += 8
        chunk = payload[offset : offset + chunk_length]
        if len(chunk) != chunk_length:
            raise ValueError(f"Truncated GLB chunk: {input_path}")
        chunks.append((chunk_type, chunk))
        offset += chunk_length
    if not chunks or chunks[0][0] != JSON_CHUNK:
        raise ValueError(f"GLB is missing its leading JSON chunk: {input_path}")

    document = json.loads(chunks[0][1].rstrip(b" \t\r\n\0").decode("utf-8"))
    marked_indices = set()
    normal_indices = set()
    for material in document.get("materials", []):
        base_color = material.get("pbrMetallicRoughness", {}).get("baseColorTexture")
        alpha_factor = material.get("pbrMetallicRoughness", {}).get("baseColorFactor", [1, 1, 1, 1])
        alpha_mode = material.get("alphaMode", "OPAQUE")
        is_translucent = alpha_mode != "OPAQUE" or (len(alpha_factor) > 3 and float(alpha_factor[3]) < 0.999)
        if is_translucent and isinstance(base_color, dict) and isinstance(base_color.get("index"), int):
            marked_indices.add(base_color["index"])
        normal_texture = material.get("normalTexture")
        if isinstance(normal_texture, dict) and isinstance(normal_texture.get("index"), int):
            normal_indices.add(normal_texture["index"])

    marked_names = []
    textures = document.get("textures", [])
    images = document.get("images", [])
    for texture_index in sorted(marked_indices):
        if not 0 <= texture_index < len(textures):
            continue
        texture = textures[texture_index]
        texture["name"] = uastc_name(str(texture.get("name", "")), f"texture_{texture_index}")
        marked_names.append(texture["name"])
        source_index = texture.get("source")
        if isinstance(source_index, int) and 0 <= source_index < len(images):
            image = images[source_index]
            image["name"] = uastc_name(str(image.get("name", "")), f"image_{source_index}")

    normal_names = []
    for texture_index in sorted(normal_indices):
        if not 0 <= texture_index < len(textures):
            continue
        texture = textures[texture_index]
        texture["name"] = normal_resize_name(str(texture.get("name", "")), f"texture_{texture_index}")
        normal_names.append(texture["name"])
        source_index = texture.get("source")
        if isinstance(source_index, int) and 0 <= source_index < len(images):
            image = images[source_index]
            image["name"] = normal_resize_name(str(image.get("name", "")), f"image_{source_index}")

    stripped_nodes = []
    stripped_meshes = []
    if strip_non_contract_mesh_names:
        contract_mesh_indices = set()
        for node in document.get("nodes", []):
            mesh_index = node.get("mesh")
            if not isinstance(mesh_index, int):
                continue
            name = str(node.get("name", ""))
            if name.startswith(CONTRACT_NODE_PREFIXES):
                contract_mesh_indices.add(mesh_index)
            elif name:
                stripped_nodes.append(name)
                node.pop("name", None)
        for mesh_index, mesh in enumerate(document.get("meshes", [])):
            if mesh_index in contract_mesh_indices:
                continue
            name = str(mesh.get("name", ""))
            if name:
                stripped_meshes.append(name)
                mesh.pop("name", None)

    json_chunk = json.dumps(document, ensure_ascii=False, separators=(",", ":")).encode("utf-8")
    json_chunk += b" " * ((-len(json_chunk)) % 4)
    chunks[0] = (JSON_CHUNK, json_chunk)
    total_length = 12 + sum(8 + len(chunk) for _, chunk in chunks)
    rebuilt = bytearray(struct.pack("<4sII", GLB_MAGIC, 2, total_length))
    for chunk_type, chunk in chunks:
        rebuilt.extend(struct.pack("<II", len(chunk), chunk_type))
        rebuilt.extend(chunk)
    output_path.write_bytes(rebuilt)
    return {
        "uastcTransparentTextures": marked_names,
        "normalTextures": normal_names,
        "strippedShellNodes": stripped_nodes,
        "strippedShellMeshes": stripped_meshes,
    }


def mark_transparent_base_color_textures(input_path: Path, output_path: Path) -> list[str]:
    """Backward-compatible wrapper used by the pipeline unit tests."""

    return prepare_glb_for_optimization(input_path, output_path)["uastcTransparentTextures"]


def restore_contract_empty_nodes(source_path: Path, joined_path: Path, output_path: Path) -> list[str]:
    """Restore named contract leaves removed by glTF-Transform's join cleanup.

    The compact gallery's SPAWN, NAV and ANCHOR nodes are root-level empty
    leaves by design.  The CLI join command implicitly prunes empty leaves even
    when ``--keepNamed`` is enabled.  Copy only missing, attachment-free
    contract leaves back after joining; mesh-backed ZONE/COLLISION nodes are
    retained by join itself.
    """

    source_document = read_glb_json(source_path)
    payload = joined_path.read_bytes()
    if len(payload) < 20:
        raise ValueError(f"Invalid GLB header: {joined_path}")
    magic, version, declared_length = struct.unpack_from("<4sII", payload, 0)
    if magic != GLB_MAGIC or version != 2 or declared_length != len(payload):
        raise ValueError(f"Invalid GLB container: {joined_path}")

    offset = 12
    chunks = []
    while offset < len(payload):
        chunk_length, chunk_type = struct.unpack_from("<II", payload, offset)
        offset += 8
        chunk = payload[offset : offset + chunk_length]
        if len(chunk) != chunk_length:
            raise ValueError(f"Truncated GLB chunk: {joined_path}")
        chunks.append((chunk_type, chunk))
        offset += chunk_length
    if not chunks or chunks[0][0] != JSON_CHUNK:
        raise ValueError(f"GLB is missing its leading JSON chunk: {joined_path}")

    document = json.loads(chunks[0][1].rstrip(b" \t\r\n\0").decode("utf-8"))
    existing_names = {str(node.get("name", "")) for node in document.get("nodes", [])}
    restored = []
    target_nodes = document.setdefault("nodes", [])
    scene_index = int(document.get("scene", 0) or 0)
    scenes = document.setdefault("scenes", [{}])
    while len(scenes) <= scene_index:
        scenes.append({})
    scene_roots = scenes[scene_index].setdefault("nodes", [])

    for node in source_document.get("nodes", []):
        name = str(node.get("name", ""))
        if not name.startswith(CONTRACT_NODE_PREFIXES) or name in existing_names:
            continue
        if any(key in node for key in ("mesh", "camera", "skin", "children", "extensions")):
            raise ValueError(f"Cannot safely restore attached contract node {name}")
        scene_roots.append(len(target_nodes))
        target_nodes.append(copy.deepcopy(node))
        existing_names.add(name)
        restored.append(name)

    json_chunk = json.dumps(document, ensure_ascii=False, separators=(",", ":")).encode("utf-8")
    json_chunk += b" " * ((-len(json_chunk)) % 4)
    chunks[0] = (JSON_CHUNK, json_chunk)
    total_length = 12 + sum(8 + len(chunk) for _, chunk in chunks)
    rebuilt = bytearray(struct.pack("<4sII", GLB_MAGIC, 2, total_length))
    for chunk_type, chunk in chunks:
        rebuilt.extend(struct.pack("<II", len(chunk), chunk_type))
        rebuilt.extend(chunk)
    output_path.write_bytes(rebuilt)
    return restored


def optimize_glb(
    input_path: Path,
    output_path: Path,
    profile="desktop",
    texture_size=None,
    join_secondary=False,
    normal_texture_size=None,
    join_shell=False,
) -> dict:
    input_path = input_path.resolve()
    output_path = output_path.resolve()
    document = read_glb_json(input_path)
    texture_count = len(document.get("textures", []))
    node, toktx = require_tooling(texture_count)
    output_path.parent.mkdir(parents=True, exist_ok=True)
    marked_input = output_path.with_name(f".{output_path.stem}.marked.glb")
    stages = [
        output_path.with_name(f".{output_path.stem}.optimized.glb"),
        output_path.with_name(f".{output_path.stem}.resized.glb"),
        output_path.with_name(f".{output_path.stem}.normal-resized.glb"),
        output_path.with_name(f".{output_path.stem}.uastc-normal.glb"),
        output_path.with_name(f".{output_path.stem}.uastc-alpha.glb"),
        output_path.with_name(f".{output_path.stem}.etc1s.glb"),
        output_path.with_name(f".{output_path.stem}.joined.glb"),
        output_path.with_name(f".{output_path.stem}.contract-restored.glb"),
    ]
    for stage in (marked_input, *stages, output_path):
        if stage.exists():
            stage.unlink()

    commands = []
    env = os.environ.copy()
    if toktx:
        env["TOKTX"] = str(toktx)
        env["PATH"] = str(Path(toktx).resolve().parent) + os.pathsep + env.get("PATH", "")
    texture_size = int(texture_size or (1024 if profile == "mobile" else 2048))
    normal_texture_size = int(normal_texture_size or texture_size)
    try:
        preparation = prepare_glb_for_optimization(
            input_path,
            marked_input,
            strip_non_contract_mesh_names=join_shell,
        )
        commands.append(
            run_command(
                [
                    node,
                    CLI_JS,
                    "optimize",
                    marked_input,
                    stages[0],
                    "--compress", "false",
                    "--texture-compress", "false",
                    "--texture-size", str(texture_size),
                    "--flatten", "false",
                    "--join", "false",
                    "--instance", "false",
                    "--palette", "false",
                    "--prune", "false",
                    "--simplify", "false",
                ],
                env,
            )
        )
        if texture_count:
            commands.append(
                run_command(
                    [
                        node, CLI_JS, "resize", stages[0], stages[1],
                        "--width", str(texture_size), "--height", str(texture_size),
                    ],
                    env,
                )
            )
            normal_input = stages[1]
            if preparation["normalTextures"] and normal_texture_size < texture_size:
                commands.append(
                    run_command(
                        [
                            node, CLI_JS, "resize", stages[1], stages[2],
                            "--width", str(normal_texture_size), "--height", str(normal_texture_size),
                            "--pattern", f"*{NORMAL_RESIZE_MARKER}*",
                        ],
                        env,
                    )
                )
                normal_input = stages[2]
            commands.append(
                run_command(
                    [
                        node, CLI_JS, "uastc", normal_input, stages[3],
                        "--slots", "normalTexture", "--level", "2",
                        "--rdo", "--rdo-lambda", "0.75", "--zstd", "18",
                    ],
                    env,
                )
            )
            commands.append(
                run_command(
                    [
                        node, CLI_JS, "uastc", stages[3], stages[4],
                        "--pattern", "*_UASTC_*", "--level", "2",
                        "--rdo", "--rdo-lambda", "1", "--zstd", "18",
                    ],
                    env,
                )
            )
            commands.append(
                run_command(
                    [
                        node, CLI_JS, "etc1s", stages[4], stages[5],
                        "--quality", "180", "--compression", "2",
                    ],
                    env,
                )
            )
            mesh_input = stages[5]
        else:
            mesh_input = stages[0]

        if join_secondary or join_shell:
            commands.append(
                run_command(
                    [
                        node, CLI_JS, "join", mesh_input, stages[6],
                        "--keepMeshes", "false", "--keepNamed", "true" if join_shell else "false",
                    ],
                    env,
                )
            )
            mesh_input = stages[6]
            if join_shell:
                preparation["restoredContractNodes"] = restore_contract_empty_nodes(
                    marked_input,
                    stages[6],
                    stages[7],
                )
                mesh_input = stages[7]

        # Meshopt must be last. Texture transforms read/write the document and
        # would otherwise expand EXT_meshopt_compression again.
        commands.append(
            run_command(
                [node, CLI_JS, "meshopt", mesh_input, output_path, "--level", "high"],
                env,
            )
        )

        commands.append(run_command([node, CLI_JS, "validate", output_path], env))
        validation = validate_file(output_path)
        if not validation["ok"]:
            raise RuntimeError(f"Optimized GLB failed compact-gallery validation: {validation['messages']}")
        return {
            "ok": True,
            "profile": profile,
            "input": str(input_path),
            "output": str(output_path),
            "textures": texture_count,
            **preparation,
            "normalTextureSize": normal_texture_size,
            "joinedShellRenderMeshes": bool(join_shell),
            "commands": commands,
            "validation": validation,
        }
    finally:
        for stage in (marked_input, *stages):
            if stage.exists():
                stage.unlink()


def main():
    args = parse_args()
    result = optimize_glb(
        args.input,
        args.output,
        args.profile,
        args.texture_size,
        args.join_secondary,
        args.normal_texture_size,
        args.join_shell,
    )
    payload = json.dumps(result, ensure_ascii=False, indent=2) + "\n"
    if args.report:
        args.report.resolve().parent.mkdir(parents=True, exist_ok=True)
        args.report.resolve().write_text(payload, encoding="utf-8")
    print(payload, end="")


if __name__ == "__main__":
    main()
