import math
import sys
from pathlib import Path

import bpy

CURRENT_DIR = Path(__file__).resolve().parent
if str(CURRENT_DIR) not in sys.path:
    sys.path.insert(0, str(CURRENT_DIR))

import build_v22_full_gallery as base


ROOT = Path(__file__).resolve().parents[1]
SOURCE_BLEND_PATH = ROOT / "public" / "assets" / "blender" / "cloud-shadow-v26-full-gallery.blend"
MODEL_PATH = ROOT / "public" / "assets" / "models" / "cloud-shadow-v27-full-gallery.glb"
BLEND_PATH = ROOT / "public" / "assets" / "blender" / "cloud-shadow-v27-full-gallery.blend"
SHOT_DIR = ROOT / "qa-screenshots"


PROTECTED_PREFIXES = ("ANCHOR_", "ZONE_", "COLLISION_", "SPAWN_", "NAV_")


def rename_scene_version(previous="V26", current="V27"):
    for collection in bpy.data.collections:
        collection.name = collection.name.replace(previous, current)
    for obj in bpy.data.objects:
        obj.name = obj.name.replace(previous, current)
        for key in list(obj.keys()):
            if previous in key:
                obj[key.replace(previous, current)] = obj[key]
                del obj[key]
    for mesh in bpy.data.meshes:
        mesh.name = mesh.name.replace(previous, current)
    for curve in bpy.data.curves:
        curve.name = curve.name.replace(previous, current)
    for material in bpy.data.materials:
        material.name = material.name.replace(previous, current)
    for camera in bpy.data.cameras:
        camera.name = camera.name.replace(previous, current)
    for light in bpy.data.lights:
        light.name = light.name.replace(previous, current)
    if bpy.context.scene:
        bpy.context.scene.name = bpy.context.scene.name.replace(previous, current)


def material_by_tokens(*tokens, fallback=None):
    lowered = [token.lower() for token in tokens]
    for material in bpy.data.materials:
        name = material.name.lower()
        if all(token in name for token in lowered):
            return material
    if fallback is not None:
        return fallback()
    raise KeyError(f"Missing material for tokens: {tokens}")


def build_material_map():
    mats = {
        "stone_floor": material_by_tokens("warm grey stone"),
        "dark_stone": material_by_tokens("honed readable dark stone"),
        "cream_wall": material_by_tokens("warm ivory plaster"),
        "wall_core": material_by_tokens("honed ivory wall core"),
        "wall_face": material_by_tokens("fine plaster removable wall face"),
        "wood": material_by_tokens("smoked walnut"),
        "wood_light": material_by_tokens("oiled warm wood"),
        "black_steel": material_by_tokens("satin readable black steel"),
        "brass": material_by_tokens("brushed brass"),
        "glass": material_by_tokens("frosted museum glass"),
        "muted_glass": material_by_tokens("pale frosted graphic glass"),
        "screen": material_by_tokens("translucent shadow screen"),
        "warm_light": material_by_tokens("warm integrated light strip"),
        "warm_grazing": material_by_tokens("warm low wall grazing light"),
        "cyan_light": material_by_tokens("low cyan media glow"),
        "cyan": material_by_tokens("restrained cyan projection"),
        "paper_label": material_by_tokens("archive paper label"),
        "archive_paper": material_by_tokens("archive warm paper"),
        "craft_clay": material_by_tokens("craft clay"),
        "shadow_ink": material_by_tokens("matte shadow ink"),
        "dark_reveal": material_by_tokens("black recessed architectural reveal"),
    }
    mats["low_iron_glass"] = base.mat_principled(
        "V27 low iron case glass with real thickness - procedural",
        (0.72, 0.88, 0.84, 0.30),
        0.24,
        0.0,
        0.30,
    )
    mats["case_linen"] = base.mat_principled("V27 warm linen case deck - procedural", (0.72, 0.66, 0.54, 1), 0.82)
    mats["shadow_felt"] = base.mat_principled("V27 matte black conservation felt - procedural", (0.012, 0.012, 0.011, 1), 0.9)
    mats["soft_ivory"] = base.mat_principled("V27 softened ivory replacement wall face - procedural", (0.80, 0.76, 0.67, 1), 0.86)
    return mats


def create_collection(name):
    collection = bpy.data.collections.new(name)
    bpy.context.scene.collection.children.link(collection)
    return collection


