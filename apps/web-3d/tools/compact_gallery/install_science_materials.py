"""Install the licensed PBR materials used by the science-museum precision pass.

This module updates only two named materials and their image datablocks.  It is
safe to rerun and saves the already-open canonical source scene.  The 1K CC0
maps live under ``art-source/gallery/compact-v1/textures`` and are covered by
``asset-licenses.json``.
"""

from __future__ import annotations

import json
from pathlib import Path

import bpy


ROOT = Path(__file__).resolve().parents[2]
TEXTURE_ROOT = ROOT / "art-source" / "gallery" / "compact-v1" / "textures"

MATERIALS = (
    {
        "name": "CSG_MAT_science_blue_metal",
        "asset": "blue_metal_plate",
        "license": "polyhaven-blue-metal-plate",
        "metallic": 0.82,
        "roughness": 0.34,
        "preview": (0.025, 0.085, 0.13, 1.0),
        "normal_strength": 0.42,
    },
    {
        "name": "CSG_MAT_science_rubber_floor",
        "asset": "rubber_tiles",
        "license": "polyhaven-rubber-tiles",
        "metallic": 0.0,
        "roughness": 0.76,
        "preview": (0.025, 0.028, 0.032, 1.0),
        "normal_strength": 0.5,
    },
)


def image_for(asset: str, kind: str, *, non_color: bool):
    path = TEXTURE_ROOT / asset / f"{asset}_{kind}_1k.jpg"
    if not path.exists():
        raise RuntimeError(f"Missing science-museum texture: {path}")
    name = f"CSG_IMG_{asset}_{kind}_1k"
    image = bpy.data.images.get(name)
    if image is None:
        image = bpy.data.images.load(str(path), check_existing=False)
        image.name = name
    else:
        image.filepath = str(path)
        image.reload()
    # The installer runs in its own Blender process before furniture is
    # authored.  Keep these datablocks across that intermediate save/reload;
    # Blender otherwise purges the still-unused material and its images.
    image.use_fake_user = True
    image.filepath = f"//textures/{asset}/{path.name}"
    image.colorspace_settings.name = "Non-Color" if non_color else "sRGB"
    image["licenseAssetId"] = next(item["license"] for item in MATERIALS if item["asset"] == asset)
    return image


def install_material(spec):
    material = bpy.data.materials.get(spec["name"]) or bpy.data.materials.new(spec["name"])
    material.use_fake_user = True
    material.use_nodes = True
    material.diffuse_color = spec["preview"]
    material.metallic = spec["metallic"]
    material.roughness = spec["roughness"]
    material["licenseAssetId"] = spec["license"]
    material["scienceMuseumMaterial"] = True

    nodes = material.node_tree.nodes
    nodes.clear()
    output = nodes.new("ShaderNodeOutputMaterial")
    output.location = (620, 40)
    shader = nodes.new("ShaderNodeBsdfPrincipled")
    shader.name = "Principled BSDF"
    shader.location = (340, 40)
    shader.inputs["Metallic"].default_value = spec["metallic"]
    shader.inputs["Roughness"].default_value = spec["roughness"]

    diffuse = nodes.new("ShaderNodeTexImage")
    diffuse.name = f"{spec['asset']} Base Color"
    diffuse.label = "CC0 Base Color 1K"
    diffuse.location = (-420, 180)
    diffuse.image = image_for(spec["asset"], "diff", non_color=False)

    roughness = nodes.new("ShaderNodeTexImage")
    roughness.name = f"{spec['asset']} Roughness"
    roughness.label = "CC0 Roughness 1K"
    roughness.location = (-420, -20)
    roughness.image = image_for(spec["asset"], "rough", non_color=True)

    normal_texture = nodes.new("ShaderNodeTexImage")
    normal_texture.name = f"{spec['asset']} Normal"
    normal_texture.label = "CC0 OpenGL Normal 1K"
    normal_texture.location = (-420, -240)
    normal_texture.image = image_for(spec["asset"], "nor_gl", non_color=True)

    normal = nodes.new("ShaderNodeNormalMap")
    normal.location = (40, -220)
    normal.inputs["Strength"].default_value = spec["normal_strength"]

    links = material.node_tree.links
    links.new(diffuse.outputs["Color"], shader.inputs["Base Color"])
    links.new(roughness.outputs["Color"], shader.inputs["Roughness"])
    links.new(normal_texture.outputs["Color"], normal.inputs["Color"])
    links.new(normal.outputs["Normal"], shader.inputs["Normal"])
    links.new(shader.outputs["BSDF"], output.inputs["Surface"])
    return material


def main():
    if not bpy.data.filepath:
        raise RuntimeError("Open the canonical compact-gallery source before installing materials")
    installed = [install_material(spec).name for spec in MATERIALS]
    bpy.ops.wm.save_as_mainfile(filepath=bpy.data.filepath)
    print("SCIENCE_MATERIALS=" + json.dumps(installed))


if __name__ == "__main__":
    main()
