/**
 * Learn more about light and dark modes:
 * https://docs.expo.dev/guides/color-schemes/
 */

import { Colors } from '@/constants/theme';
import { useColorScheme } from '@/hooks/use-color-scheme';

export function useTheme() {
  const scheme = useColorScheme();
  // The phone can report "light", "dark", "unspecified" or nothing at all: anything but dark uses light.
  const theme = scheme === 'dark' ? 'dark' : 'light';

  return Colors[theme];
}