def get_named_collection(fragment):
    for collection in bpy.data.collections:
        if fragment in collection.name:
            return collection
    raise KeyError(f"Missing collection containing {fragment!r}")


def safe_remove_object(obj):
    data = obj.data if hasattr(obj, "data") else None
    bpy.data.objects.remove(obj, do_unlink=True)
    if data and getattr(data, "users", 0) == 0:
        for datablocks in (bpy.data.meshes, bpy.data.curves, bpy.data.lights):
            try:
                if data.name in datablocks:
                    datablocks.remove(data)
                    break
            except TypeError:
                pass


def remove_low_precision_exhibit_blocks():
    patterns = [
        "origin_folded_timeline_black_frame",
        "origin_folded_timeline_shadow_paper_panel",
        "origin_table_vitrine_dark_plinth",
        "origin_table_vitrine_glass_hood",
        "origin_table_vitrine_brass_edge",
        "origin_vitrine_front_glass_thickness_edge",
        "origin_vitrine_rear_glass_thickness_edge",
        "origin_vitrine_left_black_gasket",
        "origin_vitrine_right_black_gasket",
        "craft_step_vitrine_walnut_plinth",
        "craft_step_vitrine_glass_hood",
        "craft_step_vitrine_brass_edge",
        "craft_vitrine_front_glass_edge",
        "craft_vitrine_black_gasket_left",
        "craft_vitrine_black_gasket_right",
    ]
    removed = []
    for obj in list(bpy.data.objects):
        if obj.name.startswith(PROTECTED_PREFIXES):
            continue
        lower_name = obj.name.lower()
        if any(pattern in lower_name for pattern in patterns):
            removed.append(obj.name)
            safe_remove_object(obj)
    print(f"V27 removed low precision exhibit blocks: {len(removed)}", flush=True)
    return removed


def local_offset(pos, yaw, local_x=0.0, local_y=0.0, local_z=0.0):
    return [
        pos[0] + math.cos(yaw) * local_x + math.sin(yaw) * local_z,
        pos[1] + local_y,
        pos[2] - math.sin(yaw) * local_x + math.cos(yaw) * local_z,
    ]


def add_local_box(prefix, suffix, pos, yaw, local_pos, size, mat, collection, bevel=0.0):
    return base.add_box(
        f"{prefix}_{suffix}",
        local_offset(pos, yaw, *local_pos),
        size,
        mat,
        yaw=yaw,
        collection=collection,
        bevel=bevel,
    )


def add_area_light(name, pos, target, energy, size, collection):
    bpy.ops.object.light_add(type="AREA", location=base.three_loc(pos))
    obj = bpy.context.object
    obj.name = name
    obj.data.energy = energy
    obj.data.size = size
    base.point_at(obj, target)
    base.link_to(collection, obj)
    return obj


def add_spot_light(name, pos, target, energy, spot_degrees, collection):
    bpy.ops.object.light_add(type="SPOT", location=base.three_loc(pos))
    obj = bpy.context.object
    obj.name = name
    obj.data.energy = energy
    obj.data.spot_size = math.radians(spot_degrees)
    obj.data.spot_blend = 0.62
    base.point_at(obj, target)
    base.link_to(collection, obj)
    return obj


