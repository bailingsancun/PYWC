"""Author the medium/high-detail technology-museum interior layer.

The compact gallery's first architecture pass established a valid shell, but
large uninterrupted wall, ceiling and floor surfaces still read as a greybox.
This idempotent pass adds physically plausible interior construction detail:

* a demountable wall-panel system with 12 mm shadow joints and metal trims;
* service pilasters, recessed skirting and a perimeter ventilation cove;
* suspended acoustic ceiling rafts, warm-white central reflectors, aluminium
  frames and suspension rods;
* track-ready ceiling channels and six slotted HVAC return grilles;
* a detailed entry ceiling/reveal and large-format stone floor joints.

The pass only replaces objects tagged with ``techInteriorVersion`` or the
``CSG_R3_ARCH_`` prefix.  It never rebuilds the scene, modifies the semantic
contract, changes collisions, or touches authored exhibit/furniture assets.
Every module has applied transforms, two UV sets, bake metadata and a reviewed
self-authored licence id.  Fine construction layers are routed to the Details
GLB while the primary wall/ceiling hierarchy remains in Shell.

Run against a saved snapshot first::

    blender -b cloud-shadow-compact-gallery-v1.blend \
      --python tools/compact_gallery/refine_tech_interior.py
"""

from __future__ import annotations

import json
import math
from pathlib import Path

import bmesh
import bpy
from mathutils import Matrix, Vector


VERSION = "compact-tech-interior-r4"
PREFIX = "CSG_R3_ARCH_"
COLLECTION_NAME = "CSG_10_Architecture"
LICENSE_ID = "self-authored-tech-interior-r4"
LIGHTMAP_UV = "CSG_LIGHTMAP_UV"
LIGHTMAP_SUFFIX = "__CSG_LM_SHELL"

MATERIAL_NAMES = {
    "plaster": "CSG_MAT_warm_mineral_plaster",
    "ceiling": "CSG_MAT_warm_gallery_plaster",
    "stone": "CSG_MAT_dark_honed_stone",
    "bronze": "CSG_MAT_aged_bronze",
    "diffuser": "CSG_MAT_backlit_paper",
    "teal": "CSG_MAT_teal_data_light",
    "graphite": "CSG_MAT_graphite_anodized",
    "aluminium": "CSG_MAT_brushed_aluminium",
    "acoustic": "CSG_MAT_graphite_acoustic_felt",
}


def box(position, size, material, yaw=0.0):
    return {
        "kind": "box",
        "position": position,
        "size": size,
        "material": material,
        "yaw": yaw,
    }


def cylinder_between(start, end, radius, material, segments=20, radius_end=None):
    return {
        "kind": "cylinder_between",
        "start": start,
        "end": end,
        "radius": radius,
        "radius_end": radius if radius_end is None else radius_end,
        "segments": segments,
        "material": material,
    }


def frame_xy(center, outer_size, rail, depth, material, z=None):
    """Return a rectangular frame parallel to the floor."""

    x, y, center_z = center
    if z is not None:
        center_z = z
    width, length = outer_size
    return [
        box((x, y - length / 2 + rail / 2, center_z), (width, rail, depth), material),
        box((x, y + length / 2 - rail / 2, center_z), (width, rail, depth), material),
        box((x - width / 2 + rail / 2, y, center_z), (rail, length - 2 * rail, depth), material),
        box((x + width / 2 - rail / 2, y, center_z), (rail, length - 2 * rail, depth), material),
    ]


def frame_yz(x, center_y, center_z, width_y, height_z, rail, depth_x, material):
    """Return a wall frame on a constant-X plane."""

    return [
        box((x, center_y - width_y / 2 + rail / 2, center_z), (depth_x, rail, height_z), material),
        box((x, center_y + width_y / 2 - rail / 2, center_z), (depth_x, rail, height_z), material),
        box((x, center_y, center_z - height_z / 2 + rail / 2), (depth_x, width_y - 2 * rail, rail), material),
        box((x, center_y, center_z + height_z / 2 - rail / 2), (depth_x, width_y - 2 * rail, rail), material),
    ]


