import math
import shutil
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
import build_v45_full_gallery as v45
import build_v46_full_gallery as v46


ROOT = Path(__file__).resolve().parents[1]
SOURCE_BLEND_PATH = ROOT / "public" / "assets" / "blender" / "cloud-shadow-v46-full-gallery.blend"
MODEL_PATH = ROOT / "public" / "assets" / "models" / "cloud-shadow-v47-full-gallery.glb"
BLEND_PATH = ROOT / "public" / "assets" / "blender" / "cloud-shadow-v47-full-gallery.blend"
SHOT_DIR = ROOT / "qa-screenshots"
DEBUG_LOG_PATH = SHOT_DIR / "v47-build-debug.log"
TEXTURE_ROOT = ROOT / "public" / "assets" / "textures" / "gallery" / "v33" / "polyhaven"
V47_ASSET_DIR = ROOT / "public" / "assets" / "textures" / "gallery" / "v47"
V47_ASSET_RECORD = V47_ASSET_DIR / "EXTERNAL_ASSETS.md"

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
    return v45.mat_once(name, color, roughness, metallic, alpha, emission, emission_strength)


def material_by_tokens(*tokens, required=True):
    return v45.material_by_tokens(*tokens, required=required)


def add_box(name, pos, size, material, collection, bevel=0.0, yaw=0.0, shadow=True):
    return v45.add_box(name, pos, size, material, collection, bevel=bevel, yaw=yaw, shadow=shadow)


def add_cylinder(name, pos, radius, height, material, vertices=48, bevel=0.0, collection=None):
    return v45.add_cylinder(name, pos, radius, height, material, vertices=vertices, bevel=bevel, collection=collection)


def add_label(name, text, pos, size, material, yaw=0.0, collection=None, align="CENTER"):
    return v45.add_label(name, text, pos, size, material, yaw=yaw, collection=collection, align=align)


def add_area_light(name, pos, target, energy, size, collection):
    return v45.add_area_light(name, pos, target, energy, size, collection)


def assign(obj, material):
    if hasattr(obj.data, "materials"):
        obj.data.materials.clear()
        obj.data.materials.append(material)
    return obj


def safe_remove_object(obj):
    if obj.name.startswith(PROTECTED_PREFIXES):
        return False
    data = getattr(obj, "data", None)
    bpy.data.objects.remove(obj, do_unlink=True)
    if data and getattr(data, "users", 0) == 0:
        for bucket in (bpy.data.meshes, bpy.data.curves, bpy.data.lights, bpy.data.cameras):
            try:
                if data.name in bucket:
                    bucket.remove(data)
                    break
            except TypeError:
                pass
    return True


def three_position(obj):
    return [obj.location.x, obj.location.z, -obj.location.y]


def set_three_position(obj, pos):
    obj.location = base.three_loc(pos)


def load_texture(asset_id, suffix):
    path = TEXTURE_ROOT / asset_id / "textures" / f"{asset_id}_{suffix}_1k.jpg"
    if not path.exists():
        raise FileNotFoundError(path)
    image = bpy.data.images.load(str(path), check_existing=True)
    if suffix != "diff":
        image.colorspace_settings.name = "Non-Color"
    return image


def create_polyhaven_material(name, asset_id, color, *, use_diffuse=False, normal_strength=0.12, roughness=0.78, metallic=0.0):
    existing = bpy.data.materials.get(name)
    if existing:
        return existing

    material = bpy.data.materials.new(name)
    material.use_nodes = True
    material.diffuse_color = color
    material["assetSource"] = "Poly Haven"
    material["assetId"] = asset_id
    material["assetLicense"] = "CC0"
    material["assetUse"] = "V47 high fidelity material layer, no exhibit content baked"

    nodes = material.node_tree.nodes
    links = material.node_tree.links
    principled = nodes.get("Principled BSDF")
    if not principled:
        return material

    if "Base Color" in principled.inputs:
        principled.inputs["Base Color"].default_value = color
    if "Roughness" in principled.inputs:
        principled.inputs["Roughness"].default_value = roughness
    if "Metallic" in principled.inputs:
        principled.inputs["Metallic"].default_value = metallic

    if use_diffuse:
        diff = nodes.new("ShaderNodeTexImage")
        diff.name = f"{asset_id}_diff_1k"
        diff.image = load_texture(asset_id, "diff")
        diff.extension = "REPEAT"
        links.new(diff.outputs["Color"], principled.inputs["Base Color"])

    normal_tex = nodes.new("ShaderNodeTexImage")
    normal_tex.name = f"{asset_id}_nor_gl_1k"
    normal_tex.image = load_texture(asset_id, "nor_gl")
    normal_tex.extension = "REPEAT"
    normal = nodes.new("ShaderNodeNormalMap")
    normal.inputs["Strength"].default_value = normal_strength
    links.new(normal_tex.outputs["Color"], normal.inputs["Color"])
    links.new(normal.outputs["Normal"], principled.inputs["Normal"])

    arm = nodes.new("ShaderNodeTexImage")
    arm.name = f"{asset_id}_arm_1k"
    arm.image = load_texture(asset_id, "arm")
    arm.extension = "REPEAT"
    sep = nodes.new("ShaderNodeSeparateColor")
    links.new(arm.outputs["Color"], sep.inputs["Color"])
    if "Green" in sep.outputs and "Roughness" in principled.inputs:
        links.new(sep.outputs["Green"], principled.inputs["Roughness"])
    if "Blue" in sep.outputs and "Metallic" in principled.inputs:
        links.new(sep.outputs["Blue"], principled.inputs["Metallic"])

    return material


