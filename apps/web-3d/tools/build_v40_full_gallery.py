import math
import sys
from pathlib import Path

import bpy

CURRENT_DIR = Path(__file__).resolve().parent
if str(CURRENT_DIR) not in sys.path:
    sys.path.insert(0, str(CURRENT_DIR))

import build_v22_full_gallery as base
import build_v28_full_gallery as v28
import build_v30_full_gallery as v30
import build_v34_full_gallery as v34
import build_v37_full_gallery as v37
import build_v38_full_gallery as v38


ROOT = Path(__file__).resolve().parents[1]
SOURCE_BLEND_PATH = ROOT / "public" / "assets" / "blender" / "cloud-shadow-v39-full-gallery.blend"
MODEL_PATH = ROOT / "public" / "assets" / "models" / "cloud-shadow-v40-full-gallery.glb"
BLEND_PATH = ROOT / "public" / "assets" / "blender" / "cloud-shadow-v40-full-gallery.blend"
SHOT_DIR = ROOT / "qa-screenshots"

PROTECTED_PREFIXES = ("ANCHOR_", "ZONE_", "COLLISION_", "SPAWN_", "NAV_")


def create_collection(name):
    collection = bpy.data.collections.new(name)
    bpy.context.scene.collection.children.link(collection)
    return collection


def mat_once(name, color, roughness=0.72, metallic=0.0, alpha=1.0, emission=None, emission_strength=0.0):
    return v38.mat_once(name, color, roughness, metallic, alpha, emission, emission_strength)


def material_by_tokens(*tokens, required=True):
    return v38.material_by_tokens(*tokens, required=required)


def add_box(name, pos, size, material, collection, bevel=0.0, yaw=0.0, shadow=True):
    return v38.add_box(name, pos, size, material, collection, bevel=bevel, yaw=yaw, shadow=shadow)


def add_cylinder(name, pos, radius, height, material, vertices=64, bevel=0.0, collection=None):
    return v38.add_cylinder(name, pos, radius, height, material, vertices=vertices, bevel=bevel, collection=collection)


def add_label(name, text, pos, size, material, yaw=0.0, collection=None, align="CENTER"):
    return v38.add_label(name, text, pos, size, material, yaw=yaw, collection=collection, align=align)


def add_area_light(name, pos, target, energy, size, collection):
    return v38.add_area_light(name, pos, target, energy, size, collection)


def safe_remove_object(obj, allow_protocol=False):
    if obj.name.startswith(PROTECTED_PREFIXES) and not allow_protocol:
        return False
    if allow_protocol:
        data = getattr(obj, "data", None)
        bpy.data.objects.remove(obj, do_unlink=True)
        if data and getattr(data, "users", 0) == 0:
            for bucket in (bpy.data.meshes, bpy.data.curves, bpy.data.lights):
                try:
                    if data.name in bucket:
                        bucket.remove(data)
                        break
                except TypeError:
                    pass
        return True
    return v37.safe_remove_object(obj)


