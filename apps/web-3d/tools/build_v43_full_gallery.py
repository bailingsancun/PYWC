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
import build_v37_full_gallery as v37
import build_v42_full_gallery as v42


ROOT = Path(__file__).resolve().parents[1]
SOURCE_BLEND_PATH = ROOT / "public" / "assets" / "blender" / "cloud-shadow-v42-full-gallery.blend"
MODEL_PATH = ROOT / "public" / "assets" / "models" / "cloud-shadow-v43-full-gallery.glb"
BLEND_PATH = ROOT / "public" / "assets" / "blender" / "cloud-shadow-v43-full-gallery.blend"
SHOT_DIR = ROOT / "qa-screenshots"
DEBUG_LOG_PATH = SHOT_DIR / "v43-build-debug.log"

PROTECTED_PREFIXES = ("ANCHOR_", "ZONE_", "COLLISION_", "SPAWN_", "NAV_")


def debug_log(message):
    SHOT_DIR.mkdir(parents=True, exist_ok=True)
    with DEBUG_LOG_PATH.open("a", encoding="utf-8") as handle:
        handle.write(message + "\n")
    print(message, flush=True)


def create_collection(name):
    collection = bpy.data.collections.new(name)
    bpy.context.scene.collection.children.link(collection)
    return collection


def mat_once(name, color, roughness=0.72, metallic=0.0, alpha=1.0, emission=None, emission_strength=0.0):
    return v42.mat_once(name, color, roughness, metallic, alpha, emission, emission_strength)


def material_by_tokens(*tokens, required=True):
    return v42.material_by_tokens(*tokens, required=required)


def link_to(collection, obj):
    if collection:
        collection.objects.link(obj)
    else:
        bpy.context.scene.collection.objects.link(obj)
    return obj


def assign(obj, material):
    obj.data.materials.clear()
    obj.data.materials.append(material)
    return obj


def add_box(name, pos, size, material, collection, bevel=0.0, yaw=0.0, shadow=True):
    sx, sy, sz = base.three_dims(size)
    hx, hy, hz = sx / 2, sy / 2, sz / 2
    vertices = [
        (-hx, -hy, -hz),
        (hx, -hy, -hz),
        (hx, hy, -hz),
        (-hx, hy, -hz),
        (-hx, -hy, hz),
        (hx, -hy, hz),
        (hx, hy, hz),
        (-hx, hy, hz),
    ]
    faces = [
        (0, 1, 2, 3),
        (4, 7, 6, 5),
        (0, 4, 5, 1),
        (1, 5, 6, 2),
        (2, 6, 7, 3),
        (3, 7, 4, 0),
    ]
    mesh = bpy.data.meshes.new(f"{name}_mesh")
    mesh.from_pydata(vertices, [], faces)
    mesh.update()
    obj = bpy.data.objects.new(name, mesh)
    obj.location = base.three_vec(pos)
    obj.rotation_euler[2] = yaw
    assign(obj, material)
    if hasattr(obj, "visible_shadow"):
        obj.visible_shadow = shadow
    elif hasattr(obj, "cast_shadow"):
        obj.cast_shadow = shadow
    if bevel >= 0.003:
        mod = obj.modifiers.new("small real edge bevel", "BEVEL")
        mod.width = bevel
        mod.segments = 3 if bevel > 0.06 else 2
        mod.affect = "EDGES"
        obj.modifiers.new("weighted museum normals", "WEIGHTED_NORMAL")
    link_to(collection, obj)
    return obj


def add_cylinder(name, pos, radius, height, material, vertices=48, bevel=0.0, collection=None):
    return v42.add_cylinder(name, pos, radius, height, material, vertices=vertices, bevel=bevel, collection=collection)


def add_label(name, text, pos, size, material, yaw=0.0, collection=None, align="CENTER"):
    return v42.add_label(name, text, pos, size, material, yaw=yaw, collection=collection, align=align)


def add_area_light(name, pos, target, energy, size, collection):
    return v42.add_area_light(name, pos, target, energy, size, collection)


