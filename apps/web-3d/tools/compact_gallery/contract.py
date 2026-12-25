"""Shared contract for the Cloud Shadow compact gallery Blender pipeline.

This module deliberately has no ``bpy`` dependency.  Blender scripts and the
stand-alone GLB validator both import it, which keeps semantic names, budgets,
and output filenames in one place.
"""

from __future__ import annotations

from dataclasses import dataclass
from pathlib import Path


ASSET_VERSION = "v1"
PROJECT_SLUG = "cloud-shadow-compact-gallery-v1"

COLLECTIONS = (
    "CSG_00_Contract",
    "CSG_10_Architecture",
    "CSG_20_Exhibit_Carriers",
    "CSG_30_Hero_Assets",
    "CSG_40_Props",
    "CSG_50_Collision",
    "CSG_60_Lighting",
    "CSG_70_Animation",
    "CSG_90_QA",
)

RUNTIME_COLLECTIONS = {
    "shell": (
        "CSG_00_Contract",
        "CSG_10_Architecture",
        "CSG_50_Collision",
        "CSG_60_Lighting",
    ),
    "details": ("CSG_20_Exhibit_Carriers", "CSG_40_Props"),
    "hero": ("CSG_30_Hero_Assets", "CSG_70_Animation"),
}

EXPECTED_COUNTS = {
    "SPAWN_": 1,
    "NAV_": 7,
    "ZONE_": 6,
    "ANCHOR_": 24,
}
COLLISION_COUNT_RANGE = (20, 28)
QA_CAMERA_COUNT_RANGE = (9, 10)

BOUNDS = {"minX": -15.5, "maxX": 15.5, "minZ": -12.5, "maxZ": 12.5}
SPAWN_POSITION = (0.0, 1.65, 10.5)


@dataclass(frozen=True)
class Zone:
    id: str
    anchor_prefix: str
    center: tuple[float, float, float]
    size: tuple[float, float, float]
    nav_position: tuple[float, float, float]
    nav_yaw: float
    slots: tuple[str, str, str, str]


ZONES = (
    Zone(
        "origin",
        "origin",
        (-10.0, 2.6, 6.0),
        (8.0, 5.2, 7.0),
        (-7.2, 1.65, 6.0),
        1.5707963267948966,
        ("overview", "timeline", "artifact", "media"),
    ),
    Zone(
        "regions",
        "regions",
        (-11.0, 2.6, 0.0),
        (7.0, 5.2, 7.0),
        (-7.8, 1.65, 0.0),
        1.5707963267948966,
        ("map", "compare", "artifact", "media"),
    ),
    Zone(
        "craft",
        "craft",
        (-10.0, 2.6, -6.0),
        (8.0, 5.2, 7.0),
        (-7.2, 1.65, -6.0),
        1.5707963267948966,
        ("process", "tools", "material", "media"),
    ),
    Zone(
        "characters",
        "characters",
        (10.0, 2.6, -6.0),
        (8.0, 5.2, 7.0),
        (7.2, 1.65, -6.0),
        -1.5707963267948966,
        ("hero_001", "hero_002", "catalog", "media"),
    ),
    Zone(
        "heritage",
        "heritage",
        (11.0, 2.6, 0.0),
        (7.0, 5.2, 7.0),
        (7.8, 1.65, 0.0),
        -1.5707963267948966,
        ("person", "archive", "protection", "media"),
    ),
    Zone(
        "ai-lab",
        "ai",
        (10.0, 2.6, 6.0),
        (8.0, 5.2, 7.0),
        (7.2, 1.65, 6.0),
        -1.5707963267948966,
        ("station", "process", "showcase", "explain"),
    ),
)


ANCHOR_FIELDS = (
    "zoneId",
    "slotType",
    "slotIndex",
    "contentGroup",
    "interactionRadius",
)


def anchor_name(zone: Zone, slot: str, index: int = 1) -> str:
    # Character hero slot keys already carry their authored ordinal.
    if slot.rsplit("_", 1)[-1].isdigit():
        return f"ANCHOR_{zone.anchor_prefix}_{slot}"
    return f"ANCHOR_{zone.anchor_prefix}_{slot}_{index:03d}"


def expected_anchor_names() -> tuple[str, ...]:
    return tuple(anchor_name(zone, slot) for zone in ZONES for slot in zone.slots)


def expected_anchor_metadata() -> dict[str, dict[str, str | int]]:
    """Return the authored metadata contract for every runtime anchor."""

    return {
        anchor_name(zone, slot): {
            "zoneId": zone.id,
            "slotType": SLOT_TYPES[zone.id][slot],
            "slotIndex": index,
            "contentGroup": f"{zone.id}:{slot}",
        }
        for zone in ZONES
        for index, slot in enumerate(zone.slots, 1)
    }


OUTPUT_FILENAMES = {
    ("shell", "desktop"): "cloud-shadow-compact-shell-v1.glb",
    ("details", "desktop"): "cloud-shadow-compact-details-v1.glb",
    ("hero", "desktop"): "cloud-shadow-compact-hero-v1.glb",
    # Shell is shared: it is already the always-available low-cost contract.
    ("shell", "mobile"): "cloud-shadow-compact-shell-v1.glb",
    ("details", "mobile"): "cloud-shadow-compact-details-mobile-v1.glb",
    ("hero", "mobile"): "cloud-shadow-compact-hero-mobile-v1.glb",
}

FILE_SIZE_BUDGET_BYTES = {
    ("shell", "desktop"): 10 * 1024 * 1024,
    ("details", "desktop"): 12 * 1024 * 1024,
    ("hero", "desktop"): 6 * 1024 * 1024,
    ("shell", "mobile"): 10 * 1024 * 1024,
    ("details", "mobile"): 4 * 1024 * 1024,
    ("hero", "mobile"): 2 * 1024 * 1024,
}

SLOT_TYPES = {
    "origin": {
        "overview": "text-plaque",
        "timeline": "image-panel",
        "artifact": "vitrine-item",
        "media": "video-screen",
    },
    "regions": {
        "map": "map-layer",
        "compare": "image-panel",
        "artifact": "vitrine-item",
        "media": "video-screen",
    },
    "craft": {
        "process": "image-panel",
        "tools": "vitrine-item",
        "material": "vitrine-item",
        "media": "video-screen",
    },
    "characters": {
        "hero_001": "vitrine-item",
        "hero_002": "vitrine-item",
        "catalog": "image-panel",
        "media": "video-screen",
    },
    "heritage": {
        "person": "image-panel",
        "archive": "text-plaque",
        "protection": "image-panel",
        "media": "video-screen",
    },
    "ai-lab": {
        "station": "ai-station",
        "process": "image-panel",
        "showcase": "image-panel",
        "explain": "text-plaque",
    },
}

SCENE_BUDGETS = {
    "desktop": {
        "triangles": 550_000,
        "mesh_objects": 220,
        "materials": 24,
        "texture_max_dimension": 2048,
    },
    "mobile": {
        "triangles": 280_000,
        "mesh_objects": 140,
        "materials": 18,
        "texture_max_dimension": 1024,
    },
}


def project_root(script_file: str | Path) -> Path:
    """Return the creative-web project root from a compact-gallery script."""

    return Path(script_file).resolve().parents[2]


def source_blend_path(root: Path) -> Path:
    return root / "art-source" / "gallery" / "compact-v1" / f"{PROJECT_SLUG}.blend"


def runtime_model_dir(root: Path) -> Path:
    return root / "public" / "assets" / "models" / "gallery" / "compact-v1"