def build_v40_mats():
    return {
        "stone": material_by_tokens("polyhaven", "grey_tiles", required=False) or material_by_tokens("warm grey stone floor"),
        "plaster": material_by_tokens("polyhaven", "plastered_wall_04", required=False) or material_by_tokens("warm ivory plaster wall"),
        "wood": material_by_tokens("polyhaven", "wood_floor", required=False) or material_by_tokens("smoked walnut dark wood"),
        "marble": material_by_tokens("polyhaven", "marble_01", required=False) or material_by_tokens("honed readable dark stone"),
        "black": material_by_tokens("satin readable black steel"),
        "shadow": material_by_tokens("black recessed architectural reveal"),
        "brass": material_by_tokens("brushed brass"),
        "glass": material_by_tokens("low iron case glass", required=False) or material_by_tokens("frosted museum glass"),
        "screen": material_by_tokens("translucent shadow screen"),
        "vellum": material_by_tokens("warm vellum curatorial panel", required=False) or material_by_tokens("translucent shadow screen"),
        "paper": material_by_tokens("archive warm paper", required=False) or material_by_tokens("archive warm paper and linen"),
        "warm_light": material_by_tokens("warm integrated light strip"),
        "cyan": material_by_tokens("low cyan media glow"),
        "label": material_by_tokens("warm etched label", required=False)
        or mat_once("V40 warm etched label strip material", (0.78, 0.68, 0.50, 1), roughness=0.72),
        "ink": material_by_tokens("softened ink", required=False)
        or mat_once("V40 softened ink generated puppet silhouette", (0.030, 0.026, 0.022, 1), roughness=0.84),
        "graphite": mat_once("V40 graphite digital restoration acoustic ceiling", (0.030, 0.032, 0.030, 1), roughness=0.82),
        "desk_lacquer": mat_once("V40 satin black conservation lab lacquer", (0.045, 0.052, 0.050, 1), roughness=0.54, metallic=0.12),
        "linen": mat_once("V40 pale restoration linen work pad", (0.74, 0.69, 0.58, 1), roughness=0.88),
        "scan_green": mat_once("V40 muted mineral scan sample insert", (0.31, 0.43, 0.38, 1), roughness=0.76),
        "cyan_veil": mat_once(
            "V40 restrained cyan restoration data veil",
            (0.15, 0.70, 0.78, 0.44),
            roughness=0.32,
            alpha=0.44,
            emission=(0.10, 0.62, 0.72, 1),
            emission_strength=1.30,
        ),
        "amber_glow": mat_once(
            "V40 warm amber inspection glass edge glow",
            (1.0, 0.77, 0.38, 0.60),
            roughness=0.34,
            alpha=0.60,
            emission=(1.0, 0.62, 0.26, 1),
            emission_strength=2.0,
        ),
        "bright_wash": material_by_tokens("warm high-CRI museum wash", required=False)
        or mat_once(
            "V40 warm high-CRI museum wash diffuser",
            (1.0, 0.87, 0.60, 0.84),
            roughness=0.30,
            alpha=0.84,
            emission=(1.0, 0.78, 0.44, 1),
            emission_strength=4.7,
        ),
        "soft_wash": material_by_tokens("soft ivory wall-wash glow", required=False)
        or mat_once(
            "V40 soft ivory wall-wash glow veil",
            (1.0, 0.92, 0.74, 0.48),
            roughness=0.40,
            alpha=0.48,
            emission=(1.0, 0.80, 0.50, 1),
            emission_strength=1.75,
        ),
        "proxy": material_by_tokens("transparent runtime proxy", required=False)
        or mat_once("V40 transparent runtime proxy material", (0.0, 0.0, 0.0, 0.0), roughness=1.0, alpha=0.0),
    }


def set_protocol_transform(name, pos, yaw=None, pitch=None, size=None):
    obj = bpy.data.objects.get(name)
    if not obj:
        raise KeyError(f"Missing protocol object {name}")
    obj.location = base.three_loc(pos)
    if yaw is not None:
        obj.rotation_euler = (0, 0, yaw)
        obj["yaw"] = yaw
    if pitch is not None:
        obj["pitch"] = pitch
    if size is not None:
        obj.dimensions = base.three_dims(size)
    return obj


def remove_legacy_ai_geometry():
    removed = []
    for obj in list(bpy.data.objects):
        name = obj.name
        lower = name.lower()
        if name.startswith(PROTECTED_PREFIXES):
            if name == "COLLISION_V6_obstacle_ai_core":
                removed.append(name)
                safe_remove_object(obj, allow_protocol=True)
            continue

        is_ai_visual = (
            lower.startswith("v40_ai_")
            or lower.startswith("v40_carrier_ai")
            or lower.startswith("v40_zone_ai_public_sign")
        )
        is_ai_light = obj.type == "LIGHT" and lower.startswith("v40_render_") and "ai" in lower
        if is_ai_visual or is_ai_light:
            removed.append(name)
            safe_remove_object(obj)

    print(f"V40 removed legacy AI visible geometry/lights/proxy: {len(removed)}", flush=True)


def add_collision_proxy(name, center, size, material, collection):
    existing = bpy.data.objects.get(name)
    if existing:
        safe_remove_object(existing, allow_protocol=True)
    obj = add_box(name, center, size, material, collection, bevel=0.0, shadow=False)
    obj["collisionType"] = "box"
    obj["V40Role"] = "runtimeCollisionProxyHiddenByFrontend"
    return obj


