import math
import sys
from pathlib import Path

import bpy

CURRENT_DIR = Path(__file__).resolve().parent
if str(CURRENT_DIR) not in sys.path:
    sys.path.insert(0, str(CURRENT_DIR))

import build_v22_full_gallery as base


ROOT = Path(__file__).resolve().parents[1]
SOURCE_BLEND_PATH = ROOT / "public" / "assets" / "blender" / "cloud-shadow-v23-full-gallery.blend"
MODEL_PATH = ROOT / "public" / "assets" / "models" / "cloud-shadow-v24-full-gallery.glb"
BLEND_PATH = ROOT / "public" / "assets" / "blender" / "cloud-shadow-v24-full-gallery.blend"
SHOT_DIR = ROOT / "qa-screenshots"


def rename_scene_version(previous="V23", current="V24"):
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
    return {
        "stone_floor": material_by_tokens("warm grey stone"),
        "dark_stone": material_by_tokens("honed readable dark stone"),
        "cream_wall": material_by_tokens("warm ivory plaster"),
        "shadow_wall": material_by_tokens("deep umber shadow"),
        "wood": material_by_tokens("smoked walnut"),
        "wood_light": material_by_tokens("oiled warm wood"),
        "black_steel": material_by_tokens("satin readable black steel"),
        "brass": material_by_tokens("brushed brass"),
        "glass": material_by_tokens("frosted museum glass"),
        "screen": material_by_tokens("translucent shadow screen"),
        "lantern": material_by_tokens("warm square lantern"),
        "cyan": material_by_tokens("restrained cyan projection"),
        "warm_light": material_by_tokens("warm integrated light strip"),
        "cyan_light": material_by_tokens("low cyan media glow"),
        "craft_clay": material_by_tokens("craft clay"),
        "regions_teal": material_by_tokens("muted regional teal lacquer"),
        "characters_plum": material_by_tokens("deep plum character"),
        "archive_paper": material_by_tokens("archive warm paper"),
        "ai_dark": material_by_tokens("quiet black glass"),
        "vellum_panel": material_by_tokens("warm vellum"),
        "paper_label": material_by_tokens("archive paper label"),
        "soft_teal_glass": material_by_tokens("muted teal translucent"),
        "shadow_ink": base.mat_principled("V24 matte shadow ink inlay - procedural", (0.022, 0.021, 0.019, 1), 0.88, 0.0),
        "soft_wall_light": base.mat_principled(
            "V24 warm indirect plaster glow - procedural",
            (1.0, 0.73, 0.42, 1),
            0.38,
            0,
            1,
            (1.0, 0.56, 0.24, 1),
            1.25,
        ),
    }


def create_v24_collection():
    collection = bpy.data.collections.new("V24 spatial focus, curatorial readability, and gallery depth layer")
    bpy.context.scene.collection.children.link(collection)
    return collection


def add_area_light(name, pos, target, energy, size, collection):
    bpy.ops.object.light_add(type="AREA", location=base.three_loc(pos))
    obj = bpy.context.object
    obj.name = name
    obj.data.energy = energy
    obj.data.size = size
    base.point_at(obj, target)
    base.link_to(collection, obj)
    return obj


def add_label(name, text, pos, size, material, yaw=0.0, collection=None, align="CENTER"):
    return base.add_label(name, text, pos, size, material, yaw=yaw, collection=collection, align=align)