def add_precise_table_vitrine(prefix, pos, yaw, width, depth, mats, collection, index=1, accent="warm"):
    light_mat = mats["cyan_light"] if accent == "cyan" else mats["warm_light"]
    local_prefix = f"{prefix}_{index:02d}"

    add_local_box(local_prefix, "shadow_recessed_toe_kick", pos, yaw, (0, 0.20, 0), (width - 0.46, 0.22, depth - 0.42), mats["black_steel"], collection, 0.010)
    add_local_box(local_prefix, "stone_leveling_plinth", pos, yaw, (0, 0.44, 0), (width, 0.38, depth), mats["dark_stone"], collection, 0.024)
    add_local_box(local_prefix, "smoked_walnut_case_body", pos, yaw, (0, 0.78, 0), (width - 0.24, 0.34, depth - 0.20), mats["wood"], collection, 0.020)
    add_local_box(local_prefix, "front_black_reveal_shadow_gap", pos, yaw, (0, 0.83, -depth * 0.51), (width - 0.46, 0.052, 0.045), mats["dark_reveal"], collection, 0.001)
    add_local_box(local_prefix, "rear_service_panel_reveal", pos, yaw, (0, 0.92, depth * 0.51), (width - 0.62, 0.045, 0.045), mats["black_steel"], collection, 0.001)
    add_local_box(local_prefix, "brass_toe_alignment_rule", pos, yaw, (0, 0.66, -depth * 0.51), (width - 0.82, 0.040, 0.045), mats["brass"], collection, 0.001)
    add_local_box(local_prefix, "warm_linen_conservation_deck", pos, yaw, (0, 1.17, 0), (width - 0.62, 0.055, depth - 0.58), mats["case_linen"], collection, 0.006)

    glass_y = 1.58
    glass_h = 0.86
    glass_w = width - 0.54
    glass_d = depth - 0.52
    t = 0.055
    add_local_box(local_prefix, "front_low_iron_glass_pane", pos, yaw, (0, glass_y, -glass_d * 0.5), (glass_w, glass_h, t), mats["low_iron_glass"], collection, 0.004)
    add_local_box(local_prefix, "rear_low_iron_glass_pane", pos, yaw, (0, glass_y, glass_d * 0.5), (glass_w, glass_h, t), mats["low_iron_glass"], collection, 0.004)
    add_local_box(local_prefix, "left_low_iron_glass_pane", pos, yaw, (-glass_w * 0.5, glass_y, 0), (t, glass_h, glass_d), mats["low_iron_glass"], collection, 0.004)
    add_local_box(local_prefix, "right_low_iron_glass_pane", pos, yaw, (glass_w * 0.5, glass_y, 0), (t, glass_h, glass_d), mats["low_iron_glass"], collection, 0.004)
    add_local_box(local_prefix, "top_low_iron_glass_lid", pos, yaw, (0, glass_y + glass_h * 0.5, 0), (glass_w, t, glass_d), mats["low_iron_glass"], collection, 0.004)

    for side, lx in (("left", -glass_w * 0.5), ("right", glass_w * 0.5)):
        add_local_box(local_prefix, f"{side}_black_neoprene_vertical_gasket", pos, yaw, (lx, glass_y, -glass_d * 0.5), (0.065, glass_h + 0.08, 0.065), mats["black_steel"], collection, 0.002)
        add_local_box(local_prefix, f"{side}_rear_black_neoprene_vertical_gasket", pos, yaw, (lx, glass_y, glass_d * 0.5), (0.065, glass_h + 0.08, 0.065), mats["black_steel"], collection, 0.002)
    add_local_box(local_prefix, "front_glass_thickness_reading_line", pos, yaw, (0, glass_y + glass_h * 0.52, -glass_d * 0.5), (glass_w, 0.032, 0.040), mats["cyan"], collection, 0.001)
    add_local_box(local_prefix, "rear_glass_thickness_reading_line", pos, yaw, (0, glass_y + glass_h * 0.52, glass_d * 0.5), (glass_w, 0.032, 0.040), mats["cyan"], collection, 0.001)
    add_local_box(local_prefix, "front_microclimate_vent_slot", pos, yaw, (width * 0.18, 1.02, -depth * 0.52), (width * 0.34, 0.035, 0.040), mats["black_steel"], collection, 0.001)
    add_local_box(local_prefix, "tiny_brass_case_lock", pos, yaw, (-width * 0.44, 1.24, -depth * 0.52), (0.16, 0.11, 0.055), mats["brass"], collection, 0.004)
    add_local_box(local_prefix, "paper_label_rail", pos, yaw, (0, 1.02, -depth * 0.67), (width * 0.62, 0.075, 0.18), mats["paper_label"], collection, 0.004)
    add_local_box(local_prefix, "inner_warm_case_liner", pos, yaw, (0, 1.42, glass_d * 0.31), (width * 0.70, 0.035, 0.040), light_mat, collection, 0.001)

    for support_i, lx in enumerate([-width * 0.22, width * 0.22], start=1):
        add_local_box(local_prefix, f"brass_specimen_mount_{support_i}", pos, yaw, (lx, 1.27, 0.05), (0.18, 0.13, depth * 0.32), mats["brass"], collection, 0.004)
        add_local_box(local_prefix, f"matte_shadow_artifact_float_{support_i}", pos, yaw, (lx + 0.10, 1.40, -0.05), (0.55, 0.08, 0.34), mats["shadow_felt"], collection, 0.006)