def reframe_ai_protocol(mats):
    set_protocol_transform("ZONE_ai_lab", [62.0, 2.8, -43.6], size=[51.0, 5.6, 42.5])

    station_specs = [
        ("ANCHOR_ai_station_001", [41.55, 2.42, -34.4], math.pi / 2),
        ("ANCHOR_ai_station_002", [41.55, 2.42, -42.0], math.pi / 2),
        ("ANCHOR_ai_station_003", [41.55, 2.42, -49.6], math.pi / 2),
        ("ANCHOR_ai_station_004", [82.45, 2.42, -34.4], -math.pi / 2),
        ("ANCHOR_ai_station_005", [82.45, 2.42, -42.0], -math.pi / 2),
        ("ANCHOR_ai_station_006", [82.45, 2.42, -49.6], -math.pi / 2),
        ("ANCHOR_ai_station_007", [54.0, 2.72, -61.84], 0),
        ("ANCHOR_ai_station_008", [62.0, 2.72, -61.84], 0),
        ("ANCHOR_ai_station_009", [70.0, 2.72, -61.84], 0),
    ]
    for index, (name, pos, yaw) in enumerate(station_specs, start=1):
        anchor = set_protocol_transform(name, pos, yaw=yaw)
        anchor["zoneId"] = "ai-lab"
        anchor["slotType"] = "ai-station"
        anchor["slotIndex"] = index
        anchor["V40Role"] = "backendDynamicContentRestorationLabAnchor"

    set_protocol_transform("NAV_ai_entry", [33.6, 1.62, -28.8], yaw=1.36, pitch=-0.035)
    set_protocol_transform("NAV_ai_return", [45.6, 1.62, -30.5], yaw=-1.42, pitch=-0.04)

    protocol = next((collection for collection in bpy.data.collections if "protocol" in collection.name.lower()), None)
    if not protocol:
        raise KeyError("Missing protocol collection")

    for name, center, size in [
        ("COLLISION_V40_ai_front_ethics_wall", [62.0, 1.72, -28.40], [43.0, 3.44, 1.20]),
        ("COLLISION_V40_ai_west_restoration_wallpods", [41.05, 1.66, -42.0], [1.42, 3.32, 22.8]),
        ("COLLISION_V40_ai_east_restoration_wallpods", [82.95, 1.66, -42.0], [1.42, 3.32, 22.8]),
        ("COLLISION_V40_ai_central_restoration_island", [62.0, 0.72, -44.0], [20.4, 1.44, 7.4]),
        ("COLLISION_V40_ai_rear_generation_shadow_screen", [62.0, 1.86, -62.30], [32.4, 3.72, 1.10]),
    ]:
        add_collision_proxy(name, center, size, mats["proxy"], protocol)