def build_v47_mats():
    mats = v45.build_v45_mats()
    mats.update(
        {
            "stone_pbr": create_polyhaven_material(
                "V47 PolyHaven grey_tiles honed large-format gallery stone - CC0 PBR",
                "grey_tiles",
                (0.62, 0.60, 0.54, 1),
                normal_strength=0.10,
                roughness=0.84,
            ),
            "plaster_pbr": create_polyhaven_material(
                "V47 PolyHaven plastered_wall_04 tall warm ivory plaster - CC0 PBR",
                "plastered_wall_04",
                (0.92, 0.88, 0.78, 1),
                normal_strength=0.10,
                roughness=0.88,
            ),
            "wood_pbr": create_polyhaven_material(
                "V47 PolyHaven wood_floor deep walnut architectural grain - CC0 PBR",
                "wood_floor",
                (0.28, 0.16, 0.09, 1),
                normal_strength=0.18,
                roughness=0.60,
            ),
            "marble_pbr": create_polyhaven_material(
                "V47 PolyHaven marble_01 honed pale stone threshold - CC0 PBR",
                "marble_01",
                (0.76, 0.72, 0.64, 1),
                use_diffuse=True,
                normal_strength=0.08,
                roughness=0.66,
            ),
            "ceiling_high": mat_once("V47 high sealed warm graphite acoustic roof plane", (0.052, 0.047, 0.039, 1), roughness=0.90),
            "ceiling_recess": mat_once("V47 raised graphite service coffer panels", (0.155, 0.142, 0.116, 1), roughness=0.84),
            "black": material_by_tokens("satin readable black steel", required=False) or mats["black"],
            "shadow": material_by_tokens("black recessed architectural reveal", required=False) or mats["shadow"],
            "brass": material_by_tokens("brushed brass", required=False) or mats["brass"],
            "glass": material_by_tokens("low iron case glass", required=False) or material_by_tokens("frosted museum glass", required=False) or mats["glass"],
            "screen": material_by_tokens("translucent shadow screen", required=False) or mats["screen"],
            "paper": material_by_tokens("archive warm paper", required=False) or mats["paper"],
            "label": material_by_tokens("warm etched label", required=False) or mats["label"],
            "route_brass": mat_once("V47 low contrast muted brass circulation inlay", (0.32, 0.24, 0.13, 1), roughness=0.86, metallic=0.18),
            "route_cyan": mat_once(
                "V47 restrained cyan digital route edge",
                (0.06, 0.42, 0.48, 0.30),
                roughness=0.36,
                alpha=0.30,
                emission=(0.04, 0.34, 0.40, 1),
                emission_strength=0.36,
            ),
            "soft_wash": mat_once(
                "V47 tall hall soft ivory wall wash",
                (1.0, 0.88, 0.65, 0.44),
                roughness=0.42,
                alpha=0.44,
                emission=(1.0, 0.72, 0.42, 1),
                emission_strength=1.35,
            ),
            "lantern": mat_once(
                "V47 raised square lantern warm frosted diffuser",
                (0.90, 0.78, 0.55, 0.42),
                roughness=0.58,
                alpha=0.42,
                emission=(0.95, 0.58, 0.28, 1),
                emission_strength=0.72,
            ),
            "frosted": mat_once("V47 quiet frosted glass route veil", (0.86, 0.94, 0.90, 0.28), roughness=0.22, alpha=0.28),
            "leather": mat_once("V47 muted saddle leather theater pad", (0.34, 0.19, 0.11, 1), roughness=0.66),
            "transparent_proxy": mat_once("V47 transparent runtime proxy material", (0.0, 0.0, 0.0, 0.0), roughness=1.0, alpha=0.0),
        }
    )
    return mats


def tune_v47_readability(mats):
    scene = bpy.context.scene
    scene.view_settings.exposure = 1.06
    scene.view_settings.gamma = 1.0
    if scene.world:
        scene.world.color = (0.180, 0.160, 0.126)

    v37.set_principled(mats["stone_pbr"], base_color=(0.64, 0.62, 0.56, 1), roughness=0.84)
    v37.set_principled(mats["plaster_pbr"], base_color=(0.94, 0.90, 0.80, 1), roughness=0.88)
    v37.set_principled(mats["wood_pbr"], base_color=(0.30, 0.18, 0.10, 1), roughness=0.62)
    v37.set_principled(mats["marble_pbr"], base_color=(0.78, 0.74, 0.66, 1), roughness=0.66)
    v37.set_principled(mats["glass"], base_color=(0.92, 0.98, 0.92, 0.24), alpha=0.24, roughness=0.16)
    v37.set_principled(mats["screen"], base_color=(1.0, 0.94, 0.78, 0.52), alpha=0.52, emission_strength=0.58)


