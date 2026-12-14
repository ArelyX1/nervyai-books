/**
 * Color estable por carpeta para portadas por defecto (hash de la ruta) y
 * color de texto con mejor contraste.
 */
// Color estable por carpeta para las portadas sin imagen.
export function placeholderLook(path) {
  let h = 0;
  for (let i = 0; i < path.length; i++) h = (h * 31 + path.charCodeAt(i)) >>> 0;
  const hue = h % 360;
  const sat = 55 + ((h >> 8) % 25);
  const light = 52 + ((h >> 16) % 16);
  const [r, g, b] = hslToRgb(hue, sat / 100, light / 100);
  const lum = 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b);
  const white = 1.05 / (lum + 0.05);
  const black = (lum + 0.05) / 0.05;
  return {
    bg: `rgb(${r}, ${g}, ${b})`,
    fg: white >= black ? '#ffffff' : '#0b0b12',
  };
}

function channel(c) {
  const v = c / 255;
  return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
}

function hslToRgb(h, s, l) {
  const c = (1 - Math.abs(2 * l - 1)) * s;
  const x = c * (1 - Math.abs(((h / 60) % 2) - 1));
  const m = l - c / 2;
  let rgb;
  if (h < 60) rgb = [c, x, 0];
  else if (h < 120) rgb = [x, c, 0];
  else if (h < 180) rgb = [0, c, x];
  else if (h < 240) rgb = [0, x, c];
  else if (h < 300) rgb = [x, 0, c];
  else rgb = [c, 0, x];
  return rgb.map((v) => Math.round((v + m) * 255));
}
