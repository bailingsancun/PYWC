import {
  Hct,
  MaterialDynamicColors,
  SchemeTonalSpot,
  argbFromHex,
  hexFromArgb,
} from '@material/material-color-utilities'
import { alpha, createTheme, type Theme } from '@mui/material/styles'

export const CLOUD_SHADOW_SEED = '#8b2e2e'

const roleNames = [
  'background',
  'onBackground',
  'surface',
  'surfaceDim',
  'surfaceBright',
  'surfaceContainerLowest',
  'surfaceContainerLow',
  'surfaceContainer',
  'surfaceContainerHigh',
  'surfaceContainerHighest',
  'onSurface',
  'surfaceVariant',
  'onSurfaceVariant',
  'outline',
  'outlineVariant',
  'inverseSurface',
  'inverseOnSurface',
  'shadow',
  'scrim',
  'surfaceTint',
  'primary',
  'onPrimary',
  'primaryContainer',
  'onPrimaryContainer',
  'inversePrimary',
  'primaryFixed',
  'primaryFixedDim',
  'onPrimaryFixed',
  'onPrimaryFixedVariant',
  'secondary',
  'onSecondary',
  'secondaryContainer',
  'onSecondaryContainer',
  'secondaryFixed',
  'secondaryFixedDim',
  'onSecondaryFixed',
  'onSecondaryFixedVariant',
  'tertiary',
  'onTertiary',
  'tertiaryContainer',
  'onTertiaryContainer',
  'error',
  'onError',
  'errorContainer',
  'onErrorContainer',
] as const

export type MaterialRole = (typeof roleNames)[number]
export type CloudShadowColorScheme = Record<MaterialRole, string>

const toCssName = (name: string) => name.replace(/[A-Z]/g, (letter) => `-${letter.toLowerCase()}`)

export function normalizeSeedColor(value: string) {
  const normalized = value.trim()
  return /^#[0-9a-f]{6}$/i.test(normalized) ? normalized.toLowerCase() : CLOUD_SHADOW_SEED
}

export function createCloudShadowScheme(seedColor: string, dark: boolean): CloudShadowColorScheme {
  const source = Hct.fromInt(argbFromHex(normalizeSeedColor(seedColor)))
  const scheme = new SchemeTonalSpot(source, dark, 0, '2021')
  const dynamicColors = new MaterialDynamicColors()
  return Object.fromEntries(roleNames.map((roleName) => {
    const colorFactory = dynamicColors[roleName] as unknown as () => { getArgb: (value: SchemeTonalSpot) => number }
    return [roleName, hexFromArgb(colorFactory.call(dynamicColors).getArgb(scheme))]
  })) as CloudShadowColorScheme
}

export function applyCloudShadowCssVariables(
  colors: CloudShadowColorScheme,
  target: HTMLElement = document.documentElement,
) {
  for (const roleName of roleNames) {
    target.style.setProperty(`--cs-sys-color-${toCssName(roleName)}`, colors[roleName])
  }
  target.style.setProperty('--cs-sys-color-surface-low', colors.surfaceContainerLow)
  target.style.setProperty('--cs-sys-color-surface-high', colors.surfaceContainerHigh)
  target.style.setProperty('--cs-sys-color-jade', colors.secondary)
  target.style.setProperty('--cs-sys-color-deep-jade', colors.onSecondaryContainer)
}

export function cloudShadowCssVariables(colors: CloudShadowColorScheme) {
  const variables: Record<string, string> = {}
  for (const roleName of roleNames) {
    variables[`--cs-sys-color-${toCssName(roleName)}`] = colors[roleName]
  }
  variables['--cs-sys-color-surface-low'] = colors.surfaceContainerLow
  variables['--cs-sys-color-surface-high'] = colors.surfaceContainerHigh
  variables['--cs-sys-color-jade'] = colors.secondary
  variables['--cs-sys-color-deep-jade'] = colors.onSecondaryContainer
  return variables
}

export function createCloudShadowTheme(colors: CloudShadowColorScheme, dark: boolean): Theme {
  return createTheme({
    palette: {
      mode: dark ? 'dark' : 'light',
      primary: {
        main: colors.primary,
        contrastText: colors.onPrimary,
      },
      secondary: {
        main: colors.secondary,
        contrastText: colors.onSecondary,
      },
      error: {
        main: colors.error,
        contrastText: colors.onError,
      },
      background: {
        default: colors.background,
        paper: colors.surfaceContainerLow,
      },
      text: {
        primary: colors.onSurface,
        secondary: colors.onSurfaceVariant,
      },
      divider: colors.outlineVariant,
      action: {
        hover: alpha(colors.onSurface, 0.08),
        selected: alpha(colors.primary, 0.12),
      },
    },
    shape: {
      borderRadius: 12,
    },
    typography: {
      fontFamily: 'var(--cs-sys-font-body)',
      button: {
        textTransform: 'none',
        fontWeight: 700,
        letterSpacing: 0,
      },
    },
    components: {
      MuiCssBaseline: {
        styleOverrides: {
          body: {
            backgroundColor: colors.background,
            color: colors.onSurface,
          },
        },
      },
      MuiButton: {
        defaultProps: {
          disableElevation: true,
        },
        styleOverrides: {
          root: {
            minHeight: 48,
            borderRadius: 999,
            paddingInline: 24,
          },
        },
      },
      MuiIconButton: {
        styleOverrides: {
          root: {
            width: 44,
            height: 44,
            borderRadius: 999,
          },
        },
      },
      MuiToggleButton: {
        styleOverrides: {
          root: {
            borderRadius: 999,
          },
        },
      },
      MuiToggleButtonGroup: {
        styleOverrides: {
          root: {
            borderRadius: 999,
          },
        },
      },
      MuiOutlinedInput: {
        styleOverrides: {
          root: {
            borderRadius: 12,
          },
        },
      },
      MuiAlert: {
        styleOverrides: {
          root: {
            borderRadius: 16,
          },
        },
      },
      MuiDrawer: {
        styleOverrides: {
          paper: {
            backgroundColor: colors.surfaceContainerLow,
            backgroundImage: 'none',
            borderRadius: '0 28px 28px 0',
          },
        },
      },
      MuiDialog: {
        styleOverrides: {
          paper: {
            backgroundImage: 'none',
            borderRadius: 28,
          },
        },
      },
    },
  })
}

export function buildCloudShadowTheme(seedColor: string, dark: boolean) {
  const colors = createCloudShadowScheme(seedColor, dark)
  return { colors, theme: createCloudShadowTheme(colors, dark) }
}
