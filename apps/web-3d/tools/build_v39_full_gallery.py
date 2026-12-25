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
SOURCE_BLEND_PATH = ROOT / "public" / "assets" / "blender" / "cloud-shadow-v38-full-gallery.blend"
MODEL_PATH = ROOT / "public" / "assets" / "models" / "cloud-shadow-v39-full-gallery.glb"
BLEND_PATH = ROOT / "public" / "assets" / "blender" / "cloud-shadow-v39-full-gallery.blend"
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


def build_v39_mats():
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
        or mat_once("V39 warm etched label strip material", (0.78, 0.68, 0.50, 1), roughness=0.72),
        "ink": material_by_tokens("softened ink", required=False)
        or mat_once("V39 softened ink shadow puppet silhouette material", (0.030, 0.026, 0.022, 1), roughness=0.84),
        "linen": mat_once("V39 pale conservation linen work surface", (0.74, 0.68, 0.57, 1), roughness=0.88),
        "graphite": mat_once("V39 graphite conservation ceiling acoustic felt", (0.028, 0.028, 0.026, 1), roughness=0.82),
        "archive_green": mat_once("V39 muted archival green drawer interior", (0.30, 0.39, 0.34, 1), roughness=0.76),
        "amber_glow": mat_once(
            "V39 warm archive amber glass edge glow",
            (1.0, 0.78, 0.38, 0.62),
            roughness=0.34,
            alpha=0.62,
            emission=(1.0, 0.64, 0.28, 1),
            emission_strength=2.15,
        ),
        "cyan_veil": mat_once(
            "V39 restrained cyan oral history signal veil",
            (0.18, 0.72, 0.82, 0.42),
            roughness=0.32,
            alpha=0.42,
            emission=(0.12, 0.64, 0.74, 1),
            emission_strength=1.25,
        ),
        "bright_wash": material_by_tokens("warm high-CRI museum wash", required=False)
        or mat_once(
            "V39 warm high-CRI museum wash diffuser",
            (1.0, 0.87, 0.60, 0.84),
            roughness=0.30,
            alpha=0.84,
            emission=(1.0, 0.78, 0.44, 1),
            emission_strength=4.7,
        ),
        "soft_wash": material_by_tokens("soft ivory wall-wash glow", required=False)
        or mat_once(
            "V39 soft ivory wall-wash glow veil",
            (1.0, 0.92, 0.74, 0.48),
            roughness=0.40,
            alpha=0.48,
            emission=(1.0, 0.80, 0.50, 1),
            emission_strength=1.75,
        ),
        "proxy": material_by_tokens("transparent runtime proxy", required=False)
        or mat_once("V39 transparent runtime proxy material", (0.0, 0.0, 0.0, 0.0), roughness=1.0, alpha=0.0),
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


def remove_legacy_heritage_geometry():
    removed = []
    for obj in list(bpy.data.objects):
        name = obj.name
        lower = name.lower()
        if name.startswith(PROTECTED_PREFIXES):
            if name == "COLLISION_V6_obstacle_heritage_courtyard":
                removed.append(name)
                safe_remove_object(obj, allow_protocol=True)
            continue

        is_heritage_visual = (
            lower.startswith("v39_heritage_")
            or lower.startswith("v39_carrier_heritage")
            or lower.startswith("v39_zone_heritage_public_sign")
        )
        is_heritage_light = obj.type == "LIGHT" and lower.startswith("v39_render_") and "heritage" in lower
        if is_heritage_visual or is_heritage_light:
            removed.append(name)
            safe_remove_object(obj)

    print(f"V39 removed legacy heritage visible geometry/lights/proxy: {len(removed)}", flush=True)


def add_collision_proxy(name, center, size, material, collection):
    existing = bpy.data.objects.get(name)
    if existing:
        safe_remove_object(existing, allow_protocol=True)
    obj = add_box(name, center, size, material, collection, bevel=0.0, shadow=False)
    obj["collisionType"] = "box"
    obj["V39Role"] = "runtimeCollisionProxyHiddenByFrontend"
    return obj