def build_v43_mats():
    mats = v42.build_v42_mats()
    mats.update(
        {
            "linen": material_by_tokens("archive warm paper", required=False)
            or material_by_tokens("archive warm paper and linen", required=False)
            or mat_once("V43 warm linen curatorial mount material", (0.78, 0.70, 0.57, 1), roughness=0.88),
            "ink": material_by_tokens("matte ink puppet", required=False)
            or material_by_tokens("softened ink", required=False)
            or mat_once("V43 dense ink leather puppet silhouette material", (0.026, 0.021, 0.017, 1), roughness=0.84),
            "plum_floor": material_by_tokens("muted plum", required=False)
            or mat_once("V43 softened plum woven gallery carpet material", (0.34, 0.19, 0.24, 1), roughness=0.86),
            "warm_linen": mat_once("V43 warm silk lined vitrine backing material", (0.82, 0.75, 0.61, 1), roughness=0.82),
            "ceiling_reflector": mat_once("V43 warm ivory acoustic ceiling reflector material", (0.72, 0.67, 0.56, 1), roughness=0.78),
            "amber_glow": mat_once(
                "V43 warm amber concealed case glow material",
                (1.0, 0.73, 0.42, 0.58),
                roughness=0.38,
                alpha=0.58,
                emission=(1.0, 0.62, 0.28, 1),
                emission_strength=2.2,
            ),
            "soft_screen": mat_once(
                "V43 translucent layered character shadow screen material",
                (0.92, 0.88, 0.74, 0.46),
                roughness=0.42,
                alpha=0.46,
                emission=(0.88, 0.68, 0.42, 1),
                emission_strength=0.34,
            ),
            "cyan_edge": mat_once(
                "V43 restrained cyan tiny media sync edge material",
                (0.08, 0.50, 0.58, 0.28),
                roughness=0.36,
                alpha=0.28,
                emission=(0.06, 0.42, 0.52, 1),
                emission_strength=0.72,
            ),
            "fine_shadow": mat_once("V43 fine black exhibit reveal and screw shadow material", (0.016, 0.014, 0.012, 1), roughness=0.74),
        }
    )
    return mats


def tune_v43_room_readability(mats):
    scene = bpy.context.scene
    scene.view_settings.exposure = 0.86
    scene.view_settings.gamma = 1.0
    if scene.world:
        scene.world.color = (0.145, 0.128, 0.104)

    v37.set_principled(mats["plaster"], base_color=(0.96, 0.92, 0.82, 1), roughness=0.84)
    v37.set_principled(mats["glass"], base_color=(0.88, 0.98, 0.94, 0.30), alpha=0.30, roughness=0.10)
    v37.set_principled(mats["screen"], base_color=(1.0, 0.93, 0.75, 0.58), alpha=0.58, emission_strength=0.62)
    v37.set_principled(mats["plum_floor"], base_color=(0.33, 0.19, 0.24, 1), roughness=0.84)
    v37.set_principled(mats["bright_wash"], base_color=(1.0, 0.88, 0.62, 0.90), alpha=0.90, emission_strength=5.8)


def remove_character_entry_bulk():
    remove_tokens = (
        "characters_entry_lineage_threshold_black_portal",
        "characters_entry_lineage_threshold_warm_edge",
        "characters_entry_mask_gate_portal_black_steel_header",
        "characters_entry_mask_gate_portal_frosted_direction_panel",
        "characters_entry_mask_gate_portal_number",
        "characters_entry_mask_gate_portal_title",
        "characters_entry_mask_gate_portal_walnut_left_jamb",
        "characters_entry_mask_gate_portal_walnut_right_jamb",
        "characters_entry_mask_gate_portal_warm_low_reveal",
        "characters_lineage_gallery_zone_number",
        "characters_lineage_gallery_title",
        "characters_lineage_gallery_subtitle",
        "characters_entry_mask_gate_threshold_dark_stone_sill",
        "characters_threshold_visitor_pause_floor_rule",
        "characters_threshold_visitor_pause_floor_rule_shadow_reveal",
        "zone_characters_public_sign",
        "spine_characters_portal",
        "carrier_spine_characters_index",
        "characters_exit_small_wall_sign",
        "characters_exit_pin_warm_reading_tick",
        "characters_east_wall_black_vertical_datum",
        "characters_east_wall_low_ivory_reveal_panel",
        "characters_east_wall_warm_caption_dash",
        "characters_east_relief_shadow_gap",
        "characters_east_relief_warm_side_graze",
        "characters_row_",
    )
    removed = []
    for obj in list(bpy.data.objects):
        if obj.name.startswith(PROTECTED_PREFIXES):
            continue
        lower = obj.name.lower()
        if any(token in lower for token in remove_tokens):
            name = obj.name
            if v28.safe_remove_object(obj):
                removed.append(name)
    print(f"V43 removed bulky character entry portal pieces: {len(removed)}", flush=True)
    return removed


