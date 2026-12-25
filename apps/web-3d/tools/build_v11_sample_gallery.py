import math
from pathlib import Path

import bpy
import mathutils


ROOT = Path(__file__).resolve().parents[1]
MODEL_PATH = ROOT / "public" / "assets" / "models" / "cloud-shadow-v11-sample-gallery.glb"
BLEND_PATH = ROOT / "public" / "assets" / "blender" / "cloud-shadow-v11-sample-gallery.blend"
SHOT_DIR = ROOT / "qa-screenshots"


def three_loc(value):
    x, y, z = value
    return (x, -z, y)


def three_dims(value):
    x, y, z = value
    return (x, z, y)


def three_vec(value):
    return mathutils.Vector(three_loc(value))


def create_collection(name):
    collection = bpy.data.collections.new(name)
    bpy.context.scene.collection.children.link(collection)
    return collection


def link_to(collection, obj):
    for existing in obj.users_collection:
        existing.objects.unlink(obj)
    collection.objects.link(obj)
    return obj


def mat_principled(name, color, roughness=0.72, metallic=0.0, alpha=1.0, emission=None, emission_strength=0.0):
    material = bpy.data.materials.new(name)
    material.use_nodes = True
    material.diffuse_color = color
    material.blend_method = "BLEND" if alpha < 1 else "OPAQUE"
    material.use_screen_refraction = alpha < 1
    material.show_transparent_back = True

    principled = material.node_tree.nodes.get("Principled BSDF")
    if principled:
        if "Base Color" in principled.inputs:
            principled.inputs["Base Color"].default_value = color
        if "Alpha" in principled.inputs:
            principled.inputs["Alpha"].default_value = alpha
        if "Roughness" in principled.inputs:
            principled.inputs["Roughness"].default_value = roughness
        if "Metallic" in principled.inputs:
            principled.inputs["Metallic"].default_value = metallic
        if emission:
            if "Emission Color" in principled.inputs:
                principled.inputs["Emission Color"].default_value = emission
            if "Emission Strength" in principled.inputs:
                principled.inputs["Emission Strength"].default_value = emission_strength
    return material


def assign(obj, material):
    obj.data.materials.clear()
    obj.data.materials.append(material)
    return obj


def add_box(name, pos, size, material, yaw=0.0, bevel=0.0, collection=None, shadow=True):
    bpy.ops.mesh.primitive_cube_add(size=1, location=three_loc(pos), rotation=(0, 0, 0))
    obj = bpy.context.object
    obj.name = name
    obj.data.name = f"{name}_mesh"
    obj.dimensions = three_dims(size)
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    obj.rotation_euler[2] = yaw
    assign(obj, material)
    if hasattr(obj, "visible_shadow"):
        obj.visible_shadow = shadow
    elif hasattr(obj, "cast_shadow"):
        obj.cast_shadow = shadow
    obj.hide_select = False
    if bevel > 0:
        mod = obj.modifiers.new("small real edge bevel", "BEVEL")
        mod.width = bevel
        mod.segments = 3 if bevel > 0.06 else 2
        mod.affect = "EDGES"
        obj.modifiers.new("weighted museum normals", "WEIGHTED_NORMAL")
    if collection:
        link_to(collection, obj)
    return obj


def add_cylinder(name, pos, radius, height, material, vertices=96, bevel=0.0, collection=None):
    bpy.ops.mesh.primitive_cylinder_add(vertices=vertices, radius=radius, depth=height, location=three_loc(pos))
    obj = bpy.context.object
    obj.name = name
    obj.data.name = f"{name}_mesh"
    assign(obj, material)
    if bevel > 0:
        mod = obj.modifiers.new("soft cylinder rim", "BEVEL")
        mod.width = bevel
        mod.segments = 3
        mod.affect = "EDGES"
        obj.modifiers.new("weighted normals", "WEIGHTED_NORMAL")
    if collection:
        link_to(collection, obj)
    return obj


def add_plane_mesh(name, three_points, material, collection=None, double_sided=True):
    mesh = bpy.data.meshes.new(f"{name}_mesh")
    verts = [three_loc(p) for p in three_points]
    mesh.from_pydata(verts, [], [tuple(range(len(verts)))])
    mesh.update()
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(obj)
    assign(obj, material)
    if double_sided:
        material.use_nodes = True
    if collection:
        link_to(collection, obj)
    return obj


def add_empty(name, pos, yaw=0.0, collection=None, extras=None, empty_type="PLAIN_AXES", size=0.7):
    empty = bpy.data.objects.new(name, None)
    empty.empty_display_type = empty_type
    empty.empty_display_size = size
    empty.location = three_loc(pos)
    empty.rotation_euler = (0, 0, yaw)
    if extras:
        for key, value in extras.items():
            empty[key] = value
    bpy.context.collection.objects.link(empty)
    if collection:
        link_to(collection, empty)
    return empty


def add_anchor(name, pos, yaw, zone_id, slot_type, slot_index, collection):
    return add_empty(
        name,
        pos,
        yaw=yaw,
        collection=collection,
        size=0.42,
        extras={
            "zoneId": zone_id,
            "slotType": slot_type,
            "slotIndex": slot_index,
            "v11Role": "backendDynamicContentAnchor",
        },
    )