def reframe_heritage_protocol(mats):
    set_protocol_transform("ZONE_heritage", [12.0, 2.8, -45.5], size=[51.0, 5.6, 42.5])

    archive_specs = [
        ("ANCHOR_heritage_archive_001", [-3.6, 2.52, -28.16]),
        ("ANCHOR_heritage_archive_002", [2.8, 2.52, -28.16]),
        ("ANCHOR_heritage_archive_003", [9.2, 2.52, -28.16]),
        ("ANCHOR_heritage_archive_004", [15.6, 2.52, -28.16]),
        ("ANCHOR_heritage_archive_005", [22.0, 2.52, -28.16]),
        ("ANCHOR_heritage_archive_006", [28.4, 2.52, -28.16]),
    ]
    for index, (name, pos) in enumerate(archive_specs, start=1):
        anchor = set_protocol_transform(name, pos, yaw=math.pi)
        anchor["zoneId"] = "heritage"
        anchor["slotType"] = "text-plaque"
        anchor["slotIndex"] = index
        anchor["V39Role"] = "backendDynamicContentArchiveAnchor"

    person_specs = []
    for i, z in enumerate([-36.2, -42.2, -48.2, -54.2, -60.2], start=1):
        person_specs.append((f"ANCHOR_heritage_person_{i:03d}", [-8.65, 2.42, z], math.pi / 2))
        person_specs.append((f"ANCHOR_heritage_person_{i + 5:03d}", [32.65, 2.42, z], -math.pi / 2))

    for index, (name, pos, yaw) in enumerate(person_specs, start=1):
        anchor = set_protocol_transform(name, pos, yaw=yaw)
        anchor["zoneId"] = "heritage"
        anchor["slotType"] = "image-panel"
        anchor["slotIndex"] = index
        anchor["V39Role"] = "backendDynamicContentOralHistoryAnchor"

    performance = set_protocol_transform("ANCHOR_heritage_performance_001", [12.0, 2.96, -63.55], yaw=0)
    performance["zoneId"] = "heritage"
    performance["slotType"] = "video-screen"
    performance["slotIndex"] = 1
    performance["V39Role"] = "backendDynamicContentShadowTheaterAnchor"

    set_protocol_transform("NAV_heritage_entry", [0.4, 1.62, -28.4], yaw=0.08, pitch=-0.035)
    set_protocol_transform("NAV_heritage_return", [10.8, 1.62, -30.2], yaw=math.pi, pitch=-0.04)

    protocol = next((collection for collection in bpy.data.collections if "protocol" in collection.name.lower()), None)
    if not protocol:
        raise KeyError("Missing protocol collection")

    for name, center, size in [
        ("COLLISION_V39_heritage_archive_wall", [12.4, 1.78, -28.36], [43.8, 3.56, 1.20]),
        ("COLLISION_V39_heritage_west_oral_wallcases", [-9.10, 1.68, -48.2], [1.36, 3.36, 28.6]),
        ("COLLISION_V39_heritage_east_oral_wallcases", [33.10, 1.68, -48.2], [1.36, 3.36, 28.6]),
        ("COLLISION_V39_heritage_conservation_table", [12.0, 0.72, -43.4], [18.4, 1.44, 5.6]),
        ("COLLISION_V39_heritage_shadow_theater_wall", [12.0, 1.86, -64.10], [31.2, 3.72, 1.10]),
    ]:
        add_collision_proxy(name, center, size, mats["proxy"], protocol)


