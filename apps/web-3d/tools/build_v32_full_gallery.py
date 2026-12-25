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


ROOT = Path(__file__).resolve().parents[1]
SOURCE_BLEND_PATH = ROOT / "public" / "assets" / "blender" / "cloud-shadow-v31-full-gallery.blend"
MODEL_PATH = ROOT / "public" / "assets" / "models" / "cloud-shadow-v32-full-gallery.glb"
BLEND_PATH = ROOT / "public" / "assets" / "blender" / "cloud-shadow-v32-full-gallery.blend"
SHOT_DIR = ROOT / "qa-screenshots"

PROTECTED_PREFIXES = ("ANCHOR_", "ZONE_", "COLLISION_", "SPAWN_", "NAV_")


def create_collection(name):
    collection = bpy.data.collections.new(name)
    bpy.context.scene.collection.children.link(collection)
    return collection


def get_named_collection(fragment):
    for collection in bpy.data.collections:
        if fragment in collection.name:
            return collection
    raise KeyError(f"Missing collection containing {fragment!r}")


def material_by_tokens(*tokens, required=True):
    lowered = [token.lower() for token in tokens]
    for material in bpy.data.materials:
        name = material.name.lower()
        if all(token in name for token in lowered):
            return material
    if required:
        raise KeyError(f"Missing material for tokens: {tokens}")
    return None


def mat_principled_once(name, color, roughness=0.72, metallic=0.0, alpha=1.0, emission=None, emission_strength=0.0):
    existing = bpy.data.materials.get(name)
    if existing:
        return existing
    return base.mat_principled(name, color, roughness, metallic, alpha, emission, emission_strength)


def build_character_mats():
    return {
        "stone": material_by_tokens("warm grey stone floor"),
        "dark_stone": material_by_tokens("honed readable dark stone"),
        "ivory": material_by_tokens("warm ivory plaster wall"),
        "wall_core": material_by_tokens("honed ivory wall core"),
        "wood": material_by_tokens("smoked walnut dark wood"),
        "wood_edge": material_by_tokens("oiled warm wood edge"),
        "black": material_by_tokens("satin readable black steel"),
        "shadow_gap": material_by_tokens("black recessed architectural reveal"),
        "brass": material_by_tokens("brushed brass"),
        "glass": material_by_tokens("low iron case glass", required=False) or material_by_tokens("frosted museum glass"),
        "frosted": material_by_tokens("frosted museum glass"),
        "screen": material_by_tokens("translucent shadow screen"),
        "vellum": material_by_tokens("warm vellum curatorial panel"),
        "paper": material_by_tokens("archive warm paper and linen"),
        "label": material_by_tokens("archive paper label block"),
        "warm_light": material_by_tokens("warm integrated light strip"),
        "cyan": material_by_tokens("low cyan media glow"),
        "plum": material_by_tokens("deep plum character gallery fabric"),
        "transparent": material_by_tokens("transparent runtime proxy material"),
        "lineage_ink": mat_principled_once(
            "V32 softened ink character silhouette - procedural",
            (0.030, 0.026, 0.022, 1),
            roughness=0.82,
        ),
        "muted_plum_floor": mat_principled_once(
            "V32 muted plum woven floor runner - procedural",
            (0.25, 0.12, 0.17, 1),
            roughness=0.86,
        ),
    }


def add_box(name, pos, size, material, collection, bevel=0.0, yaw=0.0, shadow=True):
    return base.add_box(name, pos, size, material, yaw=yaw, bevel=bevel, collection=collection, shadow=shadow)


def is_protocol_object(obj):
    return obj.name.startswith(PROTECTED_PREFIXES)