def add_nav(name, pos, yaw, pitch, nav_type, collection):
    return add_empty(
        name,
        pos,
        yaw=yaw,
        collection=collection,
        size=0.62,
        extras={"yaw": yaw, "pitch": pitch, "navType": nav_type, "v11Role": "runtimeNavigationPoint"},
    )


def add_zone(name, zone_id, center, size, collection, material):
    obj = add_box(name, center, size, material, collection=collection, shadow=False)
    obj["zoneId"] = zone_id
    obj["preloadRadius"] = 45
    obj["activeRadius"] = 20
    obj["releaseRadius"] = 70
    obj["v11Role"] = "runtimeZoneProxy"
    return obj


def add_collision(name, center, size, collection, material):
    obj = add_box(name, center, size, material, collection=collection, shadow=False)
    obj["collisionType"] = "box"
    obj["v11Role"] = "runtimeCollisionProxyHiddenByFrontend"
    return obj


def add_label(name, text, pos, size, material, yaw=0.0, collection=None, align="CENTER"):
    bpy.ops.object.text_add(location=three_loc(pos), rotation=(math.radians(90), 0, yaw))
    obj = bpy.context.object
    obj.name = name
    obj.data.name = f"{name}_curve"
    obj.data.body = text
    obj.data.align_x = align
    obj.data.align_y = "CENTER"
    obj.data.size = size
    obj.data.extrude = 0.01
    assign(obj, material)
    if collection:
        link_to(collection, obj)
    return obj


def point_at(obj, target):
    direction = three_vec(target) - obj.location
    obj.rotation_euler = direction.to_track_quat("-Z", "Y").to_euler()


def setup_scene():
    bpy.ops.object.select_all(action="SELECT")
    bpy.ops.object.delete()

    bpy.context.scene.unit_settings.system = "METRIC"
    bpy.context.scene.render.resolution_x = 1600
    bpy.context.scene.render.resolution_y = 900
    bpy.context.scene.render.film_transparent = False
    for engine in ("BLENDER_EEVEE_NEXT", "BLENDER_EEVEE", "CYCLES"):
        try:
            bpy.context.scene.render.engine = engine
            break
        except Exception:
            continue
    if hasattr(bpy.context.scene, "eevee"):
        if hasattr(bpy.context.scene.eevee, "taa_render_samples"):
            bpy.context.scene.eevee.taa_render_samples = 64
        if hasattr(bpy.context.scene.eevee, "use_bloom"):
            bpy.context.scene.eevee.use_bloom = True
    bpy.context.scene.view_settings.view_transform = "Filmic"
    bpy.context.scene.view_settings.look = "Medium High Contrast"
    bpy.context.scene.view_settings.exposure = 0
    bpy.context.scene.view_settings.gamma = 1


def build_materials():
    return {
        "stone_floor": mat_principled("V11 warm grey stone floor - procedural", (0.42, 0.42, 0.39, 1), 0.86),
        "dark_stone": mat_principled("V11 honed dark stone - procedural", (0.12, 0.13, 0.13, 1), 0.78),
        "cream_wall": mat_principled("V11 warm ivory plaster wall - procedural", (0.78, 0.73, 0.64, 1), 0.82),
        "shadow_wall": mat_principled("V11 deep umber shadow wall - procedural", (0.17, 0.13, 0.1, 1), 0.8),
        "wood": mat_principled("V11 smoked walnut dark wood - procedural", (0.19, 0.105, 0.055, 1), 0.62),
        "wood_light": mat_principled("V11 oiled warm wood edge - procedural", (0.48, 0.25, 0.11, 1), 0.55),
        "black_steel": mat_principled("V11 satin black steel - procedural", (0.01, 0.012, 0.013, 1), 0.42, 0.78),
        "brass": mat_principled("V11 brushed brass inlay - procedural", (0.88, 0.62, 0.28, 1), 0.34, 0.72),
        "glass": mat_principled("V11 frosted museum glass - procedural", (0.72, 0.9, 0.92, 0.34), 0.18, 0, 0.34),
        "screen": mat_principled("V11 translucent shadow screen - procedural", (0.94, 0.86, 0.66, 0.34), 0.48, 0, 0.34, (1.0, 0.74, 0.38, 1), 0.08),
        "lantern": mat_principled("V11 warm square lantern diffuser - procedural", (1.0, 0.82, 0.48, 0.78), 0.32, 0, 0.78, (1.0, 0.64, 0.28, 1), 1.6),
        "cyan": mat_principled("V11 restrained cyan projection glass - procedural", (0.08, 0.85, 0.95, 0.22), 0.3, 0, 0.22, (0.0, 0.78, 1.0, 1), 0.38),
        "warm_light": mat_principled("V11 warm integrated light strip - procedural", (1.0, 0.78, 0.44, 1), 0.24, 0, 1, (1.0, 0.58, 0.24, 1), 2.2),
        "cyan_light": mat_principled("V11 low cyan media glow - procedural", (0.0, 0.85, 1.0, 1), 0.22, 0, 1, (0.0, 0.85, 1.0, 1), 1.8),
        "transparent_proxy": mat_principled("V11 transparent runtime proxy material", (0.0, 0.0, 0.0, 0.0), 1, 0, 0.0),
    }