def add_backlit_frame(prefix, pos, size, mats, collection, yaw=0.0, accent="warm", index=1):
    x, y, z = pos
    width, height, depth = size
    light = mats["cyan_light"] if accent == "cyan" else mats["warm_light"]
    base.add_box(f"{prefix}_black_shadowbox_frame_{index:02d}", [x, y, z], [width + 0.42, height + 0.34, depth], mats["black_steel"], yaw=yaw, collection=collection, bevel=0.012)
    base.add_box(f"{prefix}_translucent_content_carrier_glass_{index:02d}", [x, y, z - 0.05], [width, height, 0.045], mats["glass"], yaw=yaw, collection=collection, bevel=0.008)
    base.add_box(f"{prefix}_warm_inner_light_rule_top_{index:02d}", [x, y + height * 0.42, z + 0.02], [width * 0.82, 0.035, 0.04], light, yaw=yaw, collection=collection, bevel=0.001)
    base.add_box(f"{prefix}_brass_caption_shelf_{index:02d}", [x, y - height * 0.46, z + 0.06], [width * 0.68, 0.055, 0.075], mats["brass"], yaw=yaw, collection=collection, bevel=0.002)


def add_floor_route_segment(name, pos, size, mats, collection, yaw=0.0, accent="brass"):
    material = mats["cyan_light"] if accent == "cyan" else mats["brass"]
    base.add_box(name, pos, size, material, yaw=yaw, collection=collection, bevel=0.001)
    base.add_box(f"{name}_shadow_reveal", [pos[0], pos[1] - 0.004, pos[2]], [size[0] + 0.18, 0.01, size[2] + 0.18], mats["shadow_ink"], yaw=yaw, collection=collection, bevel=0.001)


def add_puppet_shadow_cluster(prefix, center, mats, collection, yaw=0.0, scale=1.0, index=1):
    x, y, z = center
    base.add_box(f"{prefix}_leather_body_cutout_{index:02d}", [x, y + 0.26 * scale, z], [0.34 * scale, 0.55 * scale, 0.035], mats["shadow_ink"], yaw=yaw, collection=collection, bevel=0.005)
    base.add_box(f"{prefix}_head_cutout_{index:02d}", [x, y + 0.64 * scale, z], [0.23 * scale, 0.24 * scale, 0.035], mats["brass"], yaw=yaw + 0.06, collection=collection, bevel=0.008)
    for side, sx in (("l", -1), ("r", 1)):
        base.add_box(f"{prefix}_{side}_jointed_arm_cutout_{index:02d}", [x + sx * 0.32 * scale, y + 0.42 * scale, z], [0.12 * scale, 0.42 * scale, 0.028], mats["shadow_ink"], yaw=yaw + sx * 0.32, collection=collection, bevel=0.004)
        base.add_box(f"{prefix}_{side}_control_rod_{index:02d}", [x + sx * 0.50 * scale, y + 0.08 * scale, z + 0.02], [0.026 * scale, 0.82 * scale, 0.022], mats["black_steel"], yaw=yaw + sx * 0.08, collection=collection, bevel=0.002)
    base.add_box(f"{prefix}_clear_mounting_pin_{index:02d}", [x, y - 0.12 * scale, z], [0.66 * scale, 0.035, 0.20 * scale], mats["glass"], yaw=yaw, collection=collection, bevel=0.004)