def principled_material(name, base_color, roughness, metallic=0.0):
    existing = bpy.data.materials.get(name)
    if existing:
        return existing
    material = bpy.data.materials.new(name)
    material.use_nodes = True
    material.diffuse_color = (*base_color, 1.0)
    shader = material.node_tree.nodes.get("Principled BSDF")
    if shader:
        shader.inputs["Base Color"].default_value = (*base_color, 1.0)
        shader.inputs["Roughness"].default_value = roughness
        shader.inputs["Metallic"].default_value = metallic
        if "Coat Weight" in shader.inputs:
            shader.inputs["Coat Weight"].default_value = 0.14 if metallic else 0.0
        if "Coat Roughness" in shader.inputs:
            shader.inputs["Coat Roughness"].default_value = 0.22
    return material


def restore_palette_material(name):
    """Return an editable palette material, rebuilding it after a saved bake.

    Blender drops unreferenced palette datablocks when a baked source is
    reopened.  The baked duplicate still retains the authored Principled
    defaults, so it is a lossless source for the next idempotent architecture
    pass once the light-map nodes and ownership metadata are removed.
    """

    material = bpy.data.materials.get(name)
    if material is None:
        baked = bpy.data.materials.get(f"{name}{LIGHTMAP_SUFFIX}")
        if baked is None:
            return None
        material = baked.copy()
        material.name = name
        if material.use_nodes:
            tree = material.node_tree
            shader = tree.nodes.get("Principled BSDF") or next(
                (node for node in tree.nodes if node.type == "BSDF_PRINCIPLED"),
                None,
            )
            if shader is not None:
                base_color = shader.inputs.get("Base Color")
                if base_color is not None:
                    for link in list(base_color.links):
                        tree.links.remove(link)
            for node_name in ("CSG_LIGHTMAP_BAKE_TARGET", "CSG Lightmap UV"):
                node = tree.nodes.get(node_name)
                if node is not None:
                    tree.nodes.remove(node)
        for key in (
            "csgLightmapOwner",
            "csgLightmapBaseMaterial",
            "csgBakedLightmap",
            "csgBakedLightmapUV",
        ):
            if key in material:
                del material[key]
    material.use_fake_user = True
    return material


def ensure_contract():
    if not bpy.data.filepath:
        raise RuntimeError("Technology interior refinement requires a saved .blend file.")
    if bpy.data.collections.get(COLLECTION_NAME) is None:
        raise RuntimeError(f"Missing canonical collection: {COLLECTION_NAME}")
    missing = [
        name
        for key, name in MATERIAL_NAMES.items()
        if key not in {"graphite", "aluminium", "acoustic"} and restore_palette_material(name) is None
    ]
    if missing:
        raise RuntimeError(f"Missing canonical materials: {missing}")


def ensure_materials():
    principled_material(MATERIAL_NAMES["graphite"], (0.018, 0.024, 0.027), 0.28, metallic=0.78)
    principled_material(MATERIAL_NAMES["aluminium"], (0.25, 0.29, 0.31), 0.24, metallic=0.88)
    principled_material(MATERIAL_NAMES["acoustic"], (0.032, 0.042, 0.046), 0.96, metallic=0.0)
    configure_ceiling_emission(MATERIAL_NAMES["ceiling"], (0.82, 0.73, 0.62), 0.24)
    configure_ceiling_emission(MATERIAL_NAMES["acoustic"], (0.36, 0.32, 0.28), 0.16)


def configure_ceiling_emission(name, color, strength):
    """Give downward-facing ceiling finishes a quiet reflected-light floor."""

    material = bpy.data.materials.get(name)
    if material is None:
        raise RuntimeError(f"Missing ceiling material: {name}")
    material.use_nodes = True
    shader = material.node_tree.nodes.get("Principled BSDF")
    if shader is None:
        raise RuntimeError(f"Missing Principled BSDF on ceiling material: {name}")
    emission = shader.inputs.get("Emission Color") or shader.inputs.get("Emission")
    emission_strength = shader.inputs.get("Emission Strength")
    if emission is not None:
        emission.default_value = (*color, 1.0)
    if emission_strength is not None:
        emission_strength.default_value = float(strength)