def remove_old_character_vitrine_grid():
    remove_tokens = (
        "carrier_characters",
        "characters_vitrine",
        "characters_case_precision",
        "characters_central_catalog_table",
        "characters_catalog",
        "characters_low_collection_drawer",
        "characters_inner_warm_pinlight",
        "characters_shadow_puppet_silhouette_insert",
        "characters_label_block",
        "characters_secondary_shadow_joint",
        "characters_wall_row_shadow_reveal_line",
        "characters_plum_fabric_wall_horizontal_weave",
        "characters_black_steel_overhead_grid",
        "characters_archive_ceiling_rhythm",
        "characters_brass_stopping_point",
        "characters_axis",
    )
    removed = []
    for obj in list(bpy.data.objects):
        if is_protocol_object(obj):
            continue
        lower = obj.name.lower()
        if any(token in lower for token in remove_tokens):
            name = obj.name
            if v28.safe_remove_object(obj):
                removed.append(name)
    print(f"V32 removed old character vitrine grid objects: {len(removed)}", flush=True)
    return removed


def set_three_loc(obj, pos):
    obj.location = base.three_vec(pos)


def set_protocol_box(obj, center, size):
    set_three_loc(obj, center)
    obj.dimensions = base.three_dims(size)
    bpy.context.view_layer.objects.active = obj
    obj.select_set(True)
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    obj.select_set(False)


def add_collision_box(name, center, size, collection, material):
    obj = add_box(name, center, size, material, collection, bevel=0.0, shadow=False)
    obj["collisionType"] = "box"
    obj["V32Role"] = "runtimeCollisionProxyHiddenByFrontend"
    return obj


def reframe_character_protocol_nodes(mats):
    protocol = get_named_collection("runtime ANCHOR ZONE COLLISION SPAWN NAV protocol")

    # Keep all 36 legacy slot names, but move them to perimeter wall systems so backend content
    # no longer produces rows of freestanding panels in the middle of the gallery.
    anchors = [bpy.data.objects.get(f"ANCHOR_characters_vitrine_{i:03d}") for i in range(1, 37)]
    for i, obj in enumerate([a for a in anchors if a], start=1):
        if i <= 12:
            x = -75.0 + (i - 1) * 4.15
            pos = [x, 2.38, -21.72]
            yaw = math.pi
            surface = "north lineage wall"
        elif i <= 24:
            x = -75.0 + (i - 13) * 4.15
            pos = [x, 2.38, -58.72]
            yaw = 0
            surface = "south translucent shadow screen wall"
        else:
            z = -55.0 + (i - 25) * 2.72
            pos = [-79.65, 2.38, z]
            yaw = -math.pi / 2
            surface = "west archive wall"
        set_three_loc(obj, pos)
        obj.rotation_euler = (0, 0, yaw)
        obj["slotSurface"] = surface
        obj["V32Role"] = "characterLineageWallDynamicAnchor"

    old_table = bpy.data.objects.get("COLLISION_V6_obstacle_characters_table")
    if old_table:
        set_protocol_box(old_table, [-56.0, 0.76, -41.4], [9.8, 1.35, 2.55])
        old_table["V32Role"] = "characterLineageLowIslandCollisionProxy"

    add_collision_box("COLLISION_V32_characters_west_low_case", [-70.5, 0.62, -35.5], [6.2, 1.1, 2.15], protocol, mats["transparent"])
    add_collision_box("COLLISION_V32_characters_south_low_case", [-43.5, 0.62, -51.8], [7.4, 1.1, 2.2], protocol, mats["transparent"])