def add_floor_and_entry(mats, collection):
    add_box("V40_ai_floor_warm_grey_stone_field", [62.0, 0.035, -43.6], [52.4, 0.064, 42.2], mats["stone"], collection, bevel=0.012)
    add_box("V40_ai_entry_pale_threshold_stone", [38.0, 0.105, -30.0], [11.4, 0.026, 9.6], mats["marble"], collection, bevel=0.004)
    add_box("V40_ai_center_restoration_path_field", [62.0, 0.115, -44.0], [30.0, 0.022, 15.6], mats["marble"], collection, bevel=0.004)
    add_box("V40_ai_floor_brass_restoration_axis", [62.0, 0.146, -45.0], [0.052, 0.020, 34.8], mats["brass"], collection, bevel=0.001, shadow=False)

    for i, z in enumerate([-32.2, -38.2, -44.2, -50.2, -56.2, -60.8], start=1):
        add_box(f"V40_ai_floor_black_data_cross_joint_{i:02d}", [62.0, 0.132, z], [38.0, 0.018, 0.035], mats["shadow"], collection, bevel=0.001, shadow=False)
    for i, (x, z) in enumerate([(46.2, -34.2), (55.0, -36.8), (69.0, -36.8), (78.0, -34.2), (52.4, -53.0), (71.6, -53.0), (62.0, -59.2)], start=1):
        add_cylinder(f"V40_ai_brass_visitor_stop_disc_{i:02d}", [x, 0.170, z], 0.38, 0.024, mats["brass"], vertices=48, bevel=0.002, collection=collection)

    add_box("V40_ai_entry_restoration_gate_black_steel_header", [34.5, 4.92, -30.0], [0.52, 0.32, 13.8], mats["black"], collection, bevel=0.012)
    add_box("V40_ai_entry_restoration_gate_walnut_north_jamb", [34.5, 2.56, -36.9], [0.36, 4.72, 0.48], mats["wood"], collection, bevel=0.012)
    add_box("V40_ai_entry_restoration_gate_walnut_south_jamb", [34.5, 2.56, -23.1], [0.36, 4.72, 0.48], mats["wood"], collection, bevel=0.012)
    add_box("V40_ai_entry_restoration_gate_frosted_title_panel", [34.25, 3.02, -30.0], [0.055, 1.52, 5.8], mats["screen"], collection, bevel=0.006, shadow=False)
    add_box("V40_ai_entry_restoration_gate_warm_low_reveal", [34.18, 0.86, -30.0], [0.060, 0.060, 10.2], mats["bright_wash"], collection, bevel=0.001, shadow=False)
    add_label("V40_ai_entry_zone_number_06", "06", [34.12, 3.72, -34.0], 0.54, mats["brass"], yaw=math.pi / 2, collection=collection)
    add_label("V40_ai_entry_zone_title_restoration_lab", "RESTORATION LAB", [34.12, 2.62, -30.0], 0.21, mats["brass"], yaw=math.pi / 2, collection=collection)


def add_front_ethics_wall(mats, collection):
    add_box("V40_ai_front_ethics_wall_ivory_plaster_body", [62.0, 2.66, -28.62], [43.8, 5.32, 0.74], mats["plaster"], collection, bevel=0.018)
    add_box("V40_ai_front_ethics_wall_black_shadow_plinth", [62.0, 0.32, -28.18], [42.8, 0.26, 0.12], mats["shadow"], collection, bevel=0.004)
    add_box("V40_ai_front_ethics_wall_low_warm_graze_lens", [62.0, 0.91, -28.10], [41.4, 0.052, 0.040], mats["bright_wash"], collection, bevel=0.001, shadow=False)

    add_box("V40_ai_front_ethics_main_walnut_explain_frame", [62.0, 2.72, -27.94], [25.8, 3.22, 0.36], mats["wood"], collection, bevel=0.018)
    add_box("V40_ai_front_ethics_frosted_dynamic_guidance_plane", [62.0, 2.72, -27.72], [24.2, 2.54, 0.052], mats["vellum"], collection, bevel=0.006, shadow=False)
    add_box("V40_ai_front_ethics_low_iron_glass_face", [62.0, 2.72, -27.62], [24.6, 2.72, 0.035], mats["glass"], collection, bevel=0.004, shadow=False)
    add_box("V40_ai_front_ethics_warm_caption_tray", [62.0, 1.02, -27.50], [20.0, 0.090, 0.13], mats["paper"], collection, bevel=0.004)
    add_label("V40_ai_front_ethics_small_title", "HUMAN REVIEW", [50.8, 4.18, -27.48], 0.18, mats["label"], yaw=math.pi, collection=collection)

    for i, x in enumerate([47.2, 53.2, 59.2, 65.2, 71.2, 77.2], start=1):
        add_box(f"V40_ai_front_ethics_brass_registration_tick_{i:02d}", [x, 4.46, -27.42], [0.08, 0.18, 0.030], mats["brass"], collection, bevel=0.001)
        add_box(f"V40_ai_front_ethics_black_review_pin_{i:02d}", [x, 2.76, -27.36], [0.08, 0.72, 0.035], mats["ink"], collection, bevel=0.002)
    for i, (x, y, w) in enumerate([(52.5, 2.02, 4.4), (62.0, 2.34, 5.6), (71.4, 2.06, 4.2)], start=1):
        add_box(f"V40_ai_front_ethics_subtle_cyan_audit_line_{i:02d}", [x, y, -27.32], [w, 0.036, 0.030], mats["cyan_veil"], collection, bevel=0.001, shadow=False)