def remove_previous_pass():
    removed = []
    for obj in list(bpy.data.objects):
        if not (obj.name.startswith(PREFIX) or obj.get("techInteriorVersion")):
            continue
        removed.append(obj.name)
        data = obj.data if obj.type == "MESH" else None
        bpy.data.objects.remove(obj, do_unlink=True)
        if data and data.users == 0:
            bpy.data.meshes.remove(data)
    return removed


def material_order(parts):
    ordered = []
    for part in parts:
        key = part["material"]
        if key not in ordered:
            ordered.append(key)
    return ordered, {key: index for index, key in enumerate(ordered)}


def add_part(bm, part):
    if part["kind"] == "box":
        position = Vector(part["position"])
        transform = (
            Matrix.Translation(position)
            @ Matrix.Rotation(float(part.get("yaw", 0.0)), 4, "Z")
            @ Matrix.Diagonal(Vector((*part["size"], 1.0)))
        )
        return bmesh.ops.create_cube(bm, size=1.0, matrix=transform)

    if part["kind"] == "cylinder_between":
        start = Vector(part["start"])
        end = Vector(part["end"])
        delta = end - start
        length = delta.length
        if length <= 1e-6:
            raise ValueError(f"Zero-length cylinder in part: {part}")
        midpoint = (start + end) / 2
        orientation = delta.to_track_quat("Z", "Y").to_matrix().to_4x4()
        transform = (
            Matrix.Translation(midpoint)
            @ orientation
            @ Matrix.Diagonal(Vector((part["radius"], part["radius"], length, 1.0)))
        )
        return bmesh.ops.create_cone(
            bm,
            cap_ends=True,
            cap_tris=False,
            segments=int(part.get("segments", 20)),
            radius1=1.0,
            radius2=float(part.get("radius_end", part["radius"])) / float(part["radius"]),
            depth=1.0,
            matrix=transform,
        )

    raise ValueError(f"Unsupported architecture part: {part['kind']}")


def create_uv_sets(obj):
    bpy.ops.object.select_all(action="DESELECT")
    obj.select_set(True)
    bpy.context.view_layer.objects.active = obj
    if not obj.data.uv_layers:
        obj.data.uv_layers.new(name="UVMap")
    obj.data.uv_layers.active_index = 0
    bpy.ops.object.mode_set(mode="EDIT")
    bpy.ops.mesh.select_all(action="SELECT")
    bpy.ops.uv.smart_project(angle_limit=math.radians(66), island_margin=0.012)
    bpy.ops.object.mode_set(mode="OBJECT")

    if LIGHTMAP_UV not in obj.data.uv_layers:
        obj.data.uv_layers.new(name=LIGHTMAP_UV)
    obj.data.uv_layers.active_index = obj.data.uv_layers.find(LIGHTMAP_UV)
    bpy.ops.object.mode_set(mode="EDIT")
    bpy.ops.mesh.select_all(action="SELECT")
    bpy.ops.uv.smart_project(angle_limit=math.radians(72), island_margin=0.025)
    bpy.ops.object.mode_set(mode="OBJECT")
    obj.data.uv_layers.active_index = 0
    obj.select_set(False)


def create_module(
    name,
    parts,
    *,
    bevel=0.006,
    runtime_asset=None,
    mobile_exclude=False,
    bake_group="architecture",
    texel_density=96,
):
    if not name.startswith(PREFIX):
        raise ValueError(f"Precision architecture objects must use the {PREFIX} prefix")
    if not parts:
        raise ValueError(f"Cannot create empty architecture module: {name}")
    materials, material_indices = material_order(parts)
    bm = bmesh.new()
    for part in parts:
        result = add_part(bm, part)
        faces = {face for vertex in result["verts"] for face in vertex.link_faces}
        for face in faces:
            face.material_index = material_indices[part["material"]]
    bm.normal_update()

    mesh = bpy.data.meshes.new(f"{name}_Mesh")
    bm.to_mesh(mesh)
    bm.free()
    mesh.validate(verbose=False)
    mesh.update()

    obj = bpy.data.objects.new(name, mesh)
    bpy.data.collections[COLLECTION_NAME].objects.link(obj)
    for key in materials:
        obj.data.materials.append(bpy.data.materials[MATERIAL_NAMES[key]])

    obj["licenseAssetId"] = LICENSE_ID
    obj["techInteriorVersion"] = VERSION
    obj["bakeStatic"] = True
    obj["bakeGroup"] = bake_group
    obj["lightmapTexelDensity"] = int(texel_density)
    if runtime_asset:
        obj["runtimeAsset"] = runtime_asset
    if mobile_exclude:
        obj["mobileExclude"] = True

    if bevel > 0:
        modifier = obj.modifiers.new("CSG construction edge radius", "BEVEL")
        modifier.width = bevel
        modifier.segments = 3
        modifier.limit_method = "ANGLE"

    create_uv_sets(obj)
    return obj