def add_character_floor_lift(mats, collection):
    add_box("V43_characters_soft_plum_carpet_lighter_woven_top_layer", [-52.0, 0.066, -41.2], [46.8, 0.014, 33.2], mats["plum_floor"], collection, bevel=0.010, shadow=False)
    add_box("V43_characters_clear_axis_honed_stone_center_walk_strip", [-52.0, 0.090, -40.4], [4.8, 0.018, 28.5], mats["stone"], collection, bevel=0.006, shadow=False)
    add_box("V43_characters_clear_axis_double_brass_inlay_left", [-54.55, 0.116, -40.4], [0.045, 0.014, 27.6], mats["brass"], collection, bevel=0.001, shadow=False)
    add_box("V43_characters_clear_axis_double_brass_inlay_right", [-49.45, 0.116, -40.4], [0.045, 0.014, 27.6], mats["brass"], collection, bevel=0.001, shadow=False)
    for i, z in enumerate([-53.2, -48.0, -42.8, -37.6, -32.4, -27.2], start=1):
        add_box(f"V43_characters_clear_axis_warm_pause_tick_{i:02d}", [-52.0, 0.130, z], [1.15, 0.014, 0.050], mats["amber_glow"], collection, bevel=0.001, shadow=False)


def add_rebuilt_character_entry_gate(mats, collection):
    x = -23.06
    add_box("V43_characters_entry_low_brass_threshold_line", [x - 0.10, 0.30, -27.0], [0.035, 0.16, 7.8], mats["brass"], collection, bevel=0.001)
    for side, z in (("north", -22.92), ("south", -31.08)):
        add_box(f"V43_characters_entry_{side}_low_warm_side_tick", [x - 0.085, 0.72, z], [0.028, 0.24, 0.56], mats["bright_wash"], collection, bevel=0.001, shadow=False)
        add_box(f"V43_characters_entry_{side}_tiny_brass_depth_pin", [x - 0.078, 4.20, z], [0.030, 0.155, 0.075], mats["brass"], collection, bevel=0.001)

    add_box("V43_characters_entry_thin_walnut_overhead_mask_lintel", [x, 5.03, -27.0], [0.18, 0.30, 8.8], mats["wood"], collection, bevel=0.008)
    add_box("V43_characters_entry_flush_frosted_direction_lamina", [x - 0.072, 2.95, -24.15], [0.026, 1.38, 1.15], mats["soft_screen"], collection, bevel=0.003, shadow=False)
    add_box("V43_characters_entry_low_brass_floor_threshold", [x - 0.115, 0.152, -27.0], [0.038, 0.025, 7.5], mats["brass"], collection, bevel=0.001, shadow=False)
    add_label("V43_characters_entry_zone_number_04_brass", "04", [x - 0.18, 3.72, -24.10], 0.46, mats["brass"], yaw=-math.pi / 2, collection=collection)
    add_label("V43_characters_entry_zone_title_lineage", "CHARACTER LINEAGE", [x - 0.18, 3.08, -24.10], 0.22, mats["label"], yaw=-math.pi / 2, collection=collection)
    add_label("V43_characters_entry_zone_subtitle_roles", "roles and archetypes", [x - 0.18, 2.62, -24.10], 0.115, mats["label"], yaw=-math.pi / 2, collection=collection)