def add_wall_case_bay(prefix, x, z, mats, collection, *, row=1, yaw=0.0, west_wall=False):
    if west_wall:
        add_box(f"{prefix}_black_steel_vertical_mullion_l_{row:02d}", [-79.78, 2.35, z - 1.08], [0.10, 3.28, 0.12], mats["black"], collection, bevel=0.006)
        add_box(f"{prefix}_black_steel_vertical_mullion_r_{row:02d}", [-79.78, 2.35, z + 1.08], [0.10, 3.28, 0.12], mats["black"], collection, bevel=0.006)
        add_box(f"{prefix}_frosted_archive_glass_{row:02d}", [-79.70, 2.36, z], [0.055, 3.05, 1.92], mats["glass"], collection, bevel=0.008)
        add_box(f"{prefix}_warm_caption_rail_{row:02d}", [-79.58, 0.96, z], [0.045, 0.06, 1.55], mats["warm_light"], collection, bevel=0.001)
        add_box(f"{prefix}_brass_accession_pin_{row:02d}", [-79.50, 3.62, z - 0.78], [0.035, 0.11, 0.10], mats["brass"], collection, bevel=0.002)
        return

    add_box(f"{prefix}_bay_{row:02d}_black_steel_left_mullion", [x - 1.78, 2.42, z], [0.09, 3.38, 0.12], mats["black"], collection, bevel=0.006)
    add_box(f"{prefix}_bay_{row:02d}_black_steel_right_mullion", [x + 1.78, 2.42, z], [0.09, 3.38, 0.12], mats["black"], collection, bevel=0.006)
    add_box(f"{prefix}_bay_{row:02d}_frosted_content_glass", [x, 2.42, z + (0.035 if z < -40 else -0.035)], [3.08, 3.05, 0.055], mats["glass"], collection, bevel=0.008)
    add_box(f"{prefix}_bay_{row:02d}_linen_shadow_mount", [x, 2.42, z + (0.08 if z < -40 else -0.08)], [2.34, 2.28, 0.035], mats["paper"], collection, bevel=0.005)
    add_box(f"{prefix}_bay_{row:02d}_warm_caption_rail", [x, 0.92, z + (0.11 if z < -40 else -0.11)], [2.15, 0.06, 0.045], mats["warm_light"], collection, bevel=0.001)
    add_box(f"{prefix}_bay_{row:02d}_brass_lock_pin", [x + 1.36, 1.52, z + (0.13 if z < -40 else -0.13)], [0.09, 0.15, 0.035], mats["brass"], collection, bevel=0.002)


def add_shadow_puppet_flat(prefix, center, mats, collection, *, scale=1.0, yaw=0.0, index=1):
    x, y, z = center
    s = scale
    add_box(f"{prefix}_torso_shadow_{index:02d}", [x, y, z], [0.34 * s, 0.88 * s, 0.035], mats["lineage_ink"], collection, bevel=0.004, yaw=yaw)
    add_box(f"{prefix}_head_shadow_{index:02d}", [x, y + 0.62 * s, z], [0.26 * s, 0.26 * s, 0.036], mats["lineage_ink"], collection, bevel=0.012, yaw=yaw)
    add_box(f"{prefix}_left_arm_shadow_{index:02d}", [x - 0.28 * s, y + 0.16 * s, z], [0.12 * s, 0.68 * s, 0.034], mats["lineage_ink"], collection, bevel=0.004, yaw=yaw + 0.28)
    add_box(f"{prefix}_right_arm_shadow_{index:02d}", [x + 0.30 * s, y + 0.12 * s, z], [0.12 * s, 0.64 * s, 0.034], mats["lineage_ink"], collection, bevel=0.004, yaw=yaw - 0.24)
    add_box(f"{prefix}_brass_joint_eye_{index:02d}", [x - 0.12 * s, y + 0.22 * s, z + 0.012], [0.06 * s, 0.06 * s, 0.025], mats["brass"], collection, bevel=0.003, yaw=yaw)
    add_box(f"{prefix}_brass_joint_hand_{index:02d}", [x + 0.46 * s, y - 0.06 * s, z + 0.012], [0.055 * s, 0.055 * s, 0.025], mats["brass"], collection, bevel=0.003, yaw=yaw)


def add_area_light(name, pos, target, energy, size, collection):
    bpy.ops.object.light_add(type="AREA", location=base.three_loc(pos))
    obj = bpy.context.object
    obj.name = name
    obj.data.energy = energy
    obj.data.size = size
    if hasattr(obj.data, "use_shadow"):
        obj.data.use_shadow = False
    base.point_at(obj, target)
    base.link_to(collection, obj)
    return obj


