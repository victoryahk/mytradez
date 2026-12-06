export type ColorScheme = 'dark' | 'light';

export type Palette = {
  background: string;
  card: string;
  text: string;
  muted: string;
  border: string;
  accent: string;
  accentText: string;
  positive: string;
  negative: string;
};

export const palettes: Record<ColorScheme, Palette> = {
  dark: {
    background: '#121510',
    card: '#1C2218',
    text: '#F4F1E8',
    muted: '#A7A898',
    border: '#2E3528',
    accent: '#D6A15E',
    accentText: '#1A140C',
    positive: '#B7D7A8',
    negative: '#F0A097',
  },
  light: {
    background: '#F6F3EC',
    card: '#FFFCF7',
    text: '#1C1A16',
    muted: '#5E5A52',
    border: '#E3DDD2',
    accent: '#8C5E2A',
    accentText: '#FFFCF7',
    positive: '#1B6B34',
    negative: '#9E342C',
  },
};