def add_floor_and_entry(mats, collection):
    add_box("V39_heritage_floor_warm_archive_stone_field", [12.0, 0.035, -45.5], [51.8, 0.064, 42.8], mats["stone"], collection, bevel=0.012)
    add_box("V39_heritage_entry_pale_threshold_carpet_stone", [4.2, 0.105, -30.5], [18.6, 0.026, 7.8], mats["marble"], collection, bevel=0.004)
    add_box("V39_heritage_center_conservation_path_field", [12.0, 0.115, -43.4], [28.0, 0.022, 14.4], mats["marble"], collection, bevel=0.004)
    add_box("V39_heritage_floor_brass_memory_axis", [12.0, 0.146, -45.4], [0.052, 0.020, 34.8], mats["brass"], collection, bevel=0.001, shadow=False)

    for i, z in enumerate([-33.8, -39.0, -44.2, -49.4, -54.6, -59.8], start=1):
        add_box(f"V39_heritage_floor_black_archive_cross_joint_{i:02d}", [12.0, 0.132, z], [35.0, 0.018, 0.035], mats["shadow"], collection, bevel=0.001, shadow=False)

    for i, (x, z) in enumerate([(-1.6, -33.8), (7.2, -37.2), (20.6, -37.2), (2.2, -52.8), (21.8, -53.0), (12.0, -60.2)], start=1):
        add_cylinder(f"V39_heritage_brass_visitor_stop_disc_{i:02d}", [x, 0.170, z], 0.38, 0.024, mats["brass"], vertices=48, bevel=0.002, collection=collection)

    add_box("V39_heritage_entry_archive_gate_black_steel_header", [0.0, 4.92, -28.7], [13.6, 0.32, 0.52], mats["black"], collection, bevel=0.012)
    add_box("V39_heritage_entry_archive_gate_walnut_west_jamb", [-6.8, 2.56, -28.7], [0.48, 4.72, 0.36], mats["wood"], collection, bevel=0.012)
    add_box("V39_heritage_entry_archive_gate_walnut_east_jamb", [6.8, 2.56, -28.7], [0.48, 4.72, 0.36], mats["wood"], collection, bevel=0.012)
    add_box("V39_heritage_entry_archive_gate_frosted_title_panel", [0.0, 3.02, -28.92], [5.8, 1.52, 0.055], mats["screen"], collection, bevel=0.006, shadow=False)
    add_box("V39_heritage_entry_archive_gate_low_warm_reveal", [0.0, 0.86, -28.96], [10.2, 0.060, 0.060], mats["bright_wash"], collection, bevel=0.001, shadow=False)
    add_label("V39_heritage_entry_zone_number_05", "05", [5.0, 3.72, -29.03], 0.56, mats["brass"], yaw=math.pi, collection=collection)
    add_label("V39_heritage_entry_zone_title_living_archive", "LIVING ARCHIVE", [0.0, 2.62, -29.03], 0.24, mats["brass"], yaw=math.pi, collection=collection)


def add_archive_wall(mats, collection):
    add_box("V39_heritage_archive_wall_ivory_plaster_body", [12.0, 2.66, -28.62], [44.8, 5.32, 0.74], mats["plaster"], collection, bevel=0.018)
    add_box("V39_heritage_archive_wall_black_shadow_plinth", [12.0, 0.32, -28.18], [43.8, 0.26, 0.12], mats["shadow"], collection, bevel=0.004)
    add_box("V39_heritage_archive_wall_upper_black_reveal", [12.0, 5.18, -28.15], [43.6, 0.12, 0.10], mats["shadow"], collection, bevel=0.003)
    add_box("V39_heritage_archive_wall_low_warm_graze_lens", [12.0, 0.91, -28.10], [41.8, 0.052, 0.040], mats["bright_wash"], collection, bevel=0.001, shadow=False)

    for i, x in enumerate([-3.6, 2.8, 9.2, 15.6, 22.0, 28.4], start=1):
        add_box(f"V39_heritage_archive_module_{i:02d}_deep_walnut_outer_frame", [x, 2.58, -27.95], [5.46, 3.82, 0.44], mats["wood"], collection, bevel=0.018)
        add_box(f"V39_heritage_archive_module_{i:02d}_black_inner_mitre_frame", [x, 2.58, -27.78], [4.98, 3.42, 0.18], mats["black"], collection, bevel=0.010)
        add_box(f"V39_heritage_archive_module_{i:02d}_frosted_backend_text_plane", [x, 2.58, -27.64], [4.50, 2.92, 0.052], mats["vellum"], collection, bevel=0.006, shadow=False)
        add_box(f"V39_heritage_archive_module_{i:02d}_low_iron_glass_face", [x, 2.58, -27.54], [4.76, 3.10, 0.035], mats["glass"], collection, bevel=0.004, shadow=False)
        add_box(f"V39_heritage_archive_module_{i:02d}_top_reading_lens", [x, 4.02, -27.50], [4.16, 0.046, 0.030], mats["bright_wash"], collection, bevel=0.001, shadow=False)
        add_box(f"V39_heritage_archive_module_{i:02d}_lower_drawer_bank", [x, 0.98, -27.48], [4.78, 0.42, 0.42], mats["wood"], collection, bevel=0.014)
        for j, yy in enumerate([1.62, 2.12, 2.62, 3.12], start=1):
            add_box(f"V39_heritage_archive_module_{i:02d}_paper_spine_row_{j:02d}", [x - 1.70 + j * 0.72, yy, -27.42], [0.34, 0.28, 0.045], mats["paper"], collection, bevel=0.004)
        add_box(f"V39_heritage_archive_module_{i:02d}_brass_pull_handle", [x + 2.12, 1.00, -27.23], [0.52, 0.052, 0.035], mats["brass"], collection, bevel=0.003)
        add_label(f"V39_heritage_archive_module_{i:02d}_small_index_label", f"A{i}", [x - 2.08, 4.22, -27.28], 0.16, mats["label"], yaw=math.pi, collection=collection)


