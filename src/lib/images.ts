export type RasterImage = {
  contentType: 'image/jpeg' | 'image/png' | 'image/webp';
  extension: 'jpg' | 'png' | 'webp';
};

/**
 * Verify raster image magic bytes instead of trusting the browser-provided MIME
 * type. SVG is intentionally unsupported because it can carry scripts.
 */
export function detectRasterImage(bytes: Uint8Array): RasterImage | null {
  if (bytes.length < 12) return null;

  if (
    bytes[0] === 0xff &&
    bytes[1] === 0xd8 &&
    bytes[2] === 0xff
  ) {
    return {contentType: 'image/jpeg', extension: 'jpg'};
  }

  if (
    bytes[0] === 0x89 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x4e &&
    bytes[3] === 0x47 &&
    bytes[4] === 0x0d &&
    bytes[5] === 0x0a &&
    bytes[6] === 0x1a &&
    bytes[7] === 0x0a
  ) {
    return {contentType: 'image/png', extension: 'png'};
  }

  const riff = String.fromCharCode(...bytes.slice(0, 4));
  const webp = String.fromCharCode(...bytes.slice(8, 12));
  if (riff === 'RIFF' && webp === 'WEBP') {
    return {contentType: 'image/webp', extension: 'webp'};
  }

  return null;
}
