# 素材存储（原 Cloud-Shadow canonical asset storage）

> **2026-11-18 现状**：当前由 `server/src/static.js` 直接托管 `/images/**`，素材根默认 `storage/assets/legacy-import`（可用 `.env.local` 的 `ASSET_ROOT` 覆盖）。V2 Assets API（Go 后端）已归档，本文件以下内容为历史说明。

This directory is the only runtime filesystem root used by the V2 Assets API.
Its binary contents are provisioned locally and are intentionally excluded from
Git because the current library is close to 1 GB.

Run from the repository root:

```powershell
pwsh -NoProfile -File scripts/sync-asset-storage.ps1
```

The script copies, without moving or deleting originals:

- `素材/` to `storage/assets/library/`
- `services/backend-legacy/server_resources/` to
  `storage/assets/legacy-import/`

Every copied file is verified with SHA-256. Database migration `011` registers
the canonical `project-asset-storage` provider and archives the old runtime
locations after the canonical copy has been prepared.

`CLOUD_SHADOW_ASSET_STORAGE_ROOT` may override this directory in deployments.
The destination must contain the same `library/` and `legacy-import/` layout.