def assign_v47_pbr_materials(mats):
    changed = 0
    for obj in bpy.data.objects:
        if obj.name.startswith(PROTECTED_PREFIXES) or obj.type != "MESH":
            continue
        lower = obj.name.lower()
        material = None

        if any(token in lower for token in ("floor", "runway", "threshold", "stone", "slab", "paving")):
            material = mats["stone_pbr"]
        if any(token in lower for token in ("marble", "honed", "work_surface", "ledge", "sill")):
            material = mats["marble_pbr"]
        if any(token in lower for token in ("plaster", "ivory", "wall", "panel", "cheek", "backing", "plane")):
            material = mats["plaster_pbr"]
        if any(token in lower for token in ("wood", "walnut", "lattice", "baffle", "drawer", "cabinet", "bench", "seat")):
            material = mats["wood_pbr"]
        if "black" in lower or "steel" in lower or "shadow" in lower:
            material = mats["black"] if "steel" in lower else mats["shadow"]
        if "brass" in lower:
            material = mats["brass"]
        if any(token in lower for token in ("axis", "route", "guide", "inlay", "floor_line", "floor_cross", "datum", "locator_pin")):
            material = mats["route_brass"]
        if "glass" in lower or "frosted" in lower:
            material = mats["glass"]
        if "dynamic" in lower or "screen" in lower or "runtime" in lower:
            material = mats["screen"]
        if "ceiling" in lower or "roof" in lower or "lid" in lower or "soffit" in lower:
            material = mats["ceiling_high"]

        if material:
            assign(obj, material)
            changed += 1
    debug_log(f"V47 reassigned high fidelity PBR/material layer: {changed}")


def raise_existing_overhead_system():
    moved = 0
    tokens = (
        "ceiling",
        "roof",
        "lid",
        "soffit",
        "baffle",
        "lantern",
        "track",
        "pinspot",
        "sprinkler",
        "cove",
        "graze",
        "slot",
        "service",
        "overhead",
        "light",
    )
    for obj in bpy.data.objects:
        if obj.name.startswith(PROTECTED_PREFIXES):
            continue
        if obj.type not in {"MESH", "LIGHT"}:
            continue
        lower = obj.name.lower()
        pos = three_position(obj)
        y = pos[1]
        if y <= 4.45 or not any(token in lower for token in tokens):
            continue
        if "wall" in lower and not any(token in lower for token in ("cove", "wash", "slot", "top_shadow", "ceiling", "roof")):
            continue

        if y < 5.45:
            delta = 1.28
        elif y < 6.35:
            delta = 1.12
        elif y < 7.10:
            delta = 0.66
        elif y < 7.65:
            delta = 0.32
        else:
            delta = 0.0
        if delta <= 0:
            continue
        pos[1] += delta
        set_three_position(obj, pos)
        moved += 1
    debug_log(f"V47 raised existing visible overhead/lighting system: {moved}")


def update_zone_heights_for_taller_hall():
    updated = 0
    for obj in bpy.data.objects:
        if not obj.name.startswith("ZONE_"):
            continue
        pos = three_position(obj)
        pos[1] = 3.70
        set_three_position(obj, pos)
        obj.dimensions = base.three_dims([obj.dimensions.x, 7.40, obj.dimensions.y])
        obj["V47Role"] = "runtimeZoneProxyTallHall"
        updated += 1
    debug_log(f"V47 updated zone proxy heights: {updated}")


def remove_crowded_forum_seating():
    removed = []
    for obj in list(bpy.data.objects):
        if obj.name.startswith(PROTECTED_PREFIXES) or obj.type != "MESH":
            continue
        lower = obj.name.lower()
        if "v47_forum_row_" in lower or "v47_forum_sidecrescent" in lower:
            removed.append(obj.name)
            safe_remove_object(obj)
    debug_log(f"V47 removed forum seating crowding entry exit: {len(removed)}")


def add_collision_box(name, pos, size, mats, collection):
    obj = add_box(name, pos, size, mats["transparent_proxy"], collection, bevel=0.0, shadow=False)
    obj.hide_render = True
    obj.hide_viewport = False
    obj["collisionType"] = "box"
    obj["runtimeRole"] = "protocolProxyHiddenByFrontend"
    obj["renderVisibility"] = "hiddenInBlenderPreviewAndRuntime"
    obj["V47Role"] = "runtimeCollisionProxyHiddenByFrontend"
    if hasattr(obj, "visible_camera"):
        obj.visible_camera = False
    if hasattr(obj, "visible_shadow"):
        obj.visible_shadow = False
    return obj