def add_conservation_table(mats, collection):
    add_box("V39_heritage_conservation_table_black_recessed_toe", [12.0, 0.20, -43.4], [18.2, 0.26, 5.4], mats["shadow"], collection, bevel=0.012)
    add_box("V39_heritage_conservation_table_deep_walnut_case_body", [12.0, 0.72, -43.4], [18.8, 0.96, 5.8], mats["wood"], collection, bevel=0.036)
    add_box("V39_heritage_conservation_table_linen_work_deck", [12.0, 1.23, -43.4], [17.8, 0.13, 5.10], mats["linen"], collection, bevel=0.018)
    add_box("V39_heritage_conservation_table_frosted_glass_protection_lid", [12.0, 1.78, -43.4], [17.2, 0.060, 4.72], mats["glass"], collection, bevel=0.012, shadow=False)

    for i, (x, z, yaw) in enumerate([(6.0, -42.0, -0.10), (9.4, -44.4, 0.08), (13.4, -42.2, 0.14), (17.6, -44.7, -0.06)], start=1):
        add_box(f"V39_heritage_conservation_scroll_linen_sheet_{i:02d}", [x, 1.51, z], [2.35, 0.040, 1.04], mats["paper"], collection, bevel=0.006, yaw=yaw)
        add_box(f"V39_heritage_conservation_scroll_brass_roller_a_{i:02d}", [x - 1.16, 1.57, z], [0.080, 0.080, 1.08], mats["brass"], collection, bevel=0.004, yaw=yaw)
        add_box(f"V39_heritage_conservation_scroll_brass_roller_b_{i:02d}", [x + 1.16, 1.57, z], [0.080, 0.080, 1.08], mats["brass"], collection, bevel=0.004, yaw=yaw)

    for i, (x, z, sx, sz) in enumerate([(5.0, -45.5, 1.4, 0.7), (11.6, -41.2, 1.8, 0.8), (18.6, -42.6, 1.5, 0.7)], start=1):
        add_box(f"V39_heritage_conservation_archival_green_tray_{i:02d}", [x, 1.52, z], [sx, 0.075, sz], mats["archive_green"], collection, bevel=0.010)
        add_box(f"V39_heritage_conservation_tray_warm_micro_label_{i:02d}", [x, 1.60, z + sz * 0.32], [sx * 0.76, 0.026, 0.026], mats["bright_wash"], collection, bevel=0.001, shadow=False)

    for i, (x, z) in enumerate([(7.2, -41.0), (10.8, -45.9), (15.2, -41.0), (18.0, -45.6)], start=1):
        add_cylinder(f"V39_heritage_conservation_brass_tool_pin_{i:02d}", [x, 1.84, z], 0.055, 0.36, mats["brass"], vertices=24, bevel=0.002, collection=collection)