def build_V24_spatial_focus_layer(mats, collections):
    v24 = create_v24_collection()
    lights = collections["Lights"]

    # Entry: a layered vestibule and legible public threshold, so the first view reads like a museum arrival.
    for i, z in enumerate([63.2, 60.4, 57.6], start=1):
        width = 17.6 - i * 1.8
        base.add_box(f"V24_entry_layered_vellum_shadow_gateway_{i:02d}", [0, 3.25 + i * 0.12, z], [width, 1.05, 0.055], mats["vellum_panel"], collection=v24, bevel=0.01)
        base.add_box(f"V24_entry_gateway_warm_bottom_edge_{i:02d}", [0, 2.72 + i * 0.12, z + 0.02], [width * 0.84, 0.045, 0.04], mats["warm_light"], collection=v24, bevel=0.001)
        base.add_box(f"V24_entry_gateway_black_suspension_pin_{i:02d}_west", [-width * 0.43, 4.0 + i * 0.1, z], [0.055, 0.65, 0.04], mats["black_steel"], collection=v24, bevel=0.001)
        base.add_box(f"V24_entry_gateway_black_suspension_pin_{i:02d}_east", [width * 0.43, 4.0 + i * 0.1, z], [0.055, 0.65, 0.04], mats["black_steel"], collection=v24, bevel=0.001)
    add_label("V24_entry_vellum_cloud_shadow_wordmark", "CLOUD SHADOW", [0, 3.52, 57.54], 0.44, mats["brass"], collection=v24)
    add_floor_route_segment("V24_entry_brass_arrival_axis_double_rule", [0, 0.205, 56.4], [0.16, 0.025, 9.2], mats, v24)
    for x, label in [(-7.9, "VISIT"), (7.9, "GUIDE")]:
        add_backlit_frame(f"V24_entry_{label.lower()}_side_orientation_case", [x, 2.25, 55.2], [2.25, 2.2, 0.16], mats, v24, yaw=0.0, index=1)
        add_label(f"V24_entry_{label.lower()}_orientation_short_label", label, [x, 1.12, 55.08], 0.16, mats["paper_label"], collection=v24)
        base.add_box(f"V24_entry_{label.lower()}_black_steel_case_stand", [x, 0.78, 55.42], [2.45, 0.58, 0.32], mats["black_steel"], collection=v24, bevel=0.015)
    add_area_light("V24_render_entry_vellum_arrival_softbox", [0, 4.7, 58.2], [0, 1.2, 51.2], 105, 8.6, lights)

    # Public spine: stronger perspective rhythm, route stitches, and compact zone identifiers.
    for i, z in enumerate([52, 46, 40, 34, 28, 22, 16, 10], start=1):
        base.add_box(f"V24_spine_lantern_shadow_tray_warm_reflector_{i:02d}", [0, 4.02, z], [5.8, 0.045, 0.08], mats["warm_light"], collection=v24, bevel=0.001)
        base.add_box(f"V24_spine_overhead_black_datum_line_{i:02d}", [0, 5.03, z - 2.05], [11.8, 0.055, 0.055], mats["black_steel"], collection=v24, bevel=0.001)
        add_floor_route_segment(f"V24_spine_floor_route_stitch_{i:02d}", [0, 0.215, z - 0.7], [0.12, 0.02, 1.85], mats, v24)
        if i in (2, 4, 6):
            add_area_light(f"V24_render_spine_lantern_readability_pool_{i:02d}", [0, 4.25, z], [0, 1.0, z - 1.5], 54, 5.8, lights)

    zone_signs = [
        ("origin", "01", "ORIGIN", [-9.25, 2.42, 35.6], math.pi / 2, "warm"),
        ("craft", "03", "CRAFT", [9.25, 2.42, 43.4], -math.pi / 2, "warm"),
        ("regions", "02", "REGIONS", [9.25, 2.42, 11.2], -math.pi / 2, "cyan"),
        ("characters", "04", "CHARACTER", [-9.25, 2.42, -25.6], math.pi / 2, "warm"),
        ("heritage", "05", "HERITAGE", [-1.8, 2.42, -25.7], 0, "warm"),
        ("ai", "06", "AI LAB", [9.25, 2.42, -28.8], -math.pi / 2, "cyan"),
    ]
    for key, number, title, pos, yaw, accent in zone_signs:
        light = mats["cyan_light"] if accent == "cyan" else mats["warm_light"]
        base.add_box(f"V24_spine_{key}_freestanding_direction_totem_black_body", pos, [0.62, 2.2, 0.22], mats["black_steel"], yaw=yaw, collection=v24, bevel=0.012)
        base.add_box(f"V24_spine_{key}_direction_totem_luminous_edge", [pos[0], pos[1] + 0.52, pos[2] + 0.08], [0.48, 0.04, 0.05], light, yaw=yaw, collection=v24, bevel=0.001)
        add_label(f"V24_spine_{key}_direction_totem_number", number, [pos[0], pos[1] + 0.22, pos[2] + 0.11], 0.20, mats["brass"], yaw=yaw, collection=v24)
        add_label(f"V24_spine_{key}_direction_totem_title", title, [pos[0], pos[1] - 0.20, pos[2] + 0.11], 0.105, mats["paper_label"], yaw=yaw, collection=v24)

    # Forum: add layered scrims, stage wings, technical rail, and readable seating cues.
    for i, z in enumerate([-8.22, -7.72, -7.22], start=1):
        base.add_box(f"V24_forum_parallax_shadow_scrim_layer_{i:02d}", [0, 3.0, z], [14.2 - i * 0.7, 3.65 - i * 0.16, 0.035], mats["screen"], collection=v24, bevel=0.006)
        base.add_box(f"V24_forum_scrim_lower_warm_tension_line_{i:02d}", [0, 1.14 + i * 0.06, z + 0.02], [12.2 - i * 0.6, 0.035, 0.035], mats["warm_light"], collection=v24, bevel=0.001)
    for side, x in [("west", -9.35), ("east", 9.35)]:
        base.add_box(f"V24_forum_{side}_folded_black_stage_wing_front", [x, 2.85, -5.6], [0.32, 3.95, 3.2], mats["black_steel"], collection=v24, bevel=0.018)
        base.add_box(f"V24_forum_{side}_warm_wing_reveal_line", [x * 0.985, 2.35, -4.1], [0.035, 2.45, 0.045], mats["warm_light"], collection=v24, bevel=0.001)
    base.add_box("V24_forum_overhead_black_technical_batten", [0, 4.76, -4.7], [12.4, 0.12, 0.16], mats["black_steel"], collection=v24, bevel=0.006)
    for i, x in enumerate([-4.8, -2.4, 0, 2.4, 4.8], start=1):
        base.add_box(f"V24_forum_batten_adjustable_pinspot_body_{i:02d}", [x, 4.42, -4.68], [0.32, 0.22, 0.24], mats["black_steel"], collection=v24, bevel=0.01)
        base.add_box(f"V24_forum_batten_pinspot_warm_lens_{i:02d}", [x, 4.24, -4.50], [0.18, 0.035, 0.18], mats["warm_light"], collection=v24, bevel=0.004)
    for row, radius in enumerate([8.8, 10.8, 12.8], start=1):
        for idx, angle in enumerate(range(-52, 58, 26), start=1):
            rad = math.radians(angle)
            x = math.sin(rad) * radius
            z = 4.2 + math.cos(rad) * 4.1
            base.add_box(f"V24_forum_row_{row}_seat_under_glow_{idx:02d}", [x, 0.42 + row * 0.14, z], [1.22, 0.032, 0.04], mats["warm_light"], yaw=-rad, collection=v24, bevel=0.001)
    add_puppet_shadow_cluster("V24_forum_screen_feature_shadow_puppet", [-3.8, 2.4, -7.08], mats, v24, yaw=0.03, scale=1.25, index=1)
    add_puppet_shadow_cluster("V24_forum_screen_feature_shadow_puppet", [3.9, 2.35, -7.04], mats, v24, yaw=-0.05, scale=1.1, index=2)
    add_area_light("V24_render_forum_stage_face_warm_key", [0, 4.2, 3.8], [0, 1.4, -4.8], 90, 7.4, lights)

    # Origin archive: make timeline and wall cases clearer from the doorway.
    for i, z in enumerate([44, 38, 32, 26, 20], start=1):
        base.add_box(f"V24_origin_wall_case_ivory_backing_lit_margin_{i:02d}", [-67.49, 2.45, z], [0.035, 2.72, 3.72], mats["cream_wall"], collection=v24, bevel=0.004)
        base.add_box(f"V24_origin_wall_case_inner_shadow_object_float_{i:02d}", [-67.42, 2.25, z], [0.03, 1.2, 1.05], mats["shadow_ink"], collection=v24, bevel=0.006)
        base.add_box(f"V24_origin_wall_case_short_caption_plinth_{i:02d}", [-65.42, 1.04, z - 1.24], [1.76, 0.08, 0.36], mats["paper_label"], collection=v24, bevel=0.004)
    for i, (x, z, yaw) in enumerate([(-57.2, 36.8, -0.08), (-48.6, 33.6, 0.0), (-40.2, 30.4, 0.08)], start=1):
        add_backlit_frame("V24_origin_low_table_archival_vellum_caption", [x, 2.06, z + 1.35], [2.6, 1.1, 0.12], mats, v24, yaw=yaw, index=i)

    # Craft: make the process tables feel like real workstations rather than repeated boxes.
    craft_cases = [(34, 51), (42.2, 51), (50.4, 51), (58.6, 51), (66.8, 51), (34, 39), (42.2, 39), (50.4, 39)]
    for i, (x, z) in enumerate(craft_cases, start=1):
        base.add_box(f"V24_craft_workstation_shadow_gap_under_glass_{i:02d}", [x, 1.66, z], [3.78, 0.04, 1.48], mats["shadow_ink"], collection=v24, bevel=0.001)
        base.add_box(f"V24_craft_workstation_front_drawer_pull_{i:02d}", [x, 0.94, z - 1.05], [1.55, 0.06, 0.07], mats["brass"], collection=v24, bevel=0.004)
        base.add_box(f"V24_craft_workstation_small_tool_tray_{i:02d}", [x + 0.74, 1.86, z + 0.22], [0.92, 0.045, 0.42], mats["black_steel"], collection=v24, bevel=0.006)
        base.add_box(f"V24_craft_workstation_sample_piece_{i:02d}", [x - 0.62, 1.91, z - 0.08], [0.38, 0.11, 0.32], mats["craft_clay"], collection=v24, bevel=0.006)
    for i, z in enumerate([55, 51, 47, 43, 39, 35, 31], start=1):
        base.add_box(f"V24_craft_tool_wall_individual_shadow_tool_{i:02d}", [77.56, 2.28, z], [0.035, 0.62, 0.18], mats["shadow_ink"], collection=v24, bevel=0.003)
        base.add_box(f"V24_craft_tool_wall_brass_mount_pin_{i:02d}", [77.52, 2.78, z + 0.24], [0.035, 0.08, 0.08], mats["brass"], collection=v24, bevel=0.002)

    # Regions: give the map wall and island cases layered cartographic depth.
    for i, (x, z) in enumerate([(48, 17), (57, 17), (66, 17), (75, 17), (48, 9), (57, 9), (66, 9), (75, 9)], start=1):
        add_backlit_frame("V24_regions_branch_school_readable_lightbox", [x, 2.36, z + 0.12], [3.82, 1.92, 0.12], mats, v24, yaw=math.pi, accent="warm", index=i)
        base.add_box(f"V24_regions_branch_case_topographic_piece_{i:02d}", [x, 0.98, z - 2.18], [1.15, 0.09, 0.52], mats["regions_teal"], collection=v24, bevel=0.01)
    for i, x in enumerate([52, 57, 62, 67, 72], start=1):
        base.add_box(f"V24_regions_map_layered_glass_contour_{i:02d}", [x, 3.05 + i * 0.05, -9.76], [3.4, 0.03, 0.035], mats["cyan_light"], collection=v24, bevel=0.001)
        base.add_box(f"V24_regions_map_brass_school_pin_{i:02d}", [x, 2.42 + 0.2 * (i % 2), -9.70], [0.11, 0.28, 0.04], mats["brass"], collection=v24, bevel=0.003)

    # Character gallery: row rhythm and puppet mounts that read from the aisle.
    for row, z in enumerate([-22, -29, -36, -43], start=1):
        base.add_box(f"V24_characters_row_{row}_continuous_black_shadow_shelf", [-51.2, 0.88, z + 0.54], [44.0, 0.08, 0.18], mats["black_steel"], collection=v24, bevel=0.004)
        base.add_box(f"V24_characters_row_{row}_warm_vitrine_header_glow", [-51.2, 3.08, z + 0.22], [43.2, 0.04, 0.035], mats["warm_light"], collection=v24, bevel=0.001)
        for i, x in enumerate([-72, -61.6, -51.2, -40.8, -30.4], start=1):
            add_puppet_shadow_cluster(f"V24_characters_row_{row}_near_puppet", [x, 1.42, z + 0.32], mats, v24, yaw=0.03 * (i - 3), scale=0.64, index=i)

    # Heritage: archive room and performance wall get softer human-scale anchors.
    for i, x in enumerate([-6, -0.2, 5.6, 11.4, 17.2, 23.0], start=1):
        base.add_box(f"V24_heritage_archive_cabinet_internal_document_stack_{i:02d}", [x, 1.94, -27.5], [2.55, 0.08, 0.12], mats["archive_paper"], collection=v24, bevel=0.004)
        base.add_box(f"V24_heritage_archive_cabinet_vertical_index_tab_{i:02d}", [x - 1.2, 2.55, -27.45], [0.16, 0.5, 0.04], mats["brass"], collection=v24, bevel=0.002)
    for i, x in enumerate([-5.6, 0, 5.6, 11.2, 16.8, 22.4, 28.0], start=1):
        base.add_box(f"V24_heritage_oral_history_listening_marker_{i:02d}", [x, 0.205, -47.8], [0.86, 0.025, 0.86], mats["warm_light"], collection=v24, bevel=0.002)
    base.add_box("V24_heritage_performance_side_curtain_left_shadow_plane", [3.0, 2.88, -59.78], [0.42, 3.55, 0.045], mats["shadow_ink"], collection=v24, bevel=0.004)
    base.add_box("V24_heritage_performance_side_curtain_right_shadow_plane", [21.0, 2.88, -59.78], [0.42, 3.55, 0.045], mats["shadow_ink"], collection=v24, bevel=0.004)

    # AI Lab: pull the tech language back into warm museum furniture.
    for i in range(9):
        x = 49 + (i % 3) * 10
        z = -32 - (i // 3) * 8
        base.add_box(f"V24_ai_station_walnut_warm_privacy_canopy_{i+1:02d}", [x, 3.42, z - 0.28], [4.85, 0.12, 1.68], mats["wood"], collection=v24, bevel=0.014)
        base.add_box(f"V24_ai_station_warm_keyboard_pool_{i+1:02d}", [x, 1.31, z - 0.28], [3.1, 0.035, 0.45], mats["warm_light"], collection=v24, bevel=0.001)
        base.add_box(f"V24_ai_station_tiny_brass_status_key_{i+1:02d}", [x - 1.82, 1.42, z - 0.36], [0.16, 0.08, 0.16], mats["brass"], collection=v24, bevel=0.003)
    for i, x in enumerate([52, 58, 64, 70], start=1):
        base.add_box(f"V24_ai_main_screen_shadow_mountain_analog_trace_{i:02d}", [x, 3.02 + 0.12 * i, -57.68], [2.2, 0.04, 0.035], mats["shadow_ink"], yaw=-0.12 + i * 0.05, collection=v24, bevel=0.002)

    # Small visitor stay points reinforce circulation without adding physical barriers.
    stay_points = [
        ("entry_pause", [0, 0.225, 51.2], [2.4, 0.02, 0.26], 0.0, "warm"),
        ("origin_threshold", [-20.2, 0.225, 36.8], [0.26, 0.02, 2.2], math.pi / 2, "warm"),
        ("craft_threshold", [23.8, 0.225, 46.0], [0.26, 0.02, 2.2], math.pi / 2, "warm"),
        ("regions_threshold", [23.2, 0.225, 12.0], [0.26, 0.02, 2.2], math.pi / 2, "cyan"),
        ("characters_threshold", [-22.6, 0.225, -28.8], [0.26, 0.02, 2.2], math.pi / 2, "warm"),
        ("ai_threshold", [34.2, 0.225, -29.8], [0.26, 0.02, 2.2], math.pi / 2, "cyan"),
    ]
    for name, pos, size, yaw, accent in stay_points:
        add_floor_route_segment(f"V24_{name}_visitor_pause_floor_rule", pos, size, mats, v24, yaw=yaw, accent=accent)


def get_named_collection(fragment):
    for collection in bpy.data.collections:
        if fragment in collection.name:
            return collection
    raise KeyError(f"Missing collection containing {fragment!r}")


def build_scene(render=False):
    print("V24 open source blend", flush=True)
    bpy.ops.wm.open_mainfile(filepath=str(SOURCE_BLEND_PATH))
    print("V24 rename source scene", flush=True)
    rename_scene_version()
    print("V24 collect materials", flush=True)
    mats = build_material_map()
    collections = {
        "Lights": get_named_collection("render-only lighting"),
    }
    print("V24 add spatial focus layer", flush=True)
    build_V24_spatial_focus_layer(mats, collections)
    print("V24 spatial focus layer done", flush=True)
    if render:
        print("V24 render requested shots", flush=True)
        render_shots()


def render_shots():
    SHOT_DIR.mkdir(parents=True, exist_ok=True)
    cameras = {
        "roofcut": base.add_render_camera("V24_camera_roofcut_overview", [0, 104, 0], [0, 0, 0], ortho=152),
        "entry": base.add_render_camera("V24_camera_entry_ritual_axis", [0, 1.72, 63.2], [0, 2.95, 23], lens=24),
        "forum": base.add_render_camera("V24_camera_forum_shadow_theatre", [7.6, 1.95, 17.0], [0, 2.65, -7.4], lens=26),
        "origin": base.add_render_camera("V24_camera_origin_sample_section", [-24, 1.85, 42], [-59, 2.5, 30], lens=22),
        "craft": base.add_render_camera("V24_camera_craft_process_section", [26, 1.9, 53], [58, 2.4, 43], lens=22),
        "regions": base.add_render_camera("V24_camera_regions_map_section", [42, 1.9, 4.5], [64, 2.65, -10], lens=25),
        "characters": base.add_render_camera("V24_camera_characters_vitrine_section", [-78, 1.9, -31], [-40, 2.4, -40], lens=22),
        "heritage": base.add_render_camera("V24_camera_heritage_archive_section", [31, 1.9, -35], [8, 2.55, -56], lens=24),
        "ai": base.add_render_camera("V24_camera_ai_lab_section", [80, 1.95, -30], [58, 2.45, -54], lens=25),
    }

    ceiling = get_named_collection("ceiling baffles")
    original_ceiling_render = {obj.name: obj.hide_render for obj in ceiling.objects}
    try:
        for obj in ceiling.objects:
            obj.hide_render = True
        bpy.context.scene.camera = cameras["roofcut"]
        bpy.context.scene.render.filepath = str(SHOT_DIR / "v24-full-gallery-roofcut.png")
        bpy.ops.render.render(write_still=True)
    finally:
        for obj in ceiling.objects:
            obj.hide_render = original_ceiling_render.get(obj.name, False)

    for key in ("entry", "forum", "origin", "craft", "regions", "characters", "heritage", "ai"):
        bpy.context.scene.camera = cameras[key]
        bpy.context.scene.render.filepath = str(SHOT_DIR / f"v24-full-gallery-{key}.png")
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
    print("V24 full gallery exported")
    print(f"BLEND: {BLEND_PATH}")
    print(f"GLB: {MODEL_PATH}")
    print(f"SHOTS: {SHOT_DIR / 'v24-full-gallery-roofcut.png'}")


if __name__ == "__main__":
    main()