def add_flat_puppet(prefix, center, mats, collection, scale=1.0, yaw=0.0, index=1, z_sign=1.0):
    x, y, z = center
    s = scale
    dz = 0.020 * z_sign
    add_box(f"{prefix}_layered_lacquer_torso_{index:02d}", [x, y, z], [0.42 * s, 0.92 * s, 0.030], mats["ink"], collection, bevel=0.006, yaw=yaw)
    add_box(f"{prefix}_cut_leather_head_{index:02d}", [x, y + 0.66 * s, z + dz], [0.31 * s, 0.31 * s, 0.028], mats["ink"], collection, bevel=0.014, yaw=yaw)
    add_box(f"{prefix}_left_articulated_arm_{index:02d}", [x - 0.34 * s, y + 0.16 * s, z + dz], [0.105 * s, 0.76 * s, 0.026], mats["ink"], collection, bevel=0.004, yaw=yaw + 0.28)
    add_box(f"{prefix}_right_articulated_arm_{index:02d}", [x + 0.34 * s, y + 0.13 * s, z + dz], [0.105 * s, 0.70 * s, 0.026], mats["ink"], collection, bevel=0.004, yaw=yaw - 0.24)
    add_box(f"{prefix}_left_robe_panel_{index:02d}", [x - 0.12 * s, y - 0.54 * s, z + dz], [0.16 * s, 0.62 * s, 0.024], mats["ink"], collection, bevel=0.004, yaw=yaw - 0.10)
    add_box(f"{prefix}_right_robe_panel_{index:02d}", [x + 0.14 * s, y - 0.52 * s, z + dz], [0.16 * s, 0.60 * s, 0.024], mats["ink"], collection, bevel=0.004, yaw=yaw + 0.10)
    for j, (jx, jy) in enumerate([(-0.15, 0.24), (0.18, 0.16), (-0.29, -0.20), (0.29, -0.16)], start=1):
        add_box(f"{prefix}_tiny_brass_articulation_pin_{index:02d}_{j:02d}", [x + jx * s, y + jy * s, z + 2 * dz], [0.055 * s, 0.055 * s, 0.020], mats["brass"], collection, bevel=0.002, yaw=yaw)
    add_box(f"{prefix}_black_hand_control_rod_{index:02d}", [x + 0.58 * s, y - 0.08 * s, z + dz], [0.035 * s, 1.10 * s, 0.018], mats["fine_shadow"], collection, bevel=0.001, yaw=yaw - 0.42)


def add_lineage_wall_depth(mats, collection):
    add_box("V43_characters_north_lineage_deep_walnut_shadow_tray", [-52.0, 2.52, -21.34], [50.8, 3.76, 0.22], mats["wood"], collection, bevel=0.018)
    add_box("V43_characters_north_lineage_warm_silk_continuous_inner_backing", [-52.0, 2.56, -21.20], [49.2, 3.34, 0.045], mats["warm_linen"], collection, bevel=0.006)
    add_box("V43_characters_north_lineage_glass_single_clean_front", [-52.0, 2.56, -21.12], [49.4, 3.42, 0.032], mats["glass"], collection, bevel=0.004, shadow=False)

    for i, x in enumerate([-72.7, -64.4, -56.1, -47.8, -39.5, -31.2], start=1):
        add_box(f"V43_characters_north_family_bay_{i:02d}_black_shadow_reveal_left", [x - 3.55, 2.56, -21.06], [0.055, 3.18, 0.040], mats["fine_shadow"], collection, bevel=0.001)
        add_box(f"V43_characters_north_family_bay_{i:02d}_black_shadow_reveal_right", [x + 3.55, 2.56, -21.06], [0.055, 3.18, 0.040], mats["fine_shadow"], collection, bevel=0.001)
        add_box(f"V43_characters_north_family_bay_{i:02d}_warm_caption_shelf", [x, 1.02, -21.02], [5.60, 0.050, 0.035], mats["amber_glow"], collection, bevel=0.001, shadow=False)
        add_box(f"V43_characters_north_family_bay_{i:02d}_brass_archive_number_plate", [x - 2.48, 3.93, -20.98], [0.48, 0.030, 0.028], mats["brass"], collection, bevel=0.001)
        add_flat_puppet(f"V43_characters_north_family_bay_{i:02d}_hero_role", [x - 0.45, 2.55, -20.94], mats, collection, scale=1.06, index=i, z_sign=1.0)
        add_flat_puppet(f"V43_characters_north_family_bay_{i:02d}_support_role", [x + 1.75, 2.30, -20.93], mats, collection, scale=0.64, yaw=0.08, index=i, z_sign=1.0)

    for i, x in enumerate([-75.0 + n * 4.15 for n in range(12)], start=1):
        add_box(f"V43_characters_anchor_slot_{i:02d}_fine_glass_vertical_edge_left", [x - 1.52, 2.42, -20.88], [0.026, 2.74, 0.024], mats["glass_edge"], collection, bevel=0.001, shadow=False)
        add_box(f"V43_characters_anchor_slot_{i:02d}_fine_glass_vertical_edge_right", [x + 1.52, 2.42, -20.88], [0.026, 2.74, 0.024], mats["glass_edge"], collection, bevel=0.001, shadow=False)
        add_box(f"V43_characters_anchor_slot_{i:02d}_flush_access_lock", [x + 1.26, 1.52, -20.84], [0.095, 0.145, 0.026], mats["fine_shadow"], collection, bevel=0.001)