def add_oral_history_corridor(mats, collection):
    for side, x, yaw, face_sign in (("west", -9.28, math.pi / 2, 1), ("east", 33.28, -math.pi / 2, -1)):
        add_box(f"V39_heritage_{side}_oral_history_plaster_wall_body", [x, 2.60, -48.2], [0.68, 5.20, 31.0], mats["plaster"], collection, bevel=0.018)
        add_box(f"V39_heritage_{side}_oral_wall_black_shadow_plinth", [x + face_sign * 0.40, 0.32, -48.2], [0.12, 0.26, 29.4], mats["shadow"], collection, bevel=0.004)
        add_box(f"V39_heritage_{side}_oral_wall_low_warm_wash", [x + face_sign * 0.44, 0.92, -48.2], [0.035, 0.052, 28.6], mats["bright_wash"], collection, bevel=0.001, shadow=False)

        for local_index, z in enumerate([-36.2, -42.2, -48.2, -54.2, -60.2], start=1):
            number = local_index if side == "west" else local_index + 5
            face_x = x + face_sign * 0.54
            add_box(f"V39_heritage_oral_wallcase_{number:02d}_deep_walnut_outer_frame", [face_x, 2.42, z], [0.44, 3.38, 4.96], mats["wood"], collection, bevel=0.018)
            add_box(f"V39_heritage_oral_wallcase_{number:02d}_black_inner_shadow_frame", [face_x + face_sign * 0.16, 2.42, z], [0.18, 3.02, 4.44], mats["black"], collection, bevel=0.010)
            add_box(f"V39_heritage_oral_wallcase_{number:02d}_frosted_backend_portrait_plane", [face_x + face_sign * 0.27, 2.42, z], [0.050, 2.52, 3.90], mats["screen"], collection, bevel=0.006, shadow=False)
            add_box(f"V39_heritage_oral_wallcase_{number:02d}_low_iron_glass_face", [face_x + face_sign * 0.36, 2.42, z], [0.034, 2.68, 4.08], mats["glass"], collection, bevel=0.004, shadow=False)
            add_box(f"V39_heritage_oral_wallcase_{number:02d}_warm_caption_tray", [face_x + face_sign * 0.40, 1.04, z + 1.42], [0.040, 0.09, 1.62], mats["paper"], collection, bevel=0.004)
            add_box(f"V39_heritage_oral_wallcase_{number:02d}_subtle_cyan_audio_trace", [face_x + face_sign * 0.42, 3.72, z], [0.030, 0.038, 2.72], mats["cyan_veil"], collection, bevel=0.001, shadow=False)
            add_label(f"V39_heritage_oral_wallcase_{number:02d}_small_index_label", f"O{number:02d}", [face_x + face_sign * 0.43, 4.05, z - 1.52], 0.15, mats["label"], yaw=yaw, collection=collection)

    for i, (x, z, yaw) in enumerate([(2.4, -39.2, 0.18), (21.6, -39.2, -0.18), (2.4, -51.6, 0.18), (21.6, -51.6, -0.18)], start=1):
        add_box(f"V39_heritage_listening_post_black_steel_base_{i:02d}", [x, 0.82, z], [0.62, 0.62, 0.62], mats["black"], collection, bevel=0.030, yaw=yaw)
        add_box(f"V39_heritage_listening_post_warm_frosted_face_{i:02d}", [x, 1.25, z - 0.34], [0.46, 0.30, 0.050], mats["amber_glow"], collection, bevel=0.004, yaw=yaw, shadow=False)
        add_box(f"V39_heritage_listening_post_small_handset_{i:02d}", [x + 0.34, 1.42, z - 0.28], [0.14, 0.52, 0.055], mats["black"], collection, bevel=0.008, yaw=yaw)
        add_box(f"V39_heritage_listening_post_floor_cable_shadow_{i:02d}", [x + 0.18, 0.162, z - 0.72], [0.035, 0.020, 1.04], mats["shadow"], collection, bevel=0.001, yaw=yaw)


def add_performance_wall(mats, collection):
    add_box("V39_heritage_shadow_theater_plaster_back_wall", [12.0, 2.70, -64.62], [34.2, 5.40, 0.72], mats["plaster"], collection, bevel=0.018)
    add_box("V39_heritage_shadow_theater_black_recessed_proscenium", [12.0, 2.98, -64.16], [25.8, 4.72, 0.36], mats["black"], collection, bevel=0.020)
    add_box("V39_heritage_shadow_theater_translucent_backend_video_screen", [12.0, 2.98, -63.88], [23.7, 4.02, 0.080], mats["screen"], collection, bevel=0.015, shadow=False)
    add_box("V39_heritage_shadow_theater_vellum_inner_warm_glow", [12.0, 2.98, -63.76], [21.2, 3.02, 0.052], mats["amber_glow"], collection, bevel=0.010, shadow=False)
    add_box("V39_heritage_shadow_theater_lower_warm_footlight", [12.0, 0.92, -63.62], [21.8, 0.070, 0.070], mats["bright_wash"], collection, bevel=0.001, shadow=False)
    add_box("V39_heritage_shadow_theater_upper_black_mask", [12.0, 5.16, -63.78], [25.2, 0.12, 0.11], mats["shadow"], collection, bevel=0.003)

    for i, x in enumerate([3.8, 7.8, 12.0, 16.2, 20.2], start=1):
        add_box(f"V39_heritage_shadow_theater_hanging_shadow_puppet_{i:02d}", [x, 2.72 + (i % 2) * 0.20, -63.54], [0.50, 1.48, 0.045], mats["ink"], collection, bevel=0.006, yaw=0.10 * (i - 3))
        add_box(f"V39_heritage_shadow_theater_brass_hanger_wire_{i:02d}", [x, 4.12, -63.52], [0.035, 0.72, 0.035], mats["brass"], collection, bevel=0.001)

    for i, x in enumerate([-2.0, 26.0], start=1):
        add_box(f"V39_heritage_shadow_theater_side_acoustic_linen_panel_{i:02d}", [x, 2.86, -63.96], [3.2, 3.72, 0.18], mats["linen"], collection, bevel=0.014)
        add_box(f"V39_heritage_shadow_theater_side_warm_vertical_graze_{i:02d}", [x, 2.86, -63.70], [0.08, 3.18, 0.040], mats["bright_wash"], collection, bevel=0.001, shadow=False)

    add_box("V39_heritage_shadow_theater_low_bench_shadow_base", [12.0, 0.36, -57.8], [18.6, 0.34, 1.25], mats["shadow"], collection, bevel=0.012)
    add_box("V39_heritage_shadow_theater_low_bench_walnut_seat", [12.0, 0.70, -57.8], [18.0, 0.34, 1.10], mats["wood"], collection, bevel=0.022)