def add_origin_wall_case_precision(mats, collection):
    for i, z in enumerate([44, 38, 32, 26, 20], start=1):
        prefix = f"V27_origin_wall_case_precision_{i:02d}"
        pos = [-67.46, 2.45, z]
        yaw = math.pi / 2
        add_local_box(prefix, "left_depth_glass_edge", pos, yaw, (-1.44, 0, -0.05), (0.045, 3.15, 0.050), mats["low_iron_glass"], collection, 0.001)
        add_local_box(prefix, "right_depth_glass_edge", pos, yaw, (1.44, 0, -0.05), (0.045, 3.15, 0.050), mats["low_iron_glass"], collection, 0.001)
        add_local_box(prefix, "top_black_gasket_shadow_line", pos, yaw, (0, 1.62, -0.07), (3.02, 0.045, 0.052), mats["black_steel"], collection, 0.001)
        add_local_box(prefix, "bottom_black_gasket_shadow_line", pos, yaw, (0, -1.62, -0.07), (3.02, 0.045, 0.052), mats["black_steel"], collection, 0.001)
        for hinge_i, ly in enumerate([-1.12, 0.0, 1.12], start=1):
            add_local_box(prefix, f"brass_barrel_hinge_{hinge_i}", pos, yaw, (-1.66, ly, -0.11), (0.075, 0.24, 0.075), mats["brass"], collection, 0.003)
        for vent_i, lx in enumerate([-0.46, -0.23, 0.0, 0.23, 0.46], start=1):
            add_local_box(prefix, f"lower_microclimate_vent_slit_{vent_i}", pos, yaw, (lx, -1.36, -0.12), (0.14, 0.030, 0.045), mats["black_steel"], collection, 0.001)
        add_local_box(prefix, "round_brass_lock_keeper", pos, yaw, (1.58, -0.86, -0.11), (0.12, 0.12, 0.052), mats["brass"], collection, 0.004)
        add_local_box(prefix, "warm_reading_slot_under_lintel", pos, yaw, (0, 1.42, -0.16), (2.42, 0.035, 0.045), mats["warm_light"], collection, 0.001)


def add_articulated_origin_timeline(mats, collection, lights):
    panels = [
        ([-55.0, 2.58, 13.8], -0.52, 8.4, "A"),
        ([-47.4, 2.58, 16.6], 0.38, 8.8, "B"),
        ([-39.6, 2.58, 22.1], -0.48, 8.8, "C"),
        ([-33.6, 2.58, 31.2], 0.18, 9.4, "D"),
    ]
    for idx, (pos, yaw, width, suffix) in enumerate(panels, start=1):
        prefix = f"V27_origin_folded_timeline_refined_{suffix}"
        height = 3.32
        add_local_box(prefix, "soft_ivory_wall_backer", pos, yaw, (0, 0, 0.03), (width, height, 0.060), mats["soft_ivory"], collection, 0.006)
        add_local_box(prefix, "translucent_dynamic_content_carrier", pos, yaw, (0, 0.02, -0.035), (width - 0.62, height - 0.52, 0.044), mats["muted_glass"], collection, 0.004)
        add_local_box(prefix, "top_slender_black_steel_rail", pos, yaw, (0, height * 0.5 + 0.08, -0.10), (width + 0.24, 0.075, 0.070), mats["black_steel"], collection, 0.002)
        add_local_box(prefix, "bottom_shadow_sill", pos, yaw, (0, -height * 0.5 - 0.09, -0.08), (width + 0.10, 0.080, 0.075), mats["black_steel"], collection, 0.002)
        add_local_box(prefix, "left_hairline_steel_stile", pos, yaw, (-width * 0.5 - 0.04, 0, -0.08), (0.080, height + 0.30, 0.070), mats["black_steel"], collection, 0.002)
        add_local_box(prefix, "right_hairline_steel_stile", pos, yaw, (width * 0.5 + 0.04, 0, -0.08), (0.080, height + 0.30, 0.070), mats["black_steel"], collection, 0.002)
        add_local_box(prefix, "brass_caption_rail", pos, yaw, (0, -height * 0.5 - 0.36, -0.02), (width * 0.62, 0.070, 0.15), mats["brass"], collection, 0.002)
        add_local_box(prefix, "warm_lower_wash_line", pos, yaw, (0, -height * 0.5 + 0.18, -0.12), (width * 0.82, 0.036, 0.040), mats["warm_light"], collection, 0.001)
        for pin_i, lx in enumerate([-width * 0.38, 0, width * 0.38], start=1):
            add_local_box(prefix, f"tiny_brass_registration_pin_{pin_i}", pos, yaw, (lx, height * 0.5 - 0.36, -0.11), (0.10, 0.10, 0.050), mats["brass"], collection, 0.003)
        if idx in (2, 4):
            add_area_light(
                f"V27_render_origin_refined_timeline_soft_wash_{idx:02d}",
                local_offset(pos, yaw, 0, 1.15, -3.8),
                pos,
                44,
                3.2,
                lights,
            )