def add_south_shadow_screen_detail(mats, collection):
    add_box("V43_characters_south_screen_second_layer_translucent_depth", [-52.0, 2.72, -58.34], [48.5, 3.62, 0.045], mats["soft_screen"], collection, bevel=0.008, shadow=False)
    add_box("V43_characters_south_screen_low_black_gasket", [-52.0, 1.02, -58.28], [49.0, 0.055, 0.034], mats["fine_shadow"], collection, bevel=0.001)
    add_box("V43_characters_south_screen_upper_brass_hanging_rail", [-52.0, 4.40, -58.28], [48.6, 0.046, 0.034], mats["brass"], collection, bevel=0.001)
    for i, x in enumerate([-73.2, -66.0, -58.8, -51.6, -44.4, -37.2, -30.0], start=1):
        add_box(f"V43_characters_south_screen_depth_rib_{i:02d}", [x, 2.72, -58.18], [0.050, 3.05, 0.030], mats["brass"], collection, bevel=0.001)
        if i % 2:
            add_flat_puppet(f"V43_characters_south_shadow_performance_profile_{i:02d}", [x + 1.15, 2.34, -58.12], mats, collection, scale=0.74, yaw=0.02, index=i, z_sign=1.0)
        add_box(f"V43_characters_south_runtime_media_sync_cyan_edge_{i:02d}", [x + 2.38, 3.42, -58.10], [1.35, 0.030, 0.024], mats["cyan_edge"], collection, bevel=0.001, shadow=False)