def add_taller_architecture_shell(mats, collection):
    add_box("V47_global_high_continuous_interior_roof_plane", [0, 7.82, 0], [214.0, 0.22, 166.0], mats["ceiling_high"], collection, bevel=0.010)
    add_box("V47_global_high_recessed_warm_graphite_service_field", [0, 7.55, 0], [196.0, 0.060, 148.0], mats["ceiling_recess"], collection, bevel=0.004)
    for side, x in (("west", -105.0), ("east", 105.0)):
        add_box(f"V47_global_{side}_tall_black_roof_edge_fascia", [x, 6.72, 0], [0.34, 1.76, 160.0], mats["shadow"], collection, bevel=0.006)
    for side, z in (("north", -81.0), ("south", 81.0)):
        add_box(f"V47_global_{side}_tall_black_roof_edge_fascia", [0, 6.72, z], [210.0, 1.76, 0.34], mats["shadow"], collection, bevel=0.006)

    high_wall_specs = [
        ("entry_west", -13.85, 36.5, 65.0),
        ("entry_east", 13.85, 36.5, 65.0),
        ("spine_west", -10.86, 31.5, 52.0),
        ("spine_east", 10.86, 31.5, 52.0),
    ]
    for name, x, z, depth in high_wall_specs:
        add_box(f"V47_{name}_tall_ivory_plaster_upper_wall_plane", [x, 5.92, z], [0.46, 2.70, depth], mats["plaster_pbr"], collection, bevel=0.010)
        add_box(f"V47_{name}_continuous_black_high_shadow_reveal", [x * 0.994, 4.62, z], [0.060, 0.080, depth - 1.2], mats["shadow"], collection, bevel=0.001)
        add_box(f"V47_{name}_soft_upper_wall_wash_lens", [x * 0.988, 5.35, z], [0.035, 0.050, depth - 4.0], mats["soft_wash"], collection, bevel=0.001, shadow=False)

    for side, x in (("west", -12.92), ("east", 12.92)):
        for i, z in enumerate([60.0, 53.2, 46.4, 39.6, 32.8, 26.0, 19.2, 12.4], start=1):
            add_box(f"V47_entry_{side}_tall_walnut_rhythm_slender_fin_{i:02d}", [x, 5.72, z], [0.16, 2.28, 0.14], mats["wood_pbr"], collection, bevel=0.004)

    for z in [58.0, 50.0, 42.0, 34.0, 26.0, 18.0, 10.0]:
        add_box(f"V47_spine_high_square_lantern_diffuser_{int(z):02d}", [0, 6.66, z], [0.86, 0.58, 0.86], mats["lantern"], collection, bevel=0.030, shadow=False)
        add_box(f"V47_spine_high_square_lantern_black_cap_{int(z):02d}", [0, 7.02, z], [1.00, 0.12, 1.00], mats["black"], collection, bevel=0.006)
        add_box(f"V47_spine_high_square_lantern_brass_drop_pin_{int(z):02d}", [0, 7.30, z], [0.060, 0.46, 0.060], mats["brass"], collection, bevel=0.001)

    add_box("V47_forum_tall_back_wall_upper_plaster_completion", [0, 5.82, -11.46], [34.0, 2.82, 0.42], mats["plaster_pbr"], collection, bevel=0.012)
    add_box("V47_forum_tall_back_wall_black_high_reveal", [0, 7.12, -11.24], [32.0, 0.10, 0.060], mats["shadow"], collection, bevel=0.001)
    for side, x in (("west", -17.08), ("east", 17.08)):
        add_box(f"V47_forum_{side}_tall_acoustic_side_wall_completion", [x, 5.72, 0.6], [0.46, 2.90, 19.8], mats["wood_pbr"], collection, bevel=0.014)
        add_box(f"V47_forum_{side}_high_black_shadow_reveal", [x * 0.992, 7.12, 0.6], [0.055, 0.10, 18.0], mats["shadow"], collection, bevel=0.001)