def build_wall_panel_system():
    primary = []
    micro = []
    for side in (-1, 1):
        x_face = side * 14.63
        x_trim = side * 14.55
        inward = -side

        # Continuous recessed skirting: black cove, metal cap and a shallow
        # service reveal.  Gaps are left at the south entrance opening.
        primary.extend(
            [
                box((x_face, 0.0, 0.085), (0.075, 23.55, 0.17), "graphite"),
                box((x_trim, 0.0, 0.185), (0.028, 23.45, 0.018), "aluminium"),
            ]
        )

        for bay_y in (-6.0, 0.0, 6.0):
            # 4.58 x 5.02 m demountable panel frame with 12 mm visual joints.
            primary.extend(frame_yz(x_face, bay_y, 2.38, 5.04, 4.54, 0.095, 0.095, "graphite"))
            primary.extend(
                [
                    box((x_trim, bay_y, 4.66), (0.038, 5.04, 0.055), "aluminium"),
                    box((x_trim + inward * 0.008, bay_y, 0.285), (0.022, 4.86, 0.032), "bronze"),
                ]
            )
            for seam_y in (bay_y - 1.68, bay_y - 0.84, bay_y + 0.84, bay_y + 1.68):
                micro.append(box((x_trim + inward * 0.016, seam_y, 2.40), (0.018, 0.018, 3.94), "graphite"))
            for seam_z in (1.12, 3.60):
                micro.append(box((x_trim + inward * 0.016, bay_y, seam_z), (0.018, 4.76, 0.018), "graphite"))

        # Service pilasters articulate the boundaries between the three bays.
        for divider_y in (-3.0, 3.0):
            primary.extend(
                [
                    box((side * 14.37, divider_y, 2.28), (0.46, 0.52, 4.42), "plaster"),
                    box((side * 14.12, divider_y, 2.28), (0.035, 0.39, 4.18), "aluminium"),
                    box((side * 14.31, divider_y, 0.09), (0.56, 0.64, 0.18), "graphite"),
                    box((side * 14.31, divider_y, 4.51), (0.56, 0.64, 0.08), "graphite"),
                ]
            )

    # North wall uses the same construction language, with a continuous data
    # rail at eye level for future interpretive media.
    primary.extend(
        [
            box((0.0, 11.82, 0.085), (29.45, 0.075, 0.17), "graphite"),
            box((0.0, 11.74, 0.185), (29.30, 0.026, 0.018), "aluminium"),
            box((0.0, 11.72, 4.62), (29.25, 0.055, 0.095), "graphite"),
            box((0.0, 11.69, 4.55), (28.90, 0.022, 0.022), "teal"),
        ]
    )
    for seam_x in (-12.0, -9.0, -6.0, -3.0, 3.0, 6.0, 9.0, 12.0):
        micro.append(box((seam_x, 11.70, 2.34), (0.018, 0.018, 4.18), "graphite"))

    create_module(f"{PREFIX}wall_panel_primary", primary, bevel=0.005, texel_density=128)
    create_module(
        f"{PREFIX}wall_panel_shadow_joints",
        micro,
        bevel=0.0015,
        runtime_asset="details",
        mobile_exclude=True,
        bake_group="architecture-trim",
        texel_density=64,
    )