def add_island_case_precision(mats, collection):
    case_specs = [
        ("lineage_center", [-56.0, -41.4], [9.8, 2.55], 4),
        ("west_archive", [-70.5, -35.5], [6.2, 2.15], 3),
        ("south_side", [-43.5, -51.8], [7.4, 2.20], 3),
    ]
    for prefix, center, size, count in case_specs:
        x, z = center
        w, d = size
        add_box(f"V43_characters_{prefix}_case_polished_front_glass_edge", [x, 1.36, z + d / 2 - 0.04], [w - 0.34, 0.034, 0.026], mats["glass_edge"], collection, bevel=0.001, shadow=False)
        add_box(f"V43_characters_{prefix}_case_polished_back_glass_edge", [x, 1.36, z - d / 2 + 0.04], [w - 0.34, 0.034, 0.026], mats["glass_edge"], collection, bevel=0.001, shadow=False)
        add_box(f"V43_characters_{prefix}_case_left_black_silicone_gasket", [x - w / 2 + 0.18, 1.16, z], [0.035, 0.34, d - 0.25], mats["fine_shadow"], collection, bevel=0.001)
        add_box(f"V43_characters_{prefix}_case_right_black_silicone_gasket", [x + w / 2 - 0.18, 1.16, z], [0.035, 0.34, d - 0.25], mats["fine_shadow"], collection, bevel=0.001)
        add_box(f"V43_characters_{prefix}_case_warm_internal_graze", [x, 1.25, z - d / 2 + 0.18], [w - 0.65, 0.034, 0.026], mats["amber_glow"], collection, bevel=0.001, shadow=False)
        for i in range(count):
            px = x - w * 0.32 + i * (w * 0.64 / max(1, count - 1))
            add_box(f"V43_characters_{prefix}_case_linen_artifact_pad_{i + 1:02d}", [px, 1.48, z + (-0.34 + 0.22 * (i % 2))], [1.05, 0.032, 0.58], mats["linen"], collection, bevel=0.004)
            add_flat_puppet(f"V43_characters_{prefix}_case_miniature_role_{i + 1:02d}", [px, 1.63, z + (-0.34 + 0.22 * (i % 2))], mats, collection, scale=0.32, yaw=0.04 * (i - 1), index=i + 1, z_sign=1.0)
        add_box(f"V43_characters_{prefix}_case_tiny_flush_lock", [x + w / 2 - 0.52, 1.18, z + d / 2 - 0.06], [0.115, 0.085, 0.026], mats["brass"], collection, bevel=0.001)


def add_character_ceiling_and_lighting_system(mats, collection):
    add_box("V43_characters_ceiling_warm_reflector_field_over_clear_axis", [-52.0, 5.76, -41.0], [43.5, 0.065, 25.5], mats["ceiling_reflector"], collection, bevel=0.010)
    add_box("V43_characters_ceiling_black_perimeter_shadow_cove_north", [-52.0, 5.93, -23.0], [48.8, 0.090, 0.18], mats["fine_shadow"], collection, bevel=0.003)
    add_box("V43_characters_ceiling_black_perimeter_shadow_cove_south", [-52.0, 5.93, -57.2], [48.8, 0.090, 0.18], mats["fine_shadow"], collection, bevel=0.003)
    for i, z in enumerate([-54.0, -48.8, -43.6, -38.4, -33.2, -28.0], start=1):
        add_box(f"V43_characters_ceiling_walnut_lattice_cross_baffle_{i:02d}", [-52.0, 5.55, z], [46.0, 0.105, 0.135], mats["wood"], collection, bevel=0.005)
        add_box(f"V43_characters_ceiling_warm_linear_gallery_slot_{i:02d}", [-52.0, 5.42, z + 2.10], [31.0, 0.036, 0.034], mats["bright_wash"], collection, bevel=0.001, shadow=False)
    for i, x in enumerate([-74.0, -66.6, -59.2, -51.8, -44.4, -37.0, -29.6], start=1):
        for side, z in (("north", -25.1), ("south", -55.2)):
            add_cylinder(f"V43_characters_{side}_track_spot_black_body_{i:02d}", [x, 5.31, z], 0.105, 0.22, mats["black"], vertices=32, bevel=0.004, collection=collection)
            add_cylinder(f"V43_characters_{side}_track_spot_warm_lens_{i:02d}", [x, 5.12, z + (0.18 if side == "north" else -0.18)], 0.082, 0.026, mats["bright_wash"], vertices=32, bevel=0.002, collection=collection)
            add_box(f"V43_characters_{side}_track_spot_brass_yoke_{i:02d}", [x, 5.27, z], [0.30, 0.032, 0.032], mats["brass"], collection, bevel=0.001)