def add_forum_breathing_room(mats, collection):
    remove_crowded_forum_seating()

    nav = bpy.data.objects.get("NAV_forum")
    if nav:
        set_three_position(nav, [0, 1.62, 15.8])
        nav["yaw"] = 0
        nav["V47Role"] = "runtimeNavigationPointOpenForumForecourt"

    add_box("V47_forum_entry_forecourt_clear_honed_stone_buffer", [0, 0.188, 11.4], [15.4, 0.018, 15.8], mats["marble_pbr"], collection, bevel=0.006, shadow=False)
    add_box("V47_forum_forecourt_entry_threshold_quiet_brass_line", [0, 0.222, 17.2], [14.6, 0.018, 0.046], mats["route_brass"], collection, bevel=0.001, shadow=False)
    add_box("V47_forum_forecourt_theater_threshold_quiet_brass_line", [0, 0.222, 5.0], [12.2, 0.018, 0.046], mats["route_brass"], collection, bevel=0.001, shadow=False)
    for x, side in [(-5.15, "west"), (5.15, "east")]:
        add_box(f"V47_forum_forecourt_{side}_floor_edge_shadow_joint", [x, 0.216, 11.4], [0.040, 0.018, 13.6], mats["shadow"], collection, bevel=0.001, shadow=False)

    seat_specs = [
        ("west", -9.1, -1.4, -0.18),
        ("west", -11.8, 1.1, -0.32),
        ("west", -12.7, 3.8, -0.45),
        ("east", 9.1, -1.4, 0.18),
        ("east", 11.8, 1.1, 0.32),
        ("east", 12.7, 3.8, 0.45),
    ]
    for i, (side, x, z, yaw) in enumerate(seat_specs, start=1):
        prefix = f"V47_forum_setback_{side}_crescent_seat_{i:02d}"
        add_box(f"{prefix}_black_recessed_base", [x, 0.37, z], [3.05, 0.24, 0.96], mats["shadow"], collection, bevel=0.012, yaw=yaw)
        add_box(f"{prefix}_deep_walnut_body", [x, 0.68, z], [3.18, 0.42, 1.08], mats["wood_pbr"], collection, bevel=0.030, yaw=yaw)
        add_box(f"{prefix}_muted_leather_pad", [x, 0.93, z - 0.03], [2.78, 0.075, 0.72], mats["leather"], collection, bevel=0.018, yaw=yaw)
        add_box(f"{prefix}_slim_backrest", [x, 1.18, z - 0.44], [2.84, 0.52, 0.078], mats["wood_pbr"], collection, bevel=0.018, yaw=yaw)
        add_box(f"{prefix}_front_brass_nosing", [x, 0.92, z + 0.52], [2.40, 0.030, 0.040], mats["route_brass"], collection, bevel=0.001, yaw=yaw, shadow=False)

    add_collision_box("COLLISION_V47_forum_setback_west_seating_proxy", [-11.2, 0.78, 1.2], [6.8, 1.56, 6.6], mats, collection)
    add_collision_box("COLLISION_V47_forum_setback_east_seating_proxy", [11.2, 0.78, 1.2], [6.8, 1.56, 6.6], mats, collection)

    add_box("V47_forum_entry_exit_left_tall_shadow_pylon", [-8.0, 3.84, 15.8], [0.36, 6.20, 0.54], mats["black"], collection, bevel=0.014)
    add_box("V47_forum_entry_exit_right_tall_shadow_pylon", [8.0, 3.84, 15.8], [0.36, 6.20, 0.54], mats["black"], collection, bevel=0.014)
    add_box("V47_forum_entry_exit_walnut_upper_bridge", [0, 6.70, 15.8], [16.6, 0.36, 0.56], mats["wood_pbr"], collection, bevel=0.016)
    add_label("V47_forum_entry_overhead_shadow_theater_label", "SHADOW THEATER", [0, 5.95, 16.02], 0.23, mats["label"], yaw=0, collection=collection)


def add_branch_floor_line(name, start, end, material, mats, collection, width=0.060):
    sx, sz = start
    ex, ez = end
    cx = (sx + ex) * 0.5
    cz = (sz + ez) * 0.5
    dx = ex - sx
    dz = ez - sz
    length = math.sqrt(dx * dx + dz * dz)
    yaw = math.atan2(dx, dz)
    add_box(name, [cx, 0.246, cz], [width, 0.018, length], material, collection, bevel=0.001, yaw=yaw, shadow=False)
    add_box(f"{name}_black_recess_shadow", [cx, 0.232, cz], [width + 0.060, 0.012, length + 0.18], mats["shadow"], collection, bevel=0.001, yaw=yaw, shadow=False)


def add_wayfinding_portal(prefix, label, pos, orientation, mats, collection, number):
    x, z = pos
    if orientation == "eastwest":
        yaw = math.pi / 2 if x < 0 else -math.pi / 2
        add_box(f"{prefix}_left_black_steel_tall_jamb", [x, 3.35, z - 4.2], [0.32, 5.78, 0.46], mats["black"], collection, bevel=0.010)
        add_box(f"{prefix}_right_black_steel_tall_jamb", [x, 3.35, z + 4.2], [0.32, 5.78, 0.46], mats["black"], collection, bevel=0.010)
        add_box(f"{prefix}_raised_walnut_lintel", [x, 6.32, z], [0.44, 0.34, 8.9], mats["wood_pbr"], collection, bevel=0.014)
        add_box(f"{prefix}_frosted_runtime_direction_panel", [x * 0.996, 3.65, z], [0.050, 1.38, 4.9], mats["frosted"], collection, bevel=0.006, shadow=False)
        add_label(f"{prefix}_zone_number_{number:02d}", f"{number:02d}", [x * 0.992, 4.35, z + 2.25], 0.38, mats["brass"], yaw=yaw, collection=collection)
        add_label(f"{prefix}_zone_label", label, [x * 0.992, 3.18, z], 0.19, mats["label"], yaw=yaw, collection=collection)
    else:
        add_box(f"{prefix}_west_black_steel_tall_jamb", [x - 4.2, 3.35, z], [0.46, 5.78, 0.32], mats["black"], collection, bevel=0.010)
        add_box(f"{prefix}_east_black_steel_tall_jamb", [x + 4.2, 3.35, z], [0.46, 5.78, 0.32], mats["black"], collection, bevel=0.010)
        add_box(f"{prefix}_raised_walnut_lintel", [x, 6.32, z], [8.9, 0.34, 0.44], mats["wood_pbr"], collection, bevel=0.014)
        add_box(f"{prefix}_frosted_runtime_direction_panel", [x, 3.65, z], [4.9, 1.38, 0.050], mats["frosted"], collection, bevel=0.006, shadow=False)
        add_label(f"{prefix}_zone_number_{number:02d}", f"{number:02d}", [x - 2.25, 4.35, z], 0.38, mats["brass"], yaw=0, collection=collection)
        add_label(f"{prefix}_zone_label", label, [x, 3.18, z], 0.19, mats["label"], yaw=0, collection=collection)