def add_side_restoration_pods(mats, collection):
    for side, x, yaw, face_sign in (("west", 40.78, math.pi / 2, 1), ("east", 83.22, -math.pi / 2, -1)):
        add_box(f"V40_ai_{side}_restoration_plaster_wall_body", [x, 2.58, -42.0], [0.68, 5.16, 25.8], mats["plaster"], collection, bevel=0.018)
        add_box(f"V40_ai_{side}_restoration_wall_black_shadow_plinth", [x + face_sign * 0.40, 0.32, -42.0], [0.12, 0.26, 24.2], mats["shadow"], collection, bevel=0.004)
        add_box(f"V40_ai_{side}_restoration_wall_low_warm_wash", [x + face_sign * 0.44, 0.92, -42.0], [0.035, 0.052, 23.8], mats["bright_wash"], collection, bevel=0.001, shadow=False)

        for local_index, z in enumerate([-34.4, -42.0, -49.6], start=1):
            number = local_index if side == "west" else local_index + 3
            face_x = x + face_sign * 0.54
            add_box(f"V40_ai_restoration_wallpod_{number:02d}_deep_walnut_outer_frame", [face_x, 2.42, z], [0.44, 3.42, 5.88], mats["wood"], collection, bevel=0.018)
            add_box(f"V40_ai_restoration_wallpod_{number:02d}_black_inner_shadow_frame", [face_x + face_sign * 0.16, 2.42, z], [0.18, 3.04, 5.34], mats["black"], collection, bevel=0.010)
            add_box(f"V40_ai_restoration_wallpod_{number:02d}_frosted_backend_station_plane", [face_x + face_sign * 0.27, 2.42, z], [0.050, 2.52, 4.78], mats["screen"], collection, bevel=0.006, shadow=False)
            add_box(f"V40_ai_restoration_wallpod_{number:02d}_low_iron_glass_face", [face_x + face_sign * 0.36, 2.42, z], [0.034, 2.68, 4.96], mats["glass"], collection, bevel=0.004, shadow=False)
            add_box(f"V40_ai_restoration_wallpod_{number:02d}_cyan_status_trace", [face_x + face_sign * 0.42, 3.62, z], [0.030, 0.038, 3.40], mats["cyan_veil"], collection, bevel=0.001, shadow=False)
            add_box(f"V40_ai_restoration_wallpod_{number:02d}_warm_caption_tray", [face_x + face_sign * 0.40, 1.02, z + 1.76], [0.040, 0.09, 1.82], mats["paper"], collection, bevel=0.004)
            add_label(f"V40_ai_restoration_wallpod_{number:02d}_small_index_label", f"R{number:02d}", [face_x + face_sign * 0.43, 4.06, z - 2.06], 0.15, mats["label"], yaw=yaw, collection=collection)