def build_ceiling_rafts():
    structural = []
    acoustic = []

    # Nested central ceiling halo.  The outer ring reads as a service gantry;
    # the inner ring frames the paper-light installation without touching it.
    structural.extend(frame_xy((0.0, 0.0, 5.08), (10.8, 8.9), 0.12, 0.13, "graphite"))
    structural.extend(frame_xy((0.0, 0.0, 5.02), (9.65, 7.75), 0.055, 0.055, "aluminium"))
    structural.extend(frame_xy((0.0, 0.0, 4.965), (9.40, 7.50), 0.038, 0.026, "teal"))

    # Three warm-white reflectors close the former black central void while
    # retaining 0.8 m shadow reveals between bays. They are authored into the
    # same Shell module as the primary frames, so source Mesh count and the
    # runtime light budget do not increase.
    for bay_y in (-8.0, 0.0, 8.0):
        structural.append(box((0.0, bay_y, 4.38), (6.40, 7.20, 0.04), "ceiling"))

    # Six suspended acoustic rafts.  Five narrow planks per bay create actual
    # depth, reveals and suspension hardware instead of one flat ceiling box.
    for side in (-1, 1):
        for bay_y in (-6.0, 0.0, 6.0):
            center_x = side * 10.55
            structural.extend(frame_xy((center_x, bay_y, 5.04), (6.15, 4.55), 0.065, 0.075, "aluminium"))
            for offset in (-2.40, -1.20, 0.0, 1.20, 2.40):
                acoustic.append(box((center_x + offset, bay_y, 4.965), (0.92, 4.25, 0.085), "acoustic"))
            for suspension_x in (center_x - 2.75, center_x + 2.75):
                for suspension_y in (bay_y - 1.95, bay_y + 1.95):
                    structural.append(
                        cylinder_between(
                            (suspension_x, suspension_y, 5.06),
                            (suspension_x, suspension_y, 5.34),
                            0.012,
                            "graphite",
                            segments=12,
                        )
                    )

    create_module(f"{PREFIX}ceiling_primary_frames", structural, bevel=0.004, texel_density=64)
    create_module(
        f"{PREFIX}ceiling_acoustic_rafts",
        acoustic,
        bevel=0.012,
        runtime_asset="details",
        bake_group="ceiling-acoustic",
        texel_density=96,
    )


def build_ceiling_services():
    """Add architectural HVAC hardware without duplicating the light rig.

    ``refine_baked_lighting.py`` owns the four lighting tracks, eighteen
    articulated heads, cove emitters and their bake-only sources.  Keeping
    those assets in one pass guarantees that fixture geometry and baked pools
    stay aligned while this pass remains responsible for ceiling construction.
    """

    vents = []

    for side in (-1, 1):
        for bay_y in (-6.0, 0.0, 6.0):
            # Slotted return-air grille with proper frame, plenum and six fins.
            vent_x = side * 13.45
            vents.extend(frame_xy((vent_x, bay_y, 5.025), (1.48, 0.44), 0.055, 0.055, "aluminium"))
            vents.append(box((vent_x, bay_y, 5.055), (1.34, 0.30, 0.035), "graphite"))
            for fin_x in (-0.48, -0.29, -0.10, 0.10, 0.29, 0.48):
                vents.append(box((vent_x + fin_x, bay_y, 4.998), (0.035, 0.26, 0.055), "aluminium"))

    create_module(
        f"{PREFIX}hvac_slot_grilles",
        vents,
        bevel=0.002,
        runtime_asset="details",
        bake_group="ceiling-services",
        texel_density=96,
    )


def build_entry_precision():
    parts = []
    # Six demountable ceiling cassettes under the 3.2 m compression ceiling.
    for x in (-2.45, -1.47, -0.49, 0.49, 1.47, 2.45):
        parts.extend(
            [
                box((x, -10.30, 3.095), (0.90, 3.10, 0.055), "acoustic"),
                box((x, -10.30, 3.058), (0.78, 2.92, 0.018), "plaster"),
            ]
        )
    # Aluminium U-channel at the inner threshold and layered side jambs.
    parts.extend(
        [
            box((-3.10, -8.62, 1.58), (0.10, 0.14, 3.05), "graphite"),
            box((3.10, -8.62, 1.58), (0.10, 0.14, 3.05), "graphite"),
            box((0.0, -8.62, 3.06), (6.30, 0.14, 0.10), "graphite"),
            box((-3.025, -8.54, 1.58), (0.025, 0.035, 2.86), "aluminium"),
            box((3.025, -8.54, 1.58), (0.025, 0.035, 2.86), "aluminium"),
            box((0.0, -8.54, 3.00), (6.03, 0.035, 0.025), "aluminium"),
            box((0.0, -8.51, 2.93), (5.86, 0.018, 0.035), "teal"),
        ]
    )
    # A narrow linear light slot guides the visitor through the compressed bay.
    for x in (-2.35, 0.0, 2.35):
        parts.extend(
            [
                box((x, -10.30, 3.035), (0.115, 2.60, 0.05), "graphite"),
                box((x, -10.30, 3.002), (0.072, 2.45, 0.014), "diffuser"),
            ]
        )
    create_module(
        f"{PREFIX}entry_ceiling_and_reveal",
        parts,
        bevel=0.004,
        bake_group="entry-architecture",
        texel_density=128,
    )