def add_circulation_wayfinding(mats, collection):
    add_box("V47_spine_main_route_wide_honed_stone_calm_runner", [0, 0.205, 28.8], [6.80, 0.018, 67.8], mats["marble_pbr"], collection, bevel=0.004, shadow=False)
    add_box("V47_spine_main_route_center_muted_brass_inlay", [0, 0.246, 28.8], [0.060, 0.018, 66.4], mats["route_brass"], collection, bevel=0.001, shadow=False)
    for i, z in enumerate([56.0, 48.0, 40.0, 32.0, 24.0, 16.0, 8.0, -8.0, -20.0, -28.0], start=1):
        add_box(f"V47_spine_route_floor_cross_datum_{i:02d}", [0, 0.250, z], [5.8, 0.016, 0.045], mats["route_brass"], collection, bevel=0.001, shadow=False)

    branches = [
        ("origin", (-0.2, 43.5), (-21.0, 43.5), mats["route_brass"]),
        ("craft", (0.2, 43.5), (24.0, 43.5), mats["route_brass"]),
        ("regions", (0.2, 8.0), (27.0, 8.0), mats["route_brass"]),
        ("characters", (-0.2, -25.4), (-18.0, -25.4), mats["route_brass"]),
        ("heritage", (0.0, -22.0), (0.4, -28.4), mats["route_brass"]),
        ("ai_lab", (0.4, -28.4), (33.6, -28.4), mats["route_cyan"]),
    ]
    for branch, start, end, material in branches:
        add_branch_floor_line(f"V47_wayfinding_branch_route_{branch}", start, end, material, mats, collection)

    add_wayfinding_portal("V47_origin_threshold_spine_portal", "ORIGIN", (-21.25, 43.5), "eastwest", mats, collection, 1)
    add_wayfinding_portal("V47_craft_threshold_spine_portal", "CRAFT", (24.15, 43.5), "eastwest", mats, collection, 3)
    add_wayfinding_portal("V47_regions_threshold_spine_portal", "REGIONS", (27.20, 8.0), "eastwest", mats, collection, 2)
    add_wayfinding_portal("V47_characters_threshold_spine_portal", "CHARACTERS", (-18.30, -25.4), "eastwest", mats, collection, 4)
    add_wayfinding_portal("V47_heritage_threshold_spine_portal", "HERITAGE", (0.4, -28.4), "northsouth", mats, collection, 5)
    add_wayfinding_portal("V47_ai_lab_threshold_spine_portal", "AI LAB", (33.6, -28.4), "eastwest", mats, collection, 6)

    overhead_nodes = [
        ("north_pair", 44.0, "ORIGIN  |  CRAFT"),
        ("map_pair", 24.0, "REGIONS"),
        ("south_pair", -26.4, "CHARACTERS  |  HERITAGE  |  AI LAB"),
    ]
    for suffix, z, text in overhead_nodes:
        add_box(f"V47_spine_overhead_direction_blade_{suffix}_black_frame", [0, 5.62, z], [7.8, 0.22, 0.12], mats["black"], collection, bevel=0.006)
        add_box(f"V47_spine_overhead_direction_blade_{suffix}_frosted_face", [0, 5.36, z + 0.02], [7.0, 0.62, 0.046], mats["frosted"], collection, bevel=0.004, shadow=False)
        add_label(f"V47_spine_overhead_direction_label_{suffix}", text, [0, 5.34, z + 0.08], 0.145, mats["label"], yaw=0, collection=collection)