def build_architecture(mats, collections):
    arch = collections["Architecture"]
    spine = collections["Spine"]
    forum = collections["Forum"]
    origin = collections["Origin"]
    placeholders = collections["PlaceholderZones"]
    ceiling = collections["Ceiling"]

    # Ground and overall spatial plinth.
    add_box("V11_continuous_warm_grey_stone_floor", [0, -0.06, 0], [138, 0.12, 134], mats["stone_floor"], collection=arch)
    add_box("V11_entry_dark_threshold_stone", [0, 0.015, 59], [22, 0.08, 18], mats["dark_stone"], collection=arch, bevel=0.02)
    add_box("V11_spine_ivory_stone_runner", [0, 0.025, 31], [13.2, 0.06, 58], mats["cream_wall"], collection=spine, bevel=0.02)

    # Brass floor inlay, axis, and directional rhythm.
    add_box("V11_main_axis_brass_floor_line", [0, 0.08, 31], [0.22, 0.035, 58], mats["brass"], collection=spine, bevel=0.012)
    for i, z in enumerate([54, 46, 38, 30, 22, 14, 6]):
        add_box(f"V11_spine_cross_brass_inlay_{i+1:02d}", [0, 0.085, z], [10.8, 0.032, 0.13], mats["brass"], collection=spine)
    for x in [-7.2, 7.2]:
        add_box(f"V11_spine_dark_edge_line_{'west' if x < 0 else 'east'}", [x, 0.09, 31], [0.16, 0.03, 56], mats["black_steel"], collection=spine)

    # Entrance: layered contemporary ritual portal.
    add_box("V11_entry_outer_black_steel_portal_header", [0, 6.45, 65.4], [24, 1.1, 1.2], mats["black_steel"], collection=arch, bevel=0.05)
    add_box("V11_entry_outer_black_steel_portal_left", [-12.2, 3.1, 65.4], [1.1, 6.2, 1.2], mats["black_steel"], collection=arch, bevel=0.05)
    add_box("V11_entry_outer_black_steel_portal_right", [12.2, 3.1, 65.4], [1.1, 6.2, 1.2], mats["black_steel"], collection=arch, bevel=0.05)
    add_box("V11_entry_inner_walnut_gate_header", [0, 5.2, 59.0], [18.4, 0.65, 0.75], mats["wood"], collection=arch, bevel=0.035)
    add_box("V11_entry_inner_walnut_gate_left", [-9.6, 2.7, 59.0], [0.56, 5.4, 0.75], mats["wood"], collection=arch, bevel=0.035)
    add_box("V11_entry_inner_walnut_gate_right", [9.6, 2.7, 59.0], [0.56, 5.4, 0.75], mats["wood"], collection=arch, bevel=0.035)
    add_box("V11_entry_translucent_shadow_lintel_screen", [0, 3.78, 58.15], [12.8, 2.6, 0.1], mats["screen"], collection=arch, bevel=0.015)
    add_box("V11_entry_backlit_shadow_mountain_band", [0, 4.08, 57.95], [15.8, 0.46, 0.08], mats["cyan"], collection=arch, bevel=0.012)
    for i, x in enumerate([-5.4, -3.2, -1.4, 1.2, 3.1, 5.0]):
        add_box(f"V11_entry_abstract_shadow_mountain_silhouette_{i+1:02d}", [x, 3.72 + (i % 3) * 0.16, 57.88], [2.25, 0.09, 0.06], mats["black_steel"], yaw=(-0.18 + i * 0.07), collection=arch, bevel=0.004)
    add_label("V11_entry_small_cloud_shadow_sign", "CLOUD SHADOW", [0, 4.72, 57.86], 0.82, mats["brass"], yaw=0, collection=arch)

    for side, x in [("west", -13.8), ("east", 13.8)]:
        add_box(f"V11_entry_{side}_thick_ivory_return_wall", [x, 2.5, 54.8], [1.2, 5.0, 17.4], mats["cream_wall"], collection=arch, bevel=0.025)
        add_box(f"V11_entry_{side}_low_washer_black_base", [x * 0.96, 0.55, 49.0], [0.3, 0.36, 9.8], mats["black_steel"], collection=arch, bevel=0.018)
        add_box(f"V11_entry_{side}_warm_wash_light", [x * 0.95, 0.9, 49.0], [0.05, 0.08, 9.4], mats["warm_light"], collection=arch)

    # Spine side walls and lattice layers.
    for side, x in [("west", -10.6), ("east", 10.6)]:
        add_box(f"V11_spine_{side}_ivory_boundary_wall", [x, 2.55, 31.5], [0.65, 5.1, 47], mats["cream_wall"], collection=spine, bevel=0.02)
        add_box(f"V11_spine_{side}_dark_shadow_reveal", [x * 0.985, 2.65, 31.5], [0.16, 4.75, 45], mats["shadow_wall"], collection=spine, bevel=0.01)
        for i, z in enumerate(range(12, 53, 4)):
            add_box(f"V11_spine_{side}_vertical_walnut_lattice_{i+1:02d}", [x * 0.93, 2.82, z], [0.18, 4.15, 0.28], mats["wood"], collection=spine, bevel=0.012)
        for i, y in enumerate([1.1, 2.35, 3.6]):
            add_box(f"V11_spine_{side}_horizontal_shadow_rail_{i+1}", [x * 0.928, y, 31.5], [0.12, 0.16, 45.0], mats["black_steel"], collection=spine, bevel=0.006)

    # Spine suspended ceiling, square lantern array, and linear baffles.
    add_box("V11_spine_floating_black_steel_ceiling_spine", [0, 5.95, 31], [13.6, 0.42, 50], mats["black_steel"], collection=ceiling, bevel=0.02)
    for i, z in enumerate(range(10, 55, 5)):
        add_box(f"V11_spine_cross_walnut_ceiling_baffle_{i+1:02d}", [0, 5.58, z], [16.4, 0.24, 0.38], mats["wood"], collection=ceiling, bevel=0.014)
    lantern_positions = [52, 46, 40, 34, 28, 22, 16, 10]
    for i, z in enumerate(lantern_positions):
        for x in (-3.6, 3.6) if i % 2 else (0,):
            add_box(f"V11_spine_square_lantern_{i+1:02d}_{'c' if x == 0 else ('w' if x < 0 else 'e')}", [x, 4.52, z], [1.05, 1.05, 1.05], mats["lantern"], collection=ceiling, bevel=0.05)
            add_box(f"V11_spine_lantern_black_cap_{i+1:02d}_{x}", [x, 5.12, z], [1.22, 0.12, 1.22], mats["black_steel"], collection=ceiling, bevel=0.01)

    # Forum: contemporary shadow theatre rather than a bare round platform.
    add_cylinder("V11_forum_honed_stone_circular_floor", [0, 0.02, 1.5], 15.2, 0.08, mats["dark_stone"], collection=forum, bevel=0.025)
    add_cylinder("V11_forum_brass_outer_axis_ring", [0, 0.11, 1.5], 13.8, 0.05, mats["brass"], collection=forum, bevel=0.018)
    add_cylinder("V11_forum_warm_wood_shadow_stage", [0, 0.42, -2.0], 5.6, 0.72, mats["wood_light"], collection=forum, bevel=0.06)
    add_box("V11_forum_black_steel_proscenium_left", [-8.4, 3.1, -7.9], [0.42, 5.8, 0.5], mats["black_steel"], collection=forum, bevel=0.025)
    add_box("V11_forum_black_steel_proscenium_right", [8.4, 3.1, -7.9], [0.42, 5.8, 0.5], mats["black_steel"], collection=forum, bevel=0.025)
    add_box("V11_forum_black_steel_proscenium_header", [0, 5.95, -7.9], [17.2, 0.42, 0.5], mats["black_steel"], collection=forum, bevel=0.025)
    add_box("V11_forum_translucent_shadow_play_screen", [0, 3.0, -8.05], [15.6, 4.25, 0.12], mats["screen"], collection=forum, bevel=0.02)
    add_box("V11_forum_warm_low_screen_light", [0, 0.82, -7.86], [13.5, 0.08, 0.08], mats["warm_light"], collection=forum)
    add_plane_mesh(
        "V11_forum_subtle_projection_volume",
        [[-5.8, 0.95, -7.78], [5.8, 0.95, -7.78], [2.2, 3.4, 5.8], [-2.2, 3.4, 5.8]],
        mats["cyan"],
        collection=forum,
    )
    for row, radius in enumerate([9.6, 11.4, 13.2]):
        for idx, angle in enumerate([-62, -43, -24, -8, 8, 24, 43, 62]):
            rad = math.radians(angle)
            x = math.sin(rad) * radius
            z = 6.6 + math.cos(rad) * radius * 0.42
            yaw = -rad
            add_box(f"V11_forum_curved_walnut_bench_r{row+1}_{idx+1:02d}", [x, 0.78 + row * 0.18, z], [2.1, 0.42, 1.05], mats["wood"], yaw=yaw, bevel=0.045, collection=forum)
            add_box(f"V11_forum_black_bench_shadow_base_r{row+1}_{idx+1:02d}", [x, 0.38 + row * 0.18, z + 0.12], [2.05, 0.24, 0.92], mats["black_steel"], yaw=yaw, bevel=0.025, collection=forum)
    add_cylinder("V11_forum_suspended_warm_light_ring", [0, 5.45, 1.5], 10.8, 0.06, mats["warm_light"], vertices=128, collection=ceiling)
    add_cylinder("V11_forum_suspended_cyan_media_ring", [0, 5.23, 1.5], 8.5, 0.04, mats["cyan_light"], vertices=128, collection=ceiling)

    # Origin sample zone: real exhibition system with wall cabinets, vitrines, tracks, and stopping points.
    add_box("V11_origin_gallery_warm_stone_floor_insert", [-47, 0.02, 32], [48, 0.06, 36], mats["dark_stone"], collection=origin, bevel=0.018)
    add_box("V11_origin_west_wall_long_ivory_cabinet_back", [-68.5, 2.55, 31], [0.74, 5.1, 35], mats["cream_wall"], collection=origin, bevel=0.02)
    add_box("V11_origin_north_wall_shadow_limeline_band", [-47, 2.75, 50.5], [42, 4.6, 0.7], mats["shadow_wall"], collection=origin, bevel=0.02)
    add_box("V11_origin_entry_folded_walnut_threshold", [-18.2, 2.6, 31], [0.7, 5.2, 17], mats["wood"], yaw=0.34, collection=origin, bevel=0.025)
    add_label("V11_origin_zone_brass_number", "01", [-21.6, 3.7, 43.8], 1.35, mats["brass"], yaw=-math.pi / 2, collection=origin)
    add_label("V11_origin_zone_label", "ORIGIN ARCHIVE", [-21.6, 2.35, 43.8], 0.48, mats["brass"], yaw=-math.pi / 2, collection=origin)

    # Wall display bays and light boxes.
    origin_wall_z = [44, 38, 32, 26, 20]
    for i, z in enumerate(origin_wall_z):
        add_box(f"V11_origin_wall_case_black_steel_frame_{i+1:02d}", [-67.92, 2.45, z], [0.36, 3.55, 4.72], mats["black_steel"], collection=origin, bevel=0.018)
        add_box(f"V11_origin_wall_case_frosted_glass_{i+1:02d}", [-67.69, 2.45, z], [0.08, 3.18, 4.18], mats["glass"], collection=origin, bevel=0.012)
        add_box(f"V11_origin_case_internal_warm_light_{i+1:02d}", [-67.62, 4.18, z], [0.04, 0.07, 3.9], mats["warm_light"], collection=origin)
        add_box(f"V11_origin_low_object_rail_{i+1:02d}", [-65.9, 0.82, z], [2.6, 0.36, 3.3], mats["wood"], collection=origin, bevel=0.035)

    # Folded timeline wall, not a flat row of blocks.
    folded = [
        ("A", [-56.4, 2.58, 13.4], [9.6, 4.15, 0.42], -0.52),
        ("B", [-47.2, 2.58, 16.9], [9.6, 4.15, 0.42], 0.38),
        ("C", [-39.5, 2.58, 22.4], [9.6, 4.15, 0.42], -0.48),
        ("D", [-34.6, 2.58, 31.4], [11.5, 4.15, 0.42], 0.18),
    ]
    for idx, (suffix, pos, size, yaw) in enumerate(folded):
        add_box(f"V11_origin_folded_timeline_black_frame_{suffix}", pos, [size[0] + 0.42, size[1] + 0.38, size[2] + 0.06], mats["black_steel"], yaw=yaw, collection=origin, bevel=0.016)
        add_box(f"V11_origin_folded_timeline_shadow_paper_panel_{suffix}", [pos[0], pos[1], pos[2] - 0.035], size, mats["screen"], yaw=yaw, collection=origin, bevel=0.015)
        add_box(f"V11_origin_folded_timeline_brass_caption_rail_{suffix}", [pos[0], 0.92, pos[2] + 0.12], [size[0] * 0.75, 0.08, 0.08], mats["brass"], yaw=yaw, collection=origin, bevel=0.006)

    for i, x in enumerate([-58, -49, -40]):
        add_box(f"V11_origin_table_vitrine_dark_plinth_{i+1:02d}", [x, 0.62, 36.8 - i * 3.2], [5.2, 0.95, 2.5], mats["wood"], yaw=0.08 * (i - 1), collection=origin, bevel=0.05)
        add_box(f"V11_origin_table_vitrine_glass_hood_{i+1:02d}", [x, 1.35, 36.8 - i * 3.2], [4.78, 0.82, 2.08], mats["glass"], yaw=0.08 * (i - 1), collection=origin, bevel=0.045)
        add_box(f"V11_origin_table_vitrine_brass_edge_{i+1:02d}", [x, 1.82, 36.8 - i * 3.2], [4.9, 0.08, 2.18], mats["brass"], yaw=0.08 * (i - 1), collection=origin, bevel=0.01)

    # Origin ceiling and track lights.
    for i, x in enumerate([-63.5, -55.5, -47.5, -39.5, -31.5]):
        add_box(f"V11_origin_track_black_rail_{i+1:02d}", [x, 5.25, 45.5], [5.2, 0.08, 0.12], mats["black_steel"], collection=ceiling)
        for j in range(3):
            add_box(f"V11_origin_adjustable_track_light_{i+1:02d}_{j+1}", [x - 1.75 + j * 1.75, 5.02, 44.9], [0.28, 0.22, 0.28], mats["warm_light"], yaw=0.35, collection=ceiling, bevel=0.03)
    for i, z in enumerate([17, 23, 29, 35, 41, 47]):
        add_box(f"V11_origin_low_wall_washer_warm_{i+1:02d}", [-68.05, 0.72, z], [0.05, 0.08, 2.6], mats["warm_light"], collection=origin)

    # Stopping points as subtle brass discs.
    for i, p in enumerate([[-59, 0.095, 42], [-56, 0.095, 31], [-47, 0.095, 25], [-38, 0.095, 36], [-25, 0.095, 31]]):
        add_cylinder(f"V11_origin_brass_stopping_point_{i+1:02d}", p, 0.52, 0.025, mats["brass"], vertices=48, collection=origin)

    # Placeholder wings: architectural hints only, preserving routes without claiming final six-zone completion.
    placeholder_specs = [
        ("craft", [47, 0.025, 42], [39, 0.06, 26], "V11_placeholder_craft_workshop_floor"),
        ("regions", [59, 0.025, 8], [34, 0.06, 23], "V11_placeholder_regions_map_floor"),
        ("characters", [-50, 0.025, -39], [42, 0.06, 27], "V11_placeholder_characters_gallery_floor"),
        ("heritage", [11, 0.025, -43], [34, 0.06, 25], "V11_placeholder_heritage_archive_floor"),
        ("ai", [60, 0.025, -42], [33, 0.06, 24], "V11_placeholder_ai_lab_floor"),
    ]
    for zone, pos, size, name in placeholder_specs:
        add_box(name, pos, size, mats["shadow_wall"], collection=placeholders, bevel=0.015)
        add_box(f"{name}_ivory_back_wall", [pos[0], 2.2, pos[2] - size[2] / 2], [size[0] * 0.88, 4.4, 0.58], mats["cream_wall"], collection=placeholders, bevel=0.02)
        add_box(f"{name}_black_future_threshold", [pos[0], 1.7, pos[2] + size[2] / 2], [size[0] * 0.42, 3.4, 0.48], mats["black_steel"], collection=placeholders, bevel=0.02)
        add_box(f"{name}_restrained_cyan_media_line", [pos[0], 2.45, pos[2] - size[2] / 2 + 0.34], [size[0] * 0.34, 0.08, 0.08], mats["cyan_light"], collection=placeholders)


