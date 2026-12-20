/**
 * The Monday's look, the same as the ordering website: brand greens (700 and
 * darker under white text, for contrast), the logo's coffee brown, warm greys,
 * and the Manrope font.
 */
export const colors = {
  brand50: '#f4f9ee',
  brand100: '#e6f2d8',
  brand500: '#86bc55',
  brand700: '#4f7a1a',
  brand800: '#3d5f14',
  cocoa500: '#975b3a',
  white: '#ffffff',
  stone50: '#fafaf9',
  stone100: '#f5f5f4',
  stone200: '#e7e5e4',
  stone300: '#d6d3d1',
  stone500: '#78716c',
  stone600: '#57534e',
  stone700: '#44403c',
  stone900: '#1c1917',
  red50: '#fef2f2',
  red200: '#fecaca',
  red700: '#b91c1c',
  amber50: '#fffbeb',
  amber800: '#92400e',
} as const

export const fonts = {
  regular: 'Manrope_400Regular',
  semibold: 'Manrope_600SemiBold',
  bold: 'Manrope_700Bold',
  extrabold: 'Manrope_800ExtraBold',
} as const

export const space = { xs: 4, sm: 8, md: 12, lg: 16, xl: 24, xxl: 32 } as const
export const radius = { md: 12, lg: 16, xl: 24, full: 999 } as const