def add_craft_case_precision(mats, collection, lights):
    craft_cases = [
        (34.0, 51.0, -0.03),
        (42.2, 51.0, -0.01),
        (50.4, 51.0, 0.01),
        (58.6, 51.0, 0.03),
        (66.8, 51.0, 0.04),
        (34.0, 39.0, -0.02),
        (42.2, 39.0, 0.00),
        (50.4, 39.0, 0.02),
    ]
    for i, (x, z, yaw) in enumerate(craft_cases, start=1):
        add_precise_table_vitrine("V27_craft_process_precision_vitrine", [x, 0.0, z], yaw, 4.76, 2.28, mats, collection, i)
        add_local_box(f"V27_craft_process_precision_vitrine_{i:02d}", "front_drawer_hairline_pull", [x, 0.0, z], yaw, (0, 0.92, -1.28), (1.46, 0.046, 0.048), mats["brass"], collection, 0.002)
        if i in (1, 4, 6):
            add_local_box(f"V27_craft_process_precision_vitrine_{i:02d}", "small_black_tool_tray", [x, 0.0, z], yaw, (0.84, 1.36, 0.22), (0.88, 0.060, 0.42), mats["black_steel"], collection, 0.004)
            add_local_box(f"V27_craft_process_precision_vitrine_{i:02d}", "raw_hide_sample_on_linen", [x, 0.0, z], yaw, (-0.76, 1.39, -0.14), (0.48, 0.095, 0.34), mats["craft_clay"], collection, 0.006)


def add_origin_table_precision(mats, collection, lights):
    origin_cases = [(-58.0, 36.8, -0.08), (-49.0, 33.6, 0.0), (-40.0, 30.4, 0.08)]
    for i, (x, z, yaw) in enumerate(origin_cases, start=1):
        add_precise_table_vitrine("V27_origin_archive_precision_table_case", [x, 0.0, z], yaw, 5.04, 2.32, mats, collection, i)
        add_local_box(f"V27_origin_archive_precision_table_case_{i:02d}", "rolled_script_shadow_mount", [x, 0.0, z], yaw, (-0.64, 1.42, 0.18), (1.18, 0.070, 0.34), mats["archive_paper"], collection, 0.004)
        add_local_box(f"V27_origin_archive_precision_table_case_{i:02d}", "brass_scroll_roller_left", [x, 0.0, z], yaw, (-1.36, 1.46, 0.18), (0.10, 0.10, 0.64), mats["brass"], collection, 0.004)
        add_local_box(f"V27_origin_archive_precision_table_case_{i:02d}", "brass_scroll_roller_right", [x, 0.0, z], yaw, (0.14, 1.46, 0.18), (0.10, 0.10, 0.64), mats["brass"], collection, 0.004)
        add_area_light(f"V27_render_origin_table_case_reading_glow_{i:02d}", [x, 2.85, z - 1.6], [x, 1.34, z], 38, 2.2, lights)


def add_character_vitrine_precision(mats, collection):
    for i in range(27):
        col = i % 9
        row = i // 9
        x = -72 + col * 5.2
        z = -22 - row * 7
        yaw = 0.05 * (col - 4)
        prefix = f"V27_characters_case_precision_{i + 1:02d}"
        add_local_box(prefix, "front_top_glass_thickness", [x, 0.0, z + 0.28], yaw, (0, 2.74, -0.08), (1.78, 0.035, 0.035), mats["low_iron_glass"], collection, 0.001)
        add_local_box(prefix, "front_bottom_black_gasket", [x, 0.0, z + 0.28], yaw, (0, 0.36, -0.08), (1.78, 0.040, 0.040), mats["black_steel"], collection, 0.001)
        add_local_box(prefix, "left_door_hinge_pair_upper", [x, 0.0, z + 0.28], yaw, (-0.96, 2.36, -0.10), (0.065, 0.18, 0.045), mats["brass"], collection, 0.002)
        add_local_box(prefix, "left_door_hinge_pair_lower", [x, 0.0, z + 0.28], yaw, (-0.96, 1.18, -0.10), (0.065, 0.18, 0.045), mats["brass"], collection, 0.002)
        add_local_box(prefix, "round_side_lock", [x, 0.0, z + 0.28], yaw, (0.94, 1.52, -0.10), (0.095, 0.095, 0.045), mats["brass"], collection, 0.003)
        if i % 3 == 0:
            add_local_box(prefix, "tiny_paper_accession_tag", [x, 0.0, z + 0.28], yaw, (-0.42, 0.78, -0.10), (0.30, 0.050, 0.12), mats["paper_label"], collection, 0.002)