def add_low_island_case(prefix, center, size, mats, collection, *, index=1):
    x, y, z = center
    w, d = size
    add_box(f"{prefix}_walnut_low_plinth_{index:02d}", [x, 0.44, z], [w, 0.72, d], mats["wood"], collection, bevel=0.045)
    add_box(f"{prefix}_black_recessed_shadow_base_{index:02d}", [x, 0.14, z], [w + 0.30, 0.20, d + 0.25], mats["shadow_gap"], collection, bevel=0.018)
    add_box(f"{prefix}_low_iron_glass_lid_{index:02d}", [x, 1.08, z], [w - 0.46, 0.42, d - 0.36], mats["glass"], collection, bevel=0.03)
    add_box(f"{prefix}_brass_case_lip_{index:02d}", [x, 1.33, z], [w - 0.22, 0.055, d - 0.18], mats["brass"], collection, bevel=0.004)
    for j, offset in enumerate([-0.28, 0.0, 0.28], start=1):
        add_shadow_puppet_flat(
            f"{prefix}_case_specimen_{index:02d}",
            [x - w * 0.24 + (j - 1) * w * 0.24, 1.40, z + offset],
            mats,
            collection,
            scale=0.36,
            yaw=0.08 * (j - 2),
            index=j,
        )


def add_character_lineage_gallery():
    remove_old_character_vitrine_grid()
    collection = create_collection("V32 character lineage gallery rebuilt exhibition system")
    mats = build_character_mats()
    reframe_character_protocol_nodes(mats)

    # Floor and movement order: calm runner plus brass lineage axis, no freestanding wall rows in the aisle.
    add_box("V32_characters_muted_plum_woven_floor_runner", [-52.0, 0.040, -41.2], [47.0, 0.038, 33.5], mats["muted_plum_floor"], collection, bevel=0.012)
    add_box("V32_characters_clear_visitor_axis_low_brass_line", [-52.0, 0.088, -39.8], [0.065, 0.020, 29.0], mats["brass"], collection, bevel=0.001)
    for i, z in enumerate([-53.5, -46.2, -38.9, -31.6, -24.3], start=1):
        add_box(f"V32_characters_clear_axis_soft_stop_tick_{i:02d}", [-52.0, 0.105, z], [1.05, 0.020, 0.060], mats["warm_light"], collection, bevel=0.001)

    # North wall: integrated genealogy vitrine band instead of a row of freestanding black boards.
    add_box("V32_characters_north_lineage_wall_ivory_backing", [-52.0, 2.62, -21.82], [50.0, 4.85, 0.30], mats["wall_core"], collection, bevel=0.018)
    add_box("V32_characters_north_lineage_wall_walnut_base_rail", [-52.0, 0.58, -21.62], [51.0, 0.70, 0.55], mats["wood"], collection, bevel=0.025)
    add_box("V32_characters_north_lineage_wall_black_top_shadow_slot", [-52.0, 4.92, -21.60], [50.5, 0.12, 0.12], mats["shadow_gap"], collection, bevel=0.004)
    add_box("V32_characters_north_lineage_wall_warm_reading_slot", [-52.0, 3.98, -21.55], [48.8, 0.045, 0.045], mats["warm_light"], collection, bevel=0.001)
    for i in range(12):
        add_wall_case_bay("V32_characters_north_lineage_case", -75.0 + i * 4.15, -21.52, mats, collection, row=i + 1)

    # South side: translucent shadow screen, carrying the second half of backend anchors as media/silhouette surfaces.
    add_box("V32_characters_south_translucent_shadow_screen_wall", [-52.0, 2.72, -58.92], [50.0, 4.35, 0.16], mats["screen"], collection, bevel=0.018)
    add_box("V32_characters_south_black_shadow_screen_top_track", [-52.0, 5.02, -58.76], [50.4, 0.14, 0.16], mats["black"], collection, bevel=0.006)
    add_box("V32_characters_south_warm_shadow_screen_floor_wash", [-52.0, 0.52, -58.62], [48.8, 0.055, 0.045], mats["warm_light"], collection, bevel=0.001)
    for i in range(12):
        x = -75.0 + i * 4.15
        add_box(f"V32_characters_south_screen_brass_family_tick_{i+1:02d}", [x, 3.95, -58.56], [0.055, 0.82, 0.035], mats["brass"], collection, bevel=0.001)
        if i % 2 == 0:
            add_shadow_puppet_flat("V32_characters_south_shadow_screen_profile", [x + 0.72, 2.35, -58.48], mats, collection, scale=0.72, yaw=0.0, index=i + 1)

    # West archive wall: dense but flat archival system, not a blocking aisle.
    add_box("V32_characters_west_archive_wall_ivory_backing", [-80.04, 2.52, -42.5], [0.32, 4.75, 33.8], mats["ivory"], collection, bevel=0.014)
    add_box("V32_characters_west_archive_wall_walnut_vertical_spine", [-79.74, 2.55, -42.5], [0.32, 4.95, 0.38], mats["wood"], collection, bevel=0.014)
    add_box("V32_characters_west_archive_wall_warm_edge_light", [-79.54, 3.28, -42.5], [0.04, 0.04, 31.8], mats["warm_light"], collection, bevel=0.001)
    for i in range(12):
        add_wall_case_bay("V32_characters_west_archive_case", -79.7, -55.0 + i * 2.72, mats, collection, row=i + 1, west_wall=True)

    # Low island cases provide real museum furniture without becoming visual barricades.
    add_low_island_case("V32_characters_lineage_island_case", [-56.0, 0.0, -41.4], [9.8, 2.55], mats, collection, index=1)
    add_low_island_case("V32_characters_west_side_low_case", [-70.5, 0.0, -35.5], [6.2, 2.15], mats, collection, index=2)
    add_low_island_case("V32_characters_south_side_low_case", [-43.5, 0.0, -51.8], [7.4, 2.2], mats, collection, index=3)

    # Entrance-oriented identity and wayfinding.
    add_box("V32_characters_entry_lineage_threshold_black_portal", [-23.0, 2.75, -27.0], [0.26, 4.55, 8.8], mats["black"], collection, bevel=0.012)
    add_box("V32_characters_entry_lineage_threshold_warm_edge", [-22.78, 3.72, -27.0], [0.045, 0.045, 7.7], mats["warm_light"], collection, bevel=0.001)
    base.add_label("V32_characters_lineage_gallery_zone_number", "04", [-24.0, 3.65, -23.9], 0.72, mats["brass"], yaw=-math.pi / 2, collection=collection)
    base.add_label("V32_characters_lineage_gallery_title", "CHARACTER LINEAGE", [-24.0, 2.78, -23.9], 0.32, mats["brass"], yaw=-math.pi / 2, collection=collection)
    base.add_label("V32_characters_lineage_gallery_subtitle", "shadow puppet roles and archetypes", [-24.0, 2.22, -23.9], 0.15, mats["label"], yaw=-math.pi / 2, collection=collection)

    # Subtle cyan is limited to media edges so the zone remains museum-like, not cyber.
    for i, x in enumerate([-69.5, -58.0, -46.5, -35.0], start=1):
        add_box(f"V32_characters_restrained_cyan_media_edge_{i:02d}", [x, 2.92, -57.96], [2.2, 0.035, 0.028], mats["cyan"], collection, bevel=0.001)

    # East side calm wall reliefs keep the gallery from reading as an empty corridor flank.
    for i, z in enumerate([-55.5, -49.5, -43.5, -37.5, -31.5], start=1):
        add_box(f"V32_characters_east_wall_low_ivory_reveal_panel_{i:02d}", [-25.68, 2.55, z], [0.055, 2.85, 3.65], mats["vellum"], collection, bevel=0.006)
        add_box(f"V32_characters_east_wall_black_vertical_datum_{i:02d}", [-25.55, 2.55, z - 1.62], [0.038, 2.55, 0.055], mats["black"], collection, bevel=0.001)
        add_box(f"V32_characters_east_wall_warm_caption_dash_{i:02d}", [-25.50, 1.08, z], [0.036, 0.052, 1.55], mats["warm_light"], collection, bevel=0.001)

    lights = get_named_collection("render-only lighting")
    for suffix, pos, target, energy, size in [
        ("lineage_wall_even_wash", [-52, 4.7, -24.8], [-52, 1.8, -22.0], 260, 12.5),
        ("south_shadow_screen_soft_wash", [-52, 4.7, -54.8], [-52, 1.8, -58.6], 230, 12.0),
        ("clear_aisle_floor_lift", [-52, 4.2, -40.5], [-52, 0.8, -40.5], 210, 13.0),
        ("east_relief_wall_lift", [-31, 4.5, -43.5], [-25.8, 1.9, -43.5], 160, 9.5),
    ]:
        add_area_light(f"V32_render_characters_{suffix}", pos, target, energy, size, lights)