def build_floor_jointing():
    joints = []
    # 4 x 3 m large-format honed stone layout.  The 14 mm shadow joints sit
    # only 3 mm over the floor to avoid visible floating or navigation bumps.
    for x in (-12.0, -8.0, -4.0, 0.0, 4.0, 8.0, 12.0):
        joints.append(box((x, 0.0, 0.004), (0.014, 23.30, 0.008), "graphite"))
    for y in (-9.0, -6.0, -3.0, 0.0, 3.0, 6.0, 9.0):
        joints.append(box((0.0, y, 0.0045), (29.35, 0.014, 0.009), "graphite"))

    # Double arrival axis and six zone threshold bars in brushed metal.
    joints.extend(
        [
            box((-0.11, -9.70, 0.009), (0.018, 4.10, 0.012), "aluminium"),
            box((0.11, -9.70, 0.009), (0.018, 4.10, 0.012), "aluminium"),
        ]
    )
    for side in (-1, 1):
        for bay_y in (-6.0, 0.0, 6.0):
            joints.append(box((side * 8.10, bay_y, 0.010), (0.022, 3.85, 0.013), "bronze"))

    create_module(
        f"{PREFIX}large_format_floor_joints",
        joints,
        bevel=0.001,
        runtime_asset="details",
        bake_group="floor-trim",
        texel_density=48,
    )


def validate_pass(objects):
    names = [obj.name for obj in objects]
    if len(names) != len(set(names)):
        raise RuntimeError("Technology interior refinement created duplicate names")
    for obj in objects:
        if obj.type != "MESH" or not obj.data.polygons:
            raise RuntimeError(f"Invalid precision architecture mesh: {obj.name}")
        if any(abs(float(component) - 1.0) > 1e-5 for component in obj.scale):
            raise RuntimeError(f"Unapplied scale on precision architecture mesh: {obj.name}")
        if len(obj.data.uv_layers) < 2:
            raise RuntimeError(f"Missing lightmap UV on precision architecture mesh: {obj.name}")
        if obj.get("licenseAssetId") != LICENSE_ID:
            raise RuntimeError(f"Missing precision architecture licence tag: {obj.name}")


def main():
    ensure_contract()
    ensure_materials()
    removed = remove_previous_pass()
    build_wall_panel_system()
    build_ceiling_rafts()
    build_ceiling_services()
    build_entry_precision()
    build_floor_jointing()

    created = sorted(
        (obj for obj in bpy.data.objects if obj.get("techInteriorVersion") == VERSION),
        key=lambda obj: obj.name,
    )
    validate_pass(created)
    bpy.context.scene["techInteriorVersion"] = VERSION
    bpy.context.scene["techInteriorStyle"] = "compact-indoor-technology-museum"
    bpy.context.scene["techInteriorBakeReady"] = True
    bpy.context.scene["brightCeilingRevision"] = "r5"
    bpy.ops.wm.save_as_mainfile(filepath=bpy.data.filepath)

    report = {
        "version": VERSION,
        "source": str(Path(bpy.data.filepath).resolve()),
        "removed": removed,
        "created": [obj.name for obj in created],
        "meshObjects": len(created),
        "materials": sorted({slot.material.name for obj in created for slot in obj.material_slots if slot.material}),
        "lightmapUvObjects": sum(len(obj.data.uv_layers) >= 2 for obj in created),
        "detailsOverrides": sum(obj.get("runtimeAsset") == "details" for obj in created),
        "saved": True,
    }
    print(json.dumps(report, ensure_ascii=False, indent=2))


if __name__ == "__main__":
    main()