def add_west_archive_wall_refinement(mats, collection):
    add_box("V43_characters_west_archive_wall_full_height_glass_skin", [-79.48, 2.54, -42.5], [0.030, 4.08, 30.8], mats["glass"], collection, bevel=0.005, shadow=False)
    for i, z in enumerate([-54.6, -49.4, -44.2, -39.0, -33.8, -28.6], start=1):
        add_box(f"V43_characters_west_archive_deep_drawer_shadow_reveal_{i:02d}", [-79.42, 1.12, z], [0.032, 0.060, 3.75], mats["fine_shadow"], collection, bevel=0.001)
        add_box(f"V43_characters_west_archive_brass_pull_bar_{i:02d}", [-79.38, 1.28, z - 1.55], [0.030, 0.075, 0.62], mats["brass"], collection, bevel=0.001)
        add_box(f"V43_characters_west_archive_warm_micro_label_{i:02d}", [-79.36, 2.92, z + 1.25], [0.026, 0.046, 1.25], mats["amber_glow"], collection, bevel=0.001, shadow=False)


def add_character_readability_lights():
    lights = v42.v34.get_named_collection("render-only lighting")
    specs = [
        ("characters_v43_entry_gate_open_sightline_fill", [-28.5, 4.9, -27.0], [-23.5, 2.3, -27.0], 420, 8.5),
        ("characters_v43_clear_axis_plum_floor_lift", [-52.0, 5.8, -41.0], [-52.0, 0.7, -41.0], 760, 22.0),
        ("characters_v43_north_lineage_wall_key", [-52.0, 4.9, -27.0], [-54.0, 2.1, -21.3], 620, 16.0),
        ("characters_v43_south_shadow_screen_key", [-52.0, 4.8, -53.0], [-52.0, 2.0, -58.3], 520, 15.0),
        ("characters_v43_west_archive_case_lift", [-73.0, 4.4, -42.5], [-79.5, 2.1, -42.5], 360, 10.5),
    ]
    for suffix, pos, target, energy, size in specs:
        add_area_light(f"V43_render_{suffix}", pos, target, energy, size, lights)


def add_v43_character_gallery_refinement():
    debug_log("V43 stage build mats")
    mats = build_v43_mats()
    debug_log("V43 stage tune readability")
    tune_v43_room_readability(mats)
    debug_log("V43 stage remove bulky character entry")
    remove_character_entry_bulk()
    collection = create_collection("V43 character lineage high fidelity exhibition system")
    debug_log("V43 stage floor lift")
    add_character_floor_lift(mats, collection)
    debug_log("V43 stage entry gate")
    add_rebuilt_character_entry_gate(mats, collection)
    debug_log("V43 stage lineage wall")
    add_lineage_wall_depth(mats, collection)
    debug_log("V43 stage south screen")
    add_south_shadow_screen_detail(mats, collection)
    debug_log("V43 stage island cases")
    add_island_case_precision(mats, collection)
    debug_log("V43 stage ceiling lighting")
    add_character_ceiling_and_lighting_system(mats, collection)
    debug_log("V43 stage west archive")
    add_west_archive_wall_refinement(mats, collection)
    debug_log("V43 stage render lights")
    add_character_readability_lights()
    debug_log("V43 stage refinement done")


def hide_for_roofcut(collection_fragments):
    return v42.hide_for_roofcut(collection_fragments)


def hide_objects_for_roofcut(name_fragments):
    return v42.hide_objects_for_roofcut(name_fragments)


def restore_hide_render(original):
    v42.restore_hide_render(original)


def enforce_hidden_runtime_protocol_proxies():
    hidden_count = 0
    proxy_material = material_by_tokens("transparent runtime proxy", required=False)
    if proxy_material:
        v37.set_principled(proxy_material, base_color=(0.0, 0.0, 0.0, 0.0), alpha=0.0, roughness=1.0)
        proxy_material.blend_method = "BLEND"
        proxy_material.show_transparent_back = False
        if hasattr(proxy_material, "use_screen_refraction"):
            proxy_material.use_screen_refraction = False

    for obj in bpy.data.objects:
        if not obj.name.startswith(PROTECTED_PREFIXES):
            continue

        obj.hide_render = True
        obj.hide_viewport = False
        obj["runtimeRole"] = obj.get("runtimeRole", "protocolProxyHiddenByFrontend")
        obj["renderVisibility"] = "hiddenInBlenderPreviewAndRuntime"

        if hasattr(obj, "visible_camera"):
            obj.visible_camera = False
        if hasattr(obj, "visible_diffuse"):
            obj.visible_diffuse = False
        if hasattr(obj, "visible_glossy"):
            obj.visible_glossy = False
        if hasattr(obj, "visible_shadow"):
            obj.visible_shadow = False
        elif hasattr(obj, "cast_shadow"):
            obj.cast_shadow = False

        if proxy_material and hasattr(obj.data, "materials"):
            obj.data.materials.clear()
            obj.data.materials.append(proxy_material)

        hidden_count += 1

    debug_log(f"V43 hidden runtime protocol proxies for render: {hidden_count}")