def add_ceiling_and_lighting(mats, collection):
    add_box("V39_heritage_ceiling_sealed_graphite_acoustic_coffer", [12.0, 5.50, -45.5], [49.0, 0.18, 40.6], mats["graphite"], collection, bevel=0.012)
    add_box("V39_heritage_ceiling_recessed_warm_service_field", [12.0, 5.38, -45.5], [41.0, 0.052, 33.8], mats["shadow"], collection, bevel=0.006)

    for i, x in enumerate([-6.0, 0.0, 6.0, 12.0, 18.0, 24.0, 30.0], start=1):
        add_box(f"V39_heritage_ceiling_walnut_archive_baffle_{i:02d}", [x, 5.18, -45.5], [0.18, 0.16, 34.8], mats["wood"], collection, bevel=0.006)
    for i, z in enumerate([-31.5, -37.5, -43.5, -49.5, -55.5, -61.5], start=1):
        add_box(f"V39_heritage_ceiling_warm_linear_archive_slot_{i:02d}", [12.0, 5.04, z], [36.0, 0.040, 0.040], mats["bright_wash"], collection, bevel=0.001, shadow=False)
    for i, (x, z) in enumerate([(1.5, -35.4), (12.0, -36.2), (22.5, -35.4), (6.0, -52.6), (18.0, -52.6), (12.0, -60.0)], start=1):
        add_box(f"V39_heritage_square_lantern_diffuser_{i:02d}", [x, 4.62, z], [0.70, 0.50, 0.70], mats["bright_wash"], collection, bevel=0.026, shadow=False)
        add_box(f"V39_heritage_square_lantern_black_cap_{i:02d}", [x, 4.94, z], [0.80, 0.12, 0.80], mats["black"], collection, bevel=0.006)
    for i, x in enumerate([-2.5, 7.0, 16.5, 26.0], start=1):
        add_box(f"V39_heritage_track_black_rail_{i:02d}", [x, 4.98, -31.4], [5.6, 0.070, 0.110], mats["black"], collection, bevel=0.002)
        add_cylinder(f"V39_heritage_track_spot_warm_lens_{i:02d}", [x - 1.2, 4.76, -31.4], 0.126, 0.038, mats["bright_wash"], vertices=28, bevel=0.002, collection=collection)

    lights = v34.get_named_collection("render-only lighting")
    add_area_light("V39_render_heritage_archive_wall_even_wash", [12.0, 5.0, -34.0], [12.0, 2.2, -28.0], 760, 18.0, lights)
    add_area_light("V39_render_heritage_conservation_table_fill", [12.0, 4.8, -44.0], [12.0, 1.2, -43.4], 640, 13.0, lights)
    add_area_light("V39_render_heritage_oral_history_side_balance", [12.0, 5.0, -49.0], [-8.0, 2.2, -49.0], 440, 16.0, lights)
    add_area_light("V39_render_heritage_shadow_theater_screen_lift", [12.0, 4.8, -58.0], [12.0, 2.3, -64.0], 560, 12.0, lights)