def build_scene(render=False):
    print("V32 open V31 source blend", flush=True)
    bpy.ops.wm.open_mainfile(filepath=str(SOURCE_BLEND_PATH))
    print("V32 rename scene", flush=True)
    v28.rename_scene_version(previous="V31", current="V32")
    print("V32 keep open-hours render settings", flush=True)
    v30.set_open_hours_render_settings()
    v30.tune_open_hours_material_readability()
    print("V32 rebuild character lineage gallery", flush=True)
    add_character_lineage_gallery()
    if render:
        render_shots()


def hide_for_roofcut(collection_fragments):
    original = {}
    lowered_fragments = [fragment.lower() for fragment in collection_fragments]
    for collection in bpy.data.collections:
        if not any(fragment in collection.name.lower() for fragment in lowered_fragments):
            continue
        for obj in collection.objects:
            original[obj.name] = obj.hide_render
            obj.hide_render = True
    return original


def restore_hide_render(original):
    for name, hide_render in original.items():
        obj = bpy.data.objects.get(name)
        if obj:
            obj.hide_render = hide_render


def render_shots():
    SHOT_DIR.mkdir(parents=True, exist_ok=True)
    cameras = {
        "roofcut": base.add_render_camera("V32_camera_roofcut_character_lineage_overview", [0, 104, 0], [0, 0, 0], ortho=152),
        "entry": base.add_render_camera("V32_camera_entry_character_lineage_context", [0, 1.72, 63.2], [0, 2.85, 23], lens=24),
        "forum": base.add_render_camera("V32_camera_forum_character_lineage_context", [7.6, 1.95, 17.0], [0, 2.35, -7.4], lens=26),
        "characters": base.add_render_camera("V32_camera_characters_lineage_gallery_section", [-78, 1.9, -31], [-40, 2.4, -40], lens=22),
        "characters_alt": base.add_render_camera("V32_camera_characters_lineage_clear_aisle", [-30, 1.82, -27.6], [-65, 2.35, -48.0], lens=24),
    }

    original = hide_for_roofcut(["ceiling baffles", "sealed museum roof", "ceiling system"])
    try:
        bpy.context.scene.camera = cameras["roofcut"]
        bpy.context.scene.render.filepath = str(SHOT_DIR / "v32-full-gallery-roofcut.png")
        bpy.ops.render.render(write_still=True)
    finally:
        restore_hide_render(original)

    for key in ("entry", "forum", "characters", "characters_alt"):
        bpy.context.scene.camera = cameras[key]
        suffix = "characters-clear-aisle" if key == "characters_alt" else key
        bpy.context.scene.render.filepath = str(SHOT_DIR / f"v32-full-gallery-{suffix}.png")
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
    print("V32 full gallery exported")
    print(f"BLEND: {BLEND_PATH}")
    print(f"GLB: {MODEL_PATH}")
    print(f"SHOTS: {SHOT_DIR / 'v32-full-gallery-characters.png'}")


if __name__ == "__main__":
    main()