def add_track_lighting_precision(mats, collection, lights):
    track_specs = [
        ("origin", [(-63.5, 45.5), (-55.5, 45.5), (-47.5, 45.5), (-39.5, 45.5), (-31.5, 45.5)], -0.10, 5.25),
        ("craft", [(36, 56), (50, 56), (64, 56), (50, 36)], 0.0, 5.22),
    ]
    for zone, points, yaw, y in track_specs:
        for i, (x, z) in enumerate(points, start=1):
            prefix = f"V27_{zone}_track_detail_{i:02d}"
            add_local_box(prefix, "black_track_busbar_slot", [x, y, z], yaw, (0, 0, 0), (5.2, 0.08, 0.075), mats["black_steel"], collection, 0.002)
            for j, lx in enumerate([-1.72, 0.0, 1.72], start=1):
                add_local_box(prefix, f"adjustable_spot_body_{j}", [x, y, z], yaw, (lx, -0.28, -0.18), (0.30, 0.22, 0.22), mats["black_steel"], collection, 0.008)
                add_local_box(prefix, f"warm_lens_disc_{j}", [x, y, z], yaw, (lx, -0.42, -0.30), (0.18, 0.030, 0.18), mats["warm_light"], collection, 0.003)
                add_local_box(prefix, f"short_tilt_yoke_{j}", [x, y, z], yaw, (lx, -0.18, -0.08), (0.22, 0.20, 0.030), mats["brass"], collection, 0.001)


def add_wall_harmony_corrections(mats, collection):
    # Low curatorial datum rails break up hard sightlines without reading as new full-height walls.
    for i, (pos, yaw, width) in enumerate(
        [
            ([-32.9, 1.38, 31.8], 0.18, 6.4),
            ([25.0, 1.36, 42.0], math.pi / 2, 5.8),
        ],
        start=1,
    ):
        prefix = f"V27_wall_harmony_low_curatorial_datum_{i:02d}"
        add_local_box(prefix, "dark_recessed_base", pos, yaw, (0, -0.42, 0.0), (width, 0.26, 0.26), mats["black_steel"], collection, 0.010)
        add_local_box(prefix, "ivory_caption_face", pos, yaw, (0, 0.02, -0.02), (width - 0.34, 0.76, 0.050), mats["soft_ivory"], collection, 0.004)
        add_local_box(prefix, "frosted_dynamic_marker_glass", pos, yaw, (0, 0.16, -0.07), (width - 1.10, 0.46, 0.040), mats["muted_glass"], collection, 0.003)
        add_local_box(prefix, "upper_black_shadow_line", pos, yaw, (0, 0.48, -0.08), (width * 0.82, 0.036, 0.040), mats["black_steel"], collection, 0.001)
        add_local_box(prefix, "low_warm_wash_slot", pos, yaw, (0, -0.34, -0.08), (width * 0.66, 0.032, 0.038), mats["warm_light"], collection, 0.001)
        for lx in (-width * 0.38, 0.0, width * 0.38):
            add_local_box(prefix, "brass_service_pin", pos, yaw, (lx, 0.34, -0.08), (0.08, 0.08, 0.045), mats["brass"], collection, 0.002)