def add_open_hours_detail(mats, collection):
    for i, x in enumerate([-5.2, 1.2, 7.6, 14.0, 20.4, 26.8], start=1):
        add_box(f"V39_heritage_archive_backwall_brass_registration_tick_{i:02d}", [x, 4.55, -27.42], [0.08, 0.18, 0.030], mats["brass"], collection, bevel=0.001)
    for side, x in (("west", -8.82), ("east", 32.82)):
        add_box(f"V39_heritage_{side}_upper_soft_wallwash_veil", [x, 3.78, -48.2], [0.034, 0.050, 27.8], mats["soft_wash"], collection, bevel=0.001, shadow=False)
        add_box(f"V39_heritage_{side}_lower_continuous_reading_lens", [x, 1.04, -48.2], [0.034, 0.044, 28.2], mats["bright_wash"], collection, bevel=0.001, shadow=False)
    add_box("V39_heritage_threshold_warm_floor_pause_rule", [0.2, 0.188, -31.0], [11.6, 0.018, 0.045], mats["bright_wash"], collection, bevel=0.001, shadow=False)


def add_v39_heritage_layer():
    mats = build_v39_mats()
    collection = create_collection("V39 living heritage archive theater high-fidelity exhibition system")
    reframe_heritage_protocol(mats)
    add_floor_and_entry(mats, collection)
    add_archive_wall(mats, collection)
    add_conservation_table(mats, collection)
    add_oral_history_corridor(mats, collection)
    add_performance_wall(mats, collection)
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
        "roofcut": v37.add_render_camera("V39_camera_roofcut_living_heritage_overview", [0, 104, 0], [0, 0, 0], ortho=152),
        "entry": v37.add_render_camera("V39_camera_entry_clear_spine_kept", [0, 1.72, 63.2], [0, 2.52, 22.5], lens=24),
        "forum": v37.add_render_camera("V39_camera_forum_clear_center_aisle_kept", [7.6, 1.95, 17.0], [0, 2.52, -7.4], lens=26),
        "heritage": v37.add_render_camera("V39_camera_heritage_archive_theater", [28.0, 1.88, -34.2], [9.0, 2.46, -57.8], lens=22),
    }

    original = hide_for_roofcut(["ceiling baffles", "sealed museum roof", "ceiling system"])
    original.update(
        hide_objects_for_roofcut(
            [
                "v39_entry_spine_sealed",
                "v39_entry_spine_recessed",
                "v39_entry_spine_narrow_black_center",
                "v39_entry_spine_walnut_ceiling",
                "v39_entry_spine_warm_linear",
                "v39_entry_spine_black_micro",
                "v39_entry_spine_warm_micro",
                "v39_entry_spine_continuous_black_ceiling",
                "v39_entry_spine_continuous_warm_ceiling",
                "v39_regions_ceiling",
                "v39_regions_track",
                "v39_regions_square_lantern",
                "v39_origin_ceiling",
                "v39_origin_track",
                "v39_origin_square_lantern",
                "v39_craft_ceiling",
                "v39_craft_track",
                "v39_craft_square_lantern",
                "v39_heritage_ceiling",
                "v39_heritage_track",
                "v39_heritage_square_lantern",
            ]
        )
    )
    try:
        bpy.context.scene.camera = cameras["roofcut"]
        bpy.context.scene.render.filepath = str(SHOT_DIR / "v39-full-gallery-roofcut.png")
        bpy.ops.render.render(write_still=True)
    finally:
        restore_hide_render(original)

    for key in ("entry", "forum", "heritage"):
        bpy.context.scene.camera = cameras[key]
        bpy.context.scene.render.filepath = str(SHOT_DIR / f"v39-full-gallery-{key}.png")
        bpy.ops.render.render(write_still=True)


def build_scene(render=False):
    print("V39 open V38 source blend", flush=True)
    bpy.ops.wm.open_mainfile(filepath=str(SOURCE_BLEND_PATH))
    print("V39 rename scene", flush=True)
    v28.rename_scene_version(previous="V38", current="V39")
    print("V39 keep open-hours render/readability baseline", flush=True)
    v30.set_open_hours_render_settings()
    print("V39 remove old heritage gallery", flush=True)
    remove_legacy_heritage_geometry()
    print("V39 build living heritage archive theater", flush=True)
    add_v39_heritage_layer()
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
    print("V39 full gallery exported")
    print(f"BLEND: {BLEND_PATH}")
    print(f"GLB: {MODEL_PATH}")
    print(f"SHOTS: {SHOT_DIR / 'v39-full-gallery-heritage.png'}")


if __name__ == "__main__":
    main()