def build_protocol(mats, collections):
    protocol = collections["Protocol"]
    proxy_mat = mats["transparent_proxy"]

    # Zones remain full protocol even though V11 only finishes the sample areas.
    add_zone("ZONE_origin", "origin", [-49, 2.5, 31], [58, 6, 42], protocol, proxy_mat)
    add_zone("ZONE_craft", "craft", [50, 2.5, 42], [62, 6, 42], protocol, proxy_mat)
    add_zone("ZONE_regions", "regions", [62, 2.5, 6], [48, 6, 36], protocol, proxy_mat)
    add_zone("ZONE_characters", "characters", [-52, 2.5, -40], [58, 6, 44], protocol, proxy_mat)
    add_zone("ZONE_heritage", "heritage", [12, 2.5, -42], [48, 6, 38], protocol, proxy_mat)
    add_zone("ZONE_ai_lab", "ai-lab", [62, 2.5, -42], [48, 6, 38], protocol, proxy_mat)

    # Navigation.
    add_nav("SPAWN_main_entry", [0, 1.62, 58], 0, -0.035, "spawn", protocol)
    add_nav("NAV_forum", [0, 1.62, 10], 0, -0.05, "nav", protocol)
    add_nav("NAV_origin_entry", [-18, 1.62, 33], -1.15, -0.04, "nav", protocol)
    add_nav("NAV_origin_return", [-20, 1.62, 42], 1.2, -0.04, "nav", protocol)
    add_nav("NAV_craft_entry", [20, 1.62, 43], 1.2, -0.04, "nav", protocol)
    add_nav("NAV_craft_return", [31, 1.62, 52], -1.45, -0.04, "nav", protocol)
    add_nav("NAV_regions_entry", [22, 1.62, 9], 1.3, -0.04, "nav", protocol)
    add_nav("NAV_regions_return", [48, 1.62, 13], -1.45, -0.04, "nav", protocol)
    add_nav("NAV_characters_entry", [-18, 1.62, -26], -1.4, -0.04, "nav", protocol)
    add_nav("NAV_characters_return", [-38, 1.62, -22], 1.35, -0.04, "nav", protocol)
    add_nav("NAV_heritage_entry", [0, 1.62, -25], 0, -0.04, "nav", protocol)
    add_nav("NAV_heritage_return", [13, 1.62, -26], math.pi, -0.04, "nav", protocol)
    add_nav("NAV_ai_entry", [32, 1.62, -25], 1.35, -0.04, "nav", protocol)
    add_nav("NAV_ai_return", [50, 1.62, -27], -1.45, -0.04, "nav", protocol)

    # Origin sample anchors.
    origin_positions = [
        [-67.38, 2.35, 44],
        [-67.38, 2.35, 38],
        [-67.38, 2.35, 32],
        [-67.38, 2.35, 26],
        [-67.38, 2.35, 20],
        [-56.4, 2.55, 13.1],
        [-47.2, 2.55, 16.6],
        [-39.5, 2.55, 22.1],
        [-34.6, 2.55, 31.1],
        [-58, 2.18, 36.8],
        [-49, 2.18, 33.6],
        [-40, 2.18, 30.4],
        [-28.5, 2.35, 43.6],
    ]
    origin_yaws = [math.pi / 2] * 5 + [-0.52, 0.38, -0.48, 0.18, 0.08, 0, -0.08, -math.pi / 2]
    for i, (pos, yaw) in enumerate(zip(origin_positions, origin_yaws), start=1):
        add_anchor(f"ANCHOR_origin_timeline_{i:03d}", pos, yaw, "origin", "image-panel", i, protocol)

    # Craft anchors, retaining backend slot names.
    craft_steps = ["select", "prep", "draft", "transfer", "carve", "paint", "finish", "assemble"]
    for i, step in enumerate(craft_steps):
        row = i // 4
        col = i % 4
        add_anchor(f"ANCHOR_craft_step_{step}_001", [34 + col * 8.2, 2.25, 51 - row * 12], math.pi, "craft", "image-panel", i + 1, protocol)
    for i in range(6):
        add_anchor(f"ANCHOR_craft_material_{i+1:03d}", [34 + (i % 3) * 10, 1.95, 36 - (i // 3) * 7], math.pi * 0.92, "craft", "image-panel", i + 1, protocol)

    # Regions anchors.
    add_anchor("ANCHOR_regions_map_screen_001", [62, 2.8, -8.5], 0, "regions", "map-layer", 1, protocol)
    for i in range(8):
        add_anchor(f"ANCHOR_regions_branch_{i+1:03d}", [48 + (i % 4) * 9, 2.2, 17 - (i // 4) * 8], math.pi, "regions", "image-panel", i + 1, protocol)

    # Character anchors in vitrine rows.
    for i in range(36):
        col = i % 9
        row = i // 9
        add_anchor(f"ANCHOR_characters_vitrine_{i+1:03d}", [-72 + col * 5.2, 2.05, -22 - row * 7], 0, "characters", "vitrine-item", i + 1, protocol)

    # Heritage anchors.
    for i in range(6):
        add_anchor(f"ANCHOR_heritage_archive_{i+1:03d}", [-6 + i * 5.8, 2.18, -32], math.pi, "heritage", "text-plaque", i + 1, protocol)
    for i in range(10):
        add_anchor(f"ANCHOR_heritage_person_{i+1:03d}", [-10 + (i % 5) * 8, 2.25, -43 - (i // 5) * 8], math.pi, "heritage", "image-panel", i + 1, protocol)
    add_anchor("ANCHOR_heritage_performance_001", [12, 2.6, -60], 0, "heritage", "video-screen", 1, protocol)

    # AI anchors.
    for i in range(9):
        add_anchor(f"ANCHOR_ai_station_{i+1:03d}", [49 + (i % 3) * 10, 2.2, -32 - (i // 3) * 8], math.pi, "ai-lab", "ai-station", i + 1, protocol)

    # Runtime collision proxies. Names stay compatible with the existing prefix protocol.
    collision_specs = [
        ("COLLISION_V6_outer_wall_01", [0, 2.1, 69.2], [30, 4.2, 1.2]),
        ("COLLISION_V6_outer_wall_02", [-15.5, 2.1, 56], [1.2, 4.2, 28]),
        ("COLLISION_V6_outer_wall_04", [15.5, 2.1, 56], [1.2, 4.2, 28]),
        ("COLLISION_V6_outer_wall_05", [-74, 2.1, 31], [1.2, 4.2, 45]),
        ("COLLISION_V6_outer_wall_06", [-47, 2.1, 53.5], [55, 4.2, 1.2]),
        ("COLLISION_V6_outer_wall_07", [-21, 2.1, 20], [1.2, 4.2, 22]),
        ("COLLISION_V6_outer_wall_08", [74, 2.1, 52], [1.2, 4.2, 32]),
        ("COLLISION_V6_outer_wall_09", [46, 2.1, 62], [56, 4.2, 1.2]),
        ("COLLISION_V6_outer_wall_10", [86, 2.1, 5], [1.2, 4.2, 50]),
        ("COLLISION_V6_outer_wall_11", [62, 2.1, -64], [58, 4.2, 1.2]),
        ("COLLISION_V6_outer_wall_12", [-53, 2.1, -64], [58, 4.2, 1.2]),
        ("COLLISION_V6_outer_wall_13", [-82, 2.1, -40], [1.2, 4.2, 48]),
        ("COLLISION_V6_outer_wall_14", [-5, 2.1, -66], [35, 4.2, 1.2]),
        ("COLLISION_V6_obstacle_forum", [0, 0.7, -2], [12.2, 1.4, 9.4]),
        ("COLLISION_V6_obstacle_regions_core", [62, 0.8, 6], [12, 1.6, 8]),
        ("COLLISION_V6_obstacle_ai_core", [62, 0.8, -42], [16, 1.6, 10]),
        ("COLLISION_V6_obstacle_heritage_courtyard", [12, 0.8, -42], [15, 1.6, 10]),
        ("COLLISION_V6_obstacle_characters_table", [-52, 0.8, -40], [18, 1.6, 11]),
    ]
    for i in range(8):
        collision_specs.append((f"COLLISION_V6_craft_table_{i+1:02d}", [34 + (i % 4) * 8.2, 0.8, 51 - (i // 4) * 12], [4.8, 1.6, 2.2]))
    for name, center, size in collision_specs:
        add_collision(name, center, size, protocol, proxy_mat)


def build_lighting(collections):
    lights = collections["Lights"]
    world = bpy.context.scene.world or bpy.data.worlds.new("World")
    bpy.context.scene.world = world
    world.color = (0.06, 0.055, 0.048)

    bpy.ops.object.light_add(type="AREA", location=three_loc([0, 9, 34]))
    obj = bpy.context.object
    obj.name = "V11_render_large_warm_spine_softbox"
    obj.data.energy = 860
    obj.data.size = 28
    link_to(lights, obj)

    bpy.ops.object.light_add(type="AREA", location=three_loc([-38, 18, 28]))
    obj = bpy.context.object
    obj.name = "V11_render_roofcut_museum_top_fill"
    obj.data.energy = 520
    obj.data.size = 65
    link_to(lights, obj)

    bpy.ops.object.light_add(type="AREA", location=three_loc([-48, 6, 35]))
    obj = bpy.context.object
    obj.name = "V11_render_origin_gallery_wallwash"
    obj.data.energy = 520
    obj.data.size = 10
    point_at(obj, [-60, 2, 32])
    link_to(lights, obj)

    bpy.ops.object.light_add(type="AREA", location=three_loc([0, 7, -5]))
    obj = bpy.context.object
    obj.name = "V11_render_forum_shadow_screen_warm"
    obj.data.energy = 460
    obj.data.size = 8
    point_at(obj, [0, 2.4, -2])
    link_to(lights, obj)

    for i, pos in enumerate([[0, 5.4, 56], [0, 5.4, 42], [0, 5.4, 28], [0, 5.4, 14]]):
        bpy.ops.object.light_add(type="POINT", location=three_loc(pos))
        obj = bpy.context.object
        obj.name = f"V11_render_warm_lantern_fill_{i+1:02d}"
        obj.data.energy = 95
        obj.data.color = (1.0, 0.68, 0.34)
        obj.data.shadow_soft_size = 4
        link_to(lights, obj)

    bpy.ops.object.light_add(type="POINT", location=three_loc([30, 3.4, -12]))
    obj = bpy.context.object
    obj.name = "V11_render_restrained_cyan_tech_fill"
    obj.data.energy = 120
    obj.data.color = (0.12, 0.78, 1.0)
    obj.data.shadow_soft_size = 8
    link_to(lights, obj)


def add_render_camera(name, pos, target, lens=24, ortho=None):
    bpy.ops.object.camera_add(location=three_loc(pos))
    camera = bpy.context.object
    camera.name = name
    point_at(camera, target)
    camera.data.lens = lens
    if ortho:
        camera.data.type = "ORTHO"
        camera.data.ortho_scale = ortho
    return camera


def render_shots(collections):
    SHOT_DIR.mkdir(parents=True, exist_ok=True)
    cameras = {
        "roofcut": add_render_camera("V11_camera_roofcut_overview", [0, 104, 0], [0, 0, 0], ortho=152),
        "entry": add_render_camera("V11_camera_entry_ritual_axis", [0, 1.72, 63.2], [0, 2.95, 23], lens=24),
        "forum": add_render_camera("V11_camera_forum_shadow_theatre", [5.2, 1.92, 16.5], [0, 2.8, -7.5], lens=23),
        "origin": add_render_camera("V11_camera_origin_sample_section", [-24, 1.85, 42], [-59, 2.5, 30], lens=22),
    }

    original_ceiling_render = {obj.name: obj.hide_render for obj in collections["Ceiling"].objects}
    try:
        for obj in collections["Ceiling"].objects:
            obj.hide_render = True
        bpy.context.scene.camera = cameras["roofcut"]
        bpy.context.scene.render.filepath = str(SHOT_DIR / "v11-sample-gallery-roofcut.png")
        bpy.ops.render.render(write_still=True)
    finally:
        for obj in collections["Ceiling"].objects:
            obj.hide_render = original_ceiling_render.get(obj.name, False)

    for key in ("entry", "forum", "origin"):
        bpy.context.scene.camera = cameras[key]
        bpy.context.scene.render.filepath = str(SHOT_DIR / f"v11-sample-gallery-{key}.png")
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
    setup_scene()
    mats = build_materials()
    collections = {
        "Architecture": create_collection("V11 visible architecture - contemporary eastern museum"),
        "Spine": create_collection("V11 public spine system"),
        "Ceiling": create_collection("V11 ceiling baffles and lanterns"),
        "Forum": create_collection("V11 central shadow theatre forum"),
        "Origin": create_collection("V11 origin sample exhibition zone"),
        "PlaceholderZones": create_collection("V11 future zone placeholders - not final"),
        "Protocol": create_collection("V11 runtime ANCHOR ZONE COLLISION SPAWN NAV protocol"),
        "Lights": create_collection("V11 render-only lighting"),
    }
    build_architecture(mats, collections)
    build_protocol(mats, collections)
    build_lighting(collections)
    render_shots(collections)
    export_files()
    print("V11 sample gallery exported")
    print(f"BLEND: {BLEND_PATH}")
    print(f"GLB: {MODEL_PATH}")
    print(f"SHOTS: {SHOT_DIR / 'v11-sample-gallery-roofcut.png'}")


if __name__ == "__main__":
    main()