def add_central_restoration_island(mats, collection):
    add_box("V40_ai_restoration_island_black_recessed_toe", [62.0, 0.20, -44.0], [20.2, 0.26, 7.0], mats["shadow"], collection, bevel=0.012)
    add_box("V40_ai_restoration_island_satin_black_lacquer_body", [62.0, 0.72, -44.0], [20.8, 0.96, 7.4], mats["desk_lacquer"], collection, bevel=0.036)
    add_box("V40_ai_restoration_island_walnut_warm_edge_band", [62.0, 1.18, -44.0], [20.4, 0.16, 7.0], mats["wood"], collection, bevel=0.018)
    add_box("V40_ai_restoration_island_frosted_scan_glass_lid", [62.0, 1.76, -44.0], [19.5, 0.060, 6.36], mats["glass"], collection, bevel=0.012, shadow=False)
    add_box("V40_ai_restoration_island_subtle_cyan_projection_plane", [62.0, 1.83, -44.0], [18.0, 0.026, 5.64], mats["cyan_veil"], collection, bevel=0.004, shadow=False)

    for i, (x, z, yaw) in enumerate([(55.2, -42.3, -0.10), (60.2, -45.6, 0.08), (65.4, -42.4, 0.14), (70.0, -45.6, -0.06)], start=1):
        add_box(f"V40_ai_restoration_island_linen_source_frame_{i:02d}", [x, 1.48, z], [2.35, 0.040, 1.02], mats["paper"], collection, bevel=0.006, yaw=yaw)
        add_box(f"V40_ai_restoration_island_ink_shadow_cut_{i:02d}", [x, 1.56, z + 0.05], [0.48, 0.78, 0.030], mats["ink"], collection, bevel=0.004, yaw=yaw)
    for i, (x, z, sx, sz) in enumerate([(53.8, -46.2, 1.4, 0.7), (62.0, -41.0, 1.8, 0.8), (70.2, -46.0, 1.5, 0.7)], start=1):
        add_box(f"V40_ai_restoration_island_mineral_scan_tray_{i:02d}", [x, 1.52, z], [sx, 0.075, sz], mats["scan_green"], collection, bevel=0.010)
        add_box(f"V40_ai_restoration_island_tray_warm_micro_label_{i:02d}", [x, 1.60, z + sz * 0.32], [sx * 0.76, 0.026, 0.026], mats["bright_wash"], collection, bevel=0.001, shadow=False)
    for i, (x, z) in enumerate([(55.6, -40.8), (58.8, -47.0), (64.8, -40.8), (68.6, -47.0)], start=1):
        add_cylinder(f"V40_ai_restoration_island_brass_review_pin_{i:02d}", [x, 1.84, z], 0.055, 0.36, mats["brass"], vertices=24, bevel=0.002, collection=collection)


def add_rear_generation_wall(mats, collection):
    add_box("V40_ai_rear_generation_wall_ivory_plaster_body", [62.0, 2.70, -62.84], [35.6, 5.40, 0.72], mats["plaster"], collection, bevel=0.018)
    add_box("V40_ai_rear_generation_black_recessed_proscenium", [62.0, 2.98, -62.38], [29.2, 4.72, 0.36], mats["black"], collection, bevel=0.020)
    add_box("V40_ai_rear_generation_translucent_backend_screen", [62.0, 2.98, -62.10], [27.0, 4.02, 0.080], mats["screen"], collection, bevel=0.015, shadow=False)
    add_box("V40_ai_rear_generation_warm_vellum_underlay", [62.0, 2.98, -61.98], [24.6, 3.00, 0.052], mats["amber_glow"], collection, bevel=0.010, shadow=False)
    add_box("V40_ai_rear_generation_low_warm_footlight", [62.0, 0.92, -61.84], [25.0, 0.070, 0.070], mats["bright_wash"], collection, bevel=0.001, shadow=False)

    for i, x in enumerate([52.4, 57.2, 62.0, 66.8, 71.6], start=1):
        add_box(f"V40_ai_rear_generation_shadow_variant_{i:02d}", [x, 2.74 + (i % 2) * 0.22, -61.74], [0.50, 1.50, 0.045], mats["ink"], collection, bevel=0.006, yaw=0.10 * (i - 3))
        add_box(f"V40_ai_rear_generation_brass_hanger_wire_{i:02d}", [x, 4.14, -61.72], [0.035, 0.72, 0.035], mats["brass"], collection, bevel=0.001)
    for i, (x, y, w) in enumerate([(55.6, 3.52, 5.4), (62.2, 3.82, 6.6), (68.2, 3.26, 4.8)], start=1):
        add_box(f"V40_ai_rear_generation_restrained_cyan_inference_trace_{i:02d}", [x, y, -61.66], [w, 0.036, 0.030], mats["cyan_veil"], collection, bevel=0.001, shadow=False)
    for i, x in enumerate([54.0, 62.0, 70.0], start=7):
        add_box(f"V40_ai_rear_generation_station_{i:02d}_walnut_caption_frame", [x, 1.30, -61.58], [5.2, 0.58, 0.28], mats["wood"], collection, bevel=0.012)
        add_box(f"V40_ai_rear_generation_station_{i:02d}_frosted_backend_card", [x, 1.42, -61.40], [4.5, 0.42, 0.052], mats["vellum"], collection, bevel=0.004, shadow=False)


