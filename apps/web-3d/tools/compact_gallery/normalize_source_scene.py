"""Normalize targeted source-scene invariants before validation.

This script is intentionally narrow and idempotent: it applies object scale to
mesh data, marks Base Color images used by translucent materials for UASTC
compression, tags ornamental Hero parts for mobile export, and restores the
shared anchor metadata contract. It never creates or deletes scene objects.
Blender's normal ``.blend1`` backup protects the state immediately before a
changed source file is saved.

Example::

    blender -b art-source/gallery/compact-v1/cloud-shadow-compact-gallery-v1.blend \
      --python tools/compact_gallery/normalize_source_scene.py
"""

from __future__ import annotations

import json
import sys
from pathlib import Path

import bpy
from mathutils import Matrix


SCRIPT_DIR = Path(__file__).resolve().parent
if str(SCRIPT_DIR) not in sys.path:
    sys.path.insert(0, str(SCRIPT_DIR))

from contract import expected_anchor_metadata  # noqa: E402


def non_unit_scale(obj) -> bool:
    return any(abs(float(component) - 1.0) > 1e-4 for component in obj.scale)


def mark_uastc(image) -> bool:
    identity = f"{image.name} {image.filepath}"
    if "_UASTC_" in identity:
        return False
    name = Path(image.name)
    image.name = f"{name.stem}_UASTC_{name.suffix.lstrip('.')}" if name.suffix else f"{name.name}_UASTC_"
    return True


def normalize() -> dict:
    scaled = [obj for obj in bpy.data.objects if obj.type == "MESH" and non_unit_scale(obj)]
    for obj in scaled:
        # Keep viewport visibility and selection state untouched. A single-user
        # copy avoids changing a linked instance with a different transform.
        if obj.data.users > 1:
            obj.data = obj.data.copy()
        obj.data.transform(Matrix.Diagonal((*tuple(obj.scale), 1.0)))
        obj.scale = (1.0, 1.0, 1.0)
        obj.data.update()

    marked = []
    for material in bpy.data.materials:
        if not material.use_nodes or float(material.diffuse_color[3]) >= 0.999:
            continue
        shader = material.node_tree.nodes.get("Principled BSDF")
        if not shader or "Base Color" not in shader.inputs:
            continue
        for link in shader.inputs["Base Color"].links:
            image = getattr(link.from_node, "image", None)
            if image and mark_uastc(image):
                marked.append(image.name)

    relinked = []
    source_root = Path(bpy.data.filepath).resolve().parent
    texture_root = source_root / "textures"
    if texture_root.exists():
        for image in bpy.data.images:
            if image.source != "FILE" or not image.filepath:
                continue
            current = Path(bpy.path.abspath(image.filepath)).resolve()
            try:
                current.relative_to(texture_root)
                continue
            except ValueError:
                pass
            candidates = list(texture_root.rglob(current.name))
            if len(candidates) == 1:
                image.filepath = bpy.path.relpath(str(candidates[0].resolve()))
                relinked.append(image.name)

    mobile_excludes = []
    for obj in bpy.data.objects:
        identity = obj.name.lower()
        if obj.type != "MESH" or not ("_ornament_" in identity or identity.endswith("_control_rod")):
            continue
        if not bool(obj.get("mobileExclude", False)):
            obj["mobileExclude"] = True
            mobile_excludes.append(obj.name)

    normalized_anchors = []
    for name, expected in expected_anchor_metadata().items():
        obj = bpy.data.objects.get(name)
        if obj is None:
            continue
        changed = False
        for key, value in expected.items():
            if obj.get(key) != value:
                obj[key] = value
                changed = True
        if changed:
            normalized_anchors.append(name)

    return {
        "appliedScale": [obj.name for obj in scaled],
        "uastcImages": marked,
        "relinkedTextures": relinked,
        "mobileExcludes": mobile_excludes,
        "anchorMetadata": normalized_anchors,
    }


def main() -> None:
    result = normalize()
    changed = any(result.values())
    if changed:
        if not bpy.data.filepath:
            raise RuntimeError("Normalize only a saved canonical .blend file.")
        bpy.ops.wm.save_as_mainfile(filepath=bpy.data.filepath)
    result["saved"] = changed
    print(json.dumps(result, ensure_ascii=False, indent=2))


if __name__ == "__main__":
    main()