def add_wall_harmony_masks(mats, collection):
    for side, x in (("west", -15.74), ("east", 15.74)):
        add_box(f"V47_entry_corridor_exit_{side}_soft_plaster_return_mask", [x, 3.65, 17.0], [0.62, 6.10, 6.6], mats["plaster_pbr"], collection, bevel=0.018)
        add_box(f"V47_entry_corridor_exit_{side}_black_shadow_reveal_line", [x * 0.992, 3.68, 13.8], [0.048, 5.36, 0.070], mats["shadow"], collection, bevel=0.001)

    masks = [
        ("origin_outer_wall_end", -21.0, 3.55, 24.0, 0.48, 6.2, 18.0),
        ("regions_entry_outer_wall_end", 25.8, 3.55, 16.0, 0.48, 6.2, 10.8),
        ("craft_entry_outer_wall_end", 24.2, 3.55, 39.4, 0.48, 6.2, 11.6),
        ("south_cross_gallery_threshold", 0.0, 3.55, -22.0, 12.8, 6.2, 0.46),
    ]
    for name, x, y, z, sx, sy, sz in masks:
        add_box(f"V47_wall_harmony_{name}_warm_plaster_unifying_return", [x, y, z], [sx, sy, sz], mats["plaster_pbr"], collection, bevel=0.016)
        if sx > sz:
            add_box(f"V47_wall_harmony_{name}_black_top_shadow_reveal", [x, y + sy * 0.48, z], [sx - 0.7, 0.06, 0.050], mats["shadow"], collection, bevel=0.001)
        else:
            add_box(f"V47_wall_harmony_{name}_black_top_shadow_reveal", [x, y + sy * 0.48, z], [0.050, 0.06, sz - 0.7], mats["shadow"], collection, bevel=0.001)

    for i, z in enumerate([53.0, 45.0, 37.0, 29.0, 21.0, 13.0], start=1):
        add_box(f"V47_spine_floor_large_stone_slab_hairline_joint_{i:02d}", [0, 0.266, z], [8.9, 0.012, 0.018], mats["shadow"], collection, bevel=0.001, shadow=False)
        add_box(f"V47_spine_floor_brass_slab_locator_pin_{i:02d}_w", [-4.55, 0.282, z], [0.32, 0.014, 0.030], mats["route_brass"], collection, bevel=0.001, shadow=False)
        add_box(f"V47_spine_floor_brass_slab_locator_pin_{i:02d}_e", [4.55, 0.282, z], [0.32, 0.014, 0.030], mats["route_brass"], collection, bevel=0.001, shadow=False)


def add_v47_light_balance(mats):
    lights = v42.v34.get_named_collection("render-only lighting")
    light_specs = [
        ("v47_tall_entry_spine_even_high_fill", [0, 7.25, 45.0], [0, 1.2, 36.0], 780, 22.0),
        ("v47_forum_open_forecourt_soft_fill", [0, 6.9, 13.0], [0, 1.0, 10.5], 520, 14.0),
        ("v47_forum_stage_warm_screen_readability", [0, 6.6, 0.0], [0, 2.6, -10.8], 620, 15.0),
        ("v47_origin_craft_threshold_wayfinding_fill", [0, 6.8, 43.5], [2.0, 1.1, 43.5], 520, 16.0),
        ("v47_south_gallery_threshold_wayfinding_fill", [8.0, 6.9, -25.0], [2.0, 1.1, -27.0], 500, 16.0),
    ]
    for suffix, pos, target, energy, size in light_specs:
        add_area_light(f"V47_render_{suffix}", pos, target, energy, size, lights)


def write_external_asset_record():
    V47_ASSET_DIR.mkdir(parents=True, exist_ok=True)
    if (ROOT / "public" / "assets" / "textures" / "gallery" / "v33" / "polyhaven").exists():
        target_polyhaven = V47_ASSET_DIR / "polyhaven"
        if not target_polyhaven.exists():
            shutil.copytree(ROOT / "public" / "assets" / "textures" / "gallery" / "v33" / "polyhaven", target_polyhaven)

    V47_ASSET_RECORD.write_text(
        """# Cloud Shadow Gallery V47 External Assets

Accessed: 2026-06-13

V47 reuses controlled Poly Haven CC0 PBR material maps already downloaded for the Cloud Shadow gallery. No complete museum/gallery model was imported, and no fixed exhibit images, video frames, or long text content are baked into the GLB. The assets are used only for surface material fidelity: stone, plaster, wood, and honed accent stone.

## License Evidence

Poly Haven license page: https://polyhaven.com/license

The existing project asset record for V33 documents Poly Haven assets as CC0 and usable for commercial work without attribution. V47 keeps the same license chain and local asset folders.

## Assets

| Asset | Source | Local files | License | V47 use |
| --- | --- | --- | --- | --- |
| wood_floor | https://polyhaven.com/a/wood_floor | `polyhaven/wood_floor` | CC0 | Deep walnut architectural grain for grilles, baffles, portals, theater seating, and wood trim. |
| grey_tiles | https://polyhaven.com/a/grey_tiles | `polyhaven/grey_tiles` | CC0 | Large-format gallery stone floor and circulation surfaces. |
| plastered_wall_04 | https://polyhaven.com/a/plastered_wall_04 | `polyhaven/plastered_wall_04` | CC0 | Tall ivory plaster wall planes and wall harmony masks. |
| marble_01 | https://polyhaven.com/a/marble_01 | `polyhaven/marble_01` | CC0 | Honed threshold and forecourt accent stone. |

## Downloaded Maps

Each material keeps the 1k GLTF descriptor plus the 1k `diff`, `nor_gl`, and `arm` JPG maps from the existing project material archive. These maps are surface textures only and are safe to embed in the GLB.
""",
        encoding="utf-8",
    )
    debug_log(f"V47 wrote external asset record: {V47_ASSET_RECORD}")


def add_v47_spatial_order_layer():
    mats = build_v47_mats()
    tune_v47_readability(mats)
    raise_existing_overhead_system()
    update_zone_heights_for_taller_hall()
    assign_v47_pbr_materials(mats)

    collection = create_collection("V47 taller spatial order circulation and material fidelity")
    add_taller_architecture_shell(mats, collection)
    add_forum_breathing_room(mats, collection)
    add_circulation_wayfinding(mats, collection)
    add_wall_harmony_masks(mats, collection)
    add_v47_light_balance(mats)
    write_external_asset_record()