def add_ceiling_and_lighting(mats, collection):
    add_box("V40_ai_ceiling_sealed_graphite_restoration_coffer", [62.0, 5.50, -43.6], [50.2, 0.18, 40.2], mats["graphite"], collection, bevel=0.012)
    add_box("V40_ai_ceiling_recessed_warm_service_field", [62.0, 5.38, -43.6], [42.0, 0.052, 33.4], mats["shadow"], collection, bevel=0.006)
    for i, x in enumerate([44.0, 50.0, 56.0, 62.0, 68.0, 74.0, 80.0], start=1):
        add_box(f"V40_ai_ceiling_walnut_restoration_baffle_{i:02d}", [x, 5.18, -43.6], [0.18, 0.16, 34.4], mats["wood"], collection, bevel=0.006)
    for i, z in enumerate([-31.0, -37.0, -43.0, -49.0, -55.0, -60.8], start=1):
        add_box(f"V40_ai_ceiling_warm_linear_lab_slot_{i:02d}", [62.0, 5.04, z], [37.0, 0.040, 0.040], mats["bright_wash"], collection, bevel=0.001, shadow=False)
    for i, (x, z) in enumerate([(48.5, -35.4), (62.0, -35.8), (75.5, -35.4), (54.0, -52.6), (70.0, -52.6), (62.0, -59.6)], start=1):
        add_box(f"V40_ai_square_lantern_diffuser_{i:02d}", [x, 4.62, z], [0.70, 0.50, 0.70], mats["bright_wash"], collection, bevel=0.026, shadow=False)
        add_box(f"V40_ai_square_lantern_black_cap_{i:02d}", [x, 4.94, z], [0.80, 0.12, 0.80], mats["black"], collection, bevel=0.006)
    for i, x in enumerate([48.0, 57.5, 67.0, 76.5], start=1):
        add_box(f"V40_ai_track_black_rail_{i:02d}", [x, 4.98, -31.4], [5.6, 0.070, 0.110], mats["black"], collection, bevel=0.002)
        add_cylinder(f"V40_ai_track_spot_warm_lens_{i:02d}", [x - 1.2, 4.76, -31.4], 0.126, 0.038, mats["bright_wash"], vertices=28, bevel=0.002, collection=collection)
    for i, z in enumerate([-36.0, -45.0, -54.0], start=1):
        add_box(f"V40_ai_ceiling_restrained_cyan_service_trace_{i:02d}", [62.0, 5.00, z], [24.0, 0.030, 0.030], mats["cyan_veil"], collection, bevel=0.001, shadow=False)

    lights = v34.get_named_collection("render-only lighting")
    add_area_light("V40_render_ai_front_ethics_wall_even_wash", [62.0, 5.0, -34.0], [62.0, 2.2, -28.0], 680, 18.0, lights)
    add_area_light("V40_render_ai_restoration_island_fill", [62.0, 4.8, -44.0], [62.0, 1.2, -44.0], 680, 14.0, lights)
    add_area_light("V40_render_ai_side_wallpod_balance", [62.0, 5.0, -42.0], [42.0, 2.2, -42.0], 430, 16.0, lights)
    add_area_light("V40_render_ai_rear_generation_screen_lift", [62.0, 4.8, -57.0], [62.0, 2.3, -62.0], 560, 12.0, lights)


def add_open_hours_detail(mats, collection):
    for side, x in (("west", 41.25), ("east", 82.75)):
        add_box(f"V40_ai_{side}_upper_soft_wallwash_veil", [x, 3.78, -42.0], [0.034, 0.050, 22.2], mats["soft_wash"], collection, bevel=0.001, shadow=False)
        add_box(f"V40_ai_{side}_lower_continuous_reading_lens", [x, 1.04, -42.0], [0.034, 0.044, 22.8], mats["bright_wash"], collection, bevel=0.001, shadow=False)
    add_box("V40_ai_threshold_warm_floor_pause_rule", [37.2, 0.188, -30.0], [9.6, 0.018, 0.045], mats["bright_wash"], collection, bevel=0.001, shadow=False)