def render_shots():
    SHOT_DIR.mkdir(parents=True, exist_ok=True)
    enforce_hidden_runtime_protocol_proxies()
    cameras = {
        "roofcut": v37.add_render_camera("V43_camera_roofcut_character_refined_overview", [0, 104, 0], [0, 0, 0], ortho=152),
        "entry": v37.add_render_camera("V43_camera_entry_clear_axis_context", [0, 1.72, 63.2], [0, 2.55, 22.5], lens=24),
        "forum": v37.add_render_camera("V43_camera_forum_context_after_character_refine", [7.6, 1.95, 17.0], [0, 2.52, -7.4], lens=26),
        "section": v37.add_render_camera("V43_camera_public_spine_section_context", [-9.2, 1.86, 52.0], [0.0, 2.66, 24.0], lens=24),
        "characters": v37.add_render_camera("V43_camera_characters_open_sightline_lineage_gallery", [-30.0, 1.82, -27.6], [-65.0, 2.35, -48.0], lens=24),
        "detail": v37.add_render_camera("V43_camera_characters_wallcase_hardware_detail", [-55.0, 1.82, -34.8], [-56.0, 2.55, -20.9], lens=30),
    }

    original = hide_for_roofcut(["ceiling baffles", "sealed museum roof", "ceiling system"])
    original.update(
        hide_objects_for_roofcut(
            [
                "v43_entry_arrival_sealed",
                "v43_entry_arrival_recessed",
                "v43_entry_arrival_walnut_threshold",
                "v43_spine_ceiling",
                "v43_forum_ceiling",
                "v43_regions_ceiling",
                "v43_origin_ceiling",
                "v43_craft_ceiling",
                "v43_heritage_ceiling",
                "v43_ai_ceiling",
                "v43_characters_ceiling",
                "v43_characters_roof",
                "v43_track",
                "v43_square_lantern",
            ]
        )
    )
    try:
        bpy.context.scene.camera = cameras["roofcut"]
        bpy.context.scene.render.filepath = str(SHOT_DIR / "v43-full-gallery-roofcut.png")
        bpy.ops.render.render(write_still=True)
    finally:
        restore_hide_render(original)

    for key in ("entry", "forum", "section", "characters", "detail"):
        bpy.context.scene.camera = cameras[key]
        bpy.context.scene.render.filepath = str(SHOT_DIR / f"v43-full-gallery-{key}.png")
        bpy.ops.render.render(write_still=True)


def build_scene(render=False):
    DEBUG_LOG_PATH.write_text("", encoding="utf-8")
    debug_log("V43 open V42 source blend")
    bpy.ops.wm.open_mainfile(filepath=str(SOURCE_BLEND_PATH))
    debug_log("V43 rename scene")
    v28.rename_scene_version(previous="V42", current="V43")
    debug_log("V43 keep open-hours render/readability baseline")
    v30.set_open_hours_render_settings()
    debug_log("V43 add character lineage high fidelity exhibition system")
    add_v43_character_gallery_refinement()
    enforce_hidden_runtime_protocol_proxies()
    if render:
        debug_log("V43 render shots")
        render_shots()
    debug_log("V43 build scene done")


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
    print("V43 full gallery exported")
    print(f"BLEND: {BLEND_PATH}")
    print(f"GLB: {MODEL_PATH}")
    print(f"SHOTS: {SHOT_DIR / 'v43-full-gallery-characters.png'}")


if __name__ == "__main__":
    main()
