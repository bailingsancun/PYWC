/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_CONTENT_ACCESS_MODE?: 'internal_preview' | 'public_release'
}

interface ImportMeta {
  readonly env: ImportMetaEnv
}