def build_V27_precision_layer(mats, collections):
    precision = create_collection("V27 high precision exhibit case and wall harmony correction layer")
    lights = collections["Lights"]

    print("V27 precision: articulated origin timeline", flush=True)
    add_articulated_origin_timeline(mats, precision, lights)
    print("V27 precision: origin wall cases", flush=True)
    add_origin_wall_case_precision(mats, precision)
    print("V27 precision: origin table cases", flush=True)
    add_origin_table_precision(mats, precision, lights)
    print("V27 precision: craft table cases", flush=True)
    add_craft_case_precision(mats, precision, lights)
    print("V27 precision: character vitrines", flush=True)
    add_character_vitrine_precision(mats, precision)
    print("V27 precision: track lighting", flush=True)
    add_track_lighting_precision(mats, precision, lights)
    print("V27 precision: wall harmony corrections", flush=True)
    add_wall_harmony_corrections(mats, precision)

    add_area_light("V27_render_precision_origin_soft_room_fill", [-50, 4.2, 37], [-58, 1.4, 33], 52, 6.8, lights)
    add_area_light("V27_render_precision_craft_case_fill", [49, 4.5, 47], [49, 1.2, 45], 54, 7.2, lights)


def build_scene(render=False):
    print("V27 open V26 source blend", flush=True)
    bpy.ops.wm.open_mainfile(filepath=str(SOURCE_BLEND_PATH))
    print("V27 rename scene", flush=True)
    rename_scene_version()
    print("V27 remove low precision exhibit blocks", flush=True)
    remove_low_precision_exhibit_blocks()
    print("V27 collect materials", flush=True)
    mats = build_material_map()
    collections = {
        "Lights": get_named_collection("render-only lighting"),
    }
    print("V27 add high precision exhibit case layer", flush=True)
    build_V27_precision_layer(mats, collections)
    print("V27 precision layer done", flush=True)
    if render:
        render_shots()


def render_shots():
    SHOT_DIR.mkdir(parents=True, exist_ok=True)
    cameras = {
        "roofcut": base.add_render_camera("V27_camera_roofcut_overview", [0, 104, 0], [0, 0, 0], ortho=152),
        "entry": base.add_render_camera("V27_camera_entry_ritual_axis", [0, 1.72, 63.2], [0, 2.95, 23], lens=24),
        "forum": base.add_render_camera("V27_camera_forum_shadow_theatre", [7.6, 1.95, 17.0], [0, 2.65, -7.4], lens=26),
        "origin": base.add_render_camera("V27_camera_origin_precision_section", [-24, 1.85, 42], [-59, 2.5, 30], lens=22),
        "craft": base.add_render_camera("V27_camera_craft_precision_section", [26, 1.9, 53], [58, 2.4, 43], lens=22),
        "regions": base.add_render_camera("V27_camera_regions_map_section", [42, 1.9, 4.5], [64, 2.65, -10], lens=25),
        "characters": base.add_render_camera("V27_camera_characters_vitrine_section", [-78, 1.9, -31], [-40, 2.4, -40], lens=22),
        "heritage": base.add_render_camera("V27_camera_heritage_archive_section", [31, 1.9, -35], [8, 2.55, -56], lens=24),
        "ai": base.add_render_camera("V27_camera_ai_lab_section", [80, 1.95, -30], [58, 2.45, -54], lens=25),
    }

    ceiling = get_named_collection("ceiling baffles")
    original_ceiling_render = {obj.name: obj.hide_render for obj in ceiling.objects}
    try:
        for obj in ceiling.objects:
            obj.hide_render = True
        bpy.context.scene.camera = cameras["roofcut"]
        bpy.context.scene.render.filepath = str(SHOT_DIR / "v27-full-gallery-roofcut.png")
        bpy.ops.render.render(write_still=True)
    finally:
        for obj in ceiling.objects:
            obj.hide_render = original_ceiling_render.get(obj.name, False)

    for key in ("entry", "forum", "origin", "craft", "regions", "characters", "heritage", "ai"):
        bpy.context.scene.camera = cameras[key]
        bpy.context.scene.render.filepath = str(SHOT_DIR / f"v27-full-gallery-{key}.png")
        bpy.ops.render.render(write_still=True)


def export_files():
    MODEL_PATH.parent.mkdir(parents=True, exist_ok=True)
    BLEND_PATH.parent.mkdir(parents=True, exist_ok=True)
    bpy.ops.wm.save_as_mainfile(filepath=str(BLEND_PATH))
    bpy.ops.export_scene.gltf(
        filepath=str(MODEL_PATH),
        export_format="GLB",
        export_extras=True,
        export_apply=False,
        export_lights=True,
    )


def main():
    build_scene(render=True)
    export_files()
    print("V27 full gallery exported")
    print(f"BLEND: {BLEND_PATH}")
    print(f"GLB: {MODEL_PATH}")
    print(f"SHOTS: {SHOT_DIR / 'v27-full-gallery-roofcut.png'}")


if __name__ == "__main__":
    main()