def enforce_hidden_runtime_protocol_proxies():
    v45.enforce_hidden_runtime_protocol_proxies()
    mats = build_v47_mats()
    proxy_material = mats["transparent_proxy"]
    proxy_material.blend_method = "BLEND"
    proxy_material.show_transparent_back = False
    if hasattr(proxy_material, "use_screen_refraction"):
        proxy_material.use_screen_refraction = False
    for obj in bpy.data.objects:
        if not obj.name.startswith(PROTECTED_PREFIXES):
            continue
        obj.hide_render = True
        obj.hide_viewport = False
        if obj.type == "MESH" and hasattr(obj.data, "materials"):
            assign(obj, proxy_material)
        obj["runtimeRole"] = obj.get("runtimeRole", "protocolProxyHiddenByFrontend")
        obj["renderVisibility"] = "hiddenInBlenderPreviewAndRuntime"


def hide_overhead_for_roofcut():
    original = {}
    tokens = (
        "ceiling",
        "roof",
        "lid",
        "baffle",
        "lantern",
        "track",
        "cove",
        "graze",
        "slot",
        "overhead",
        "service",
        "high_square_lantern",
    )
    for obj in bpy.data.objects:
        lower = obj.name.lower()
        if obj.type == "LIGHT":
            original[obj.name] = obj.hide_render
            obj.hide_render = True
            continue
        if obj.type != "MESH":
            continue
        pos = three_position(obj)
        is_high = pos[1] > 4.60
        is_named_overhead = any(token in lower for token in tokens)
        if not (is_high or is_named_overhead):
            continue
        if "wall" in lower and not any(token in lower for token in ("ceiling", "roof", "lid", "cove", "graze", "slot", "top_shadow", "high_reveal")):
            continue
        original[obj.name] = obj.hide_render
        obj.hide_render = True
    return original


def render_shots():
    SHOT_DIR.mkdir(parents=True, exist_ok=True)
    enforce_hidden_runtime_protocol_proxies()
    cameras = {
        "roofcut": v37.add_render_camera("V47_camera_roofcut_taller_hall_routes_overview", [0, 112, 0], [0, 0, 0], ortho=154),
        "entry": v37.add_render_camera("V47_camera_entry_taller_spine_clear_exit", [0, 1.72, 63.2], [0, 3.18, 16.5], lens=23),
        "forum": v37.add_render_camera("V47_camera_forum_breathing_room_theater", [-5.8, 1.92, 18.8], [0, 2.90, -8.8], lens=26),
        "section": v37.add_render_camera("V47_camera_branch_wayfinding_origin_craft", [-8.5, 1.86, 49.5], [18.0, 3.0, 39.5], lens=23),
        "route": v37.add_render_camera("V47_camera_south_route_wayfinding", [0.0, 1.86, 32.0], [4.0, 2.65, -28.4], lens=23),
        "detail": v37.add_render_camera("V47_camera_material_tall_wall_detail", [-11.7, 1.82, 49.0], [-13.2, 4.1, 35.0], lens=30),
    }

    original = v42.hide_for_roofcut(["ceiling baffles", "sealed museum roof", "ceiling system"])
    original.update(v42.hide_objects_for_roofcut(["v47_global_high", "v47_spine_high_square", "v47_overhead", "v47_render"]))
    overhead_original = hide_overhead_for_roofcut()
    for name, hide_render in overhead_original.items():
        original.setdefault(name, hide_render)
    try:
        bpy.context.scene.camera = cameras["roofcut"]
        bpy.context.scene.render.filepath = str(SHOT_DIR / "v47-full-gallery-roofcut.png")
        bpy.ops.render.render(write_still=True)
    finally:
        v42.restore_hide_render(original)

    for key in ("entry", "forum", "section", "route", "detail"):
        bpy.context.scene.camera = cameras[key]
        bpy.context.scene.render.filepath = str(SHOT_DIR / f"v47-full-gallery-{key}.png")
        bpy.ops.render.render(write_still=True)


def build_scene(render=False):
    DEBUG_LOG_PATH.write_text("", encoding="utf-8")
    debug_log("V47 open V46 source blend")
    bpy.ops.wm.open_mainfile(filepath=str(SOURCE_BLEND_PATH))
    debug_log("V47 rename scene")
    v28.rename_scene_version(previous="V46", current="V47")
    debug_log("V47 apply open-hours render baseline")
    v30.set_open_hours_render_settings()
    debug_log("V47 add taller spatial order, breathing forum, wayfinding, and PBR layer")
    add_v47_spatial_order_layer()
    enforce_hidden_runtime_protocol_proxies()
    if render:
        debug_log("V47 render shots")
        render_shots()
    debug_log("V47 build scene done")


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
    print("V47 full gallery exported")
    print(f"BLEND: {BLEND_PATH}")
    print(f"GLB: {MODEL_PATH}")
    print(f"SHOTS: {SHOT_DIR / 'v47-full-gallery-entry.png'}")


if __name__ == "__main__":
    main()