def add_v40_ai_layer():
    mats = build_v40_mats()
    collection = create_collection("V40 AI digital restoration lab high-fidelity exhibition system")
    reframe_ai_protocol(mats)
    add_floor_and_entry(mats, collection)
    add_front_ethics_wall(mats, collection)
    add_side_restoration_pods(mats, collection)
    add_central_restoration_island(mats, collection)
    add_rear_generation_wall(mats, collection)
    add_ceiling_and_lighting(mats, collection)
    add_open_hours_detail(mats, collection)


def hide_for_roofcut(collection_fragments):
    return v38.hide_for_roofcut(collection_fragments)


def hide_objects_for_roofcut(name_fragments):
    return v38.hide_objects_for_roofcut(name_fragments)


def restore_hide_render(original):
    v38.restore_hide_render(original)


def render_shots():
    SHOT_DIR.mkdir(parents=True, exist_ok=True)
    cameras = {
        "roofcut": v37.add_render_camera("V40_camera_roofcut_ai_restoration_lab_overview", [0, 104, 0], [0, 0, 0], ortho=152),
        "entry": v37.add_render_camera("V40_camera_entry_clear_spine_kept", [0, 1.72, 63.2], [0, 2.52, 22.5], lens=24),
        "forum": v37.add_render_camera("V40_camera_forum_clear_center_aisle_kept", [7.6, 1.95, 17.0], [0, 2.52, -7.4], lens=26),
        "ai": v37.add_render_camera("V40_camera_ai_digital_restoration_lab", [80.0, 1.92, -32.6], [59.0, 2.46, -57.6], lens=22),
    }

    original = hide_for_roofcut(["ceiling baffles", "sealed museum roof", "ceiling system"])
    original.update(
        hide_objects_for_roofcut(
            [
                "v40_entry_spine_sealed",
                "v40_entry_spine_recessed",
                "v40_entry_spine_narrow_black_center",
                "v40_entry_spine_walnut_ceiling",
                "v40_entry_spine_warm_linear",
                "v40_entry_spine_black_micro",
                "v40_entry_spine_warm_micro",
                "v40_entry_spine_continuous_black_ceiling",
                "v40_entry_spine_continuous_warm_ceiling",
                "v40_regions_ceiling",
                "v40_regions_track",
                "v40_regions_square_lantern",
                "v40_origin_ceiling",
                "v40_origin_track",
                "v40_origin_square_lantern",
                "v40_craft_ceiling",
                "v40_craft_track",
                "v40_craft_square_lantern",
                "v40_heritage_ceiling",
                "v40_heritage_track",
                "v40_heritage_square_lantern",
                "v40_ai_ceiling",
                "v40_ai_track",
                "v40_ai_square_lantern",
            ]
        )
    )
    try:
        bpy.context.scene.camera = cameras["roofcut"]
        bpy.context.scene.render.filepath = str(SHOT_DIR / "v40-full-gallery-roofcut.png")
        bpy.ops.render.render(write_still=True)
    finally:
        restore_hide_render(original)

    for key in ("entry", "forum", "ai"):
        bpy.context.scene.camera = cameras[key]
        bpy.context.scene.render.filepath = str(SHOT_DIR / f"v40-full-gallery-{key}.png")
        bpy.ops.render.render(write_still=True)


def build_scene(render=False):
    print("V40 open V39 source blend", flush=True)
    bpy.ops.wm.open_mainfile(filepath=str(SOURCE_BLEND_PATH))
    print("V40 rename scene", flush=True)
    v28.rename_scene_version(previous="V39", current="V40")
    print("V40 keep open-hours render/readability baseline", flush=True)
    v30.set_open_hours_render_settings()
    print("V40 remove old AI gallery", flush=True)
    remove_legacy_ai_geometry()
    print("V40 build AI digital restoration lab", flush=True)
    add_v40_ai_layer()
    if render:
        render_shots()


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
    print("V40 full gallery exported")
    print(f"BLEND: {BLEND_PATH}")
    print(f"GLB: {MODEL_PATH}")
    print(f"SHOTS: {SHOT_DIR / 'v40-full-gallery-ai.png'}")


if __name__ == "__main__":
    main()
