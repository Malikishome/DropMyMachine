const sharp = require('sharp');

const MAX_UPLOAD_BYTES = 8 * 1024 * 1024;
const MAX_WIDTH = 1600;
const JPEG_QUALITY = 80;
// Rejects decompression bombs: a tiny file that decodes to a huge bitmap.
const MAX_INPUT_PIXELS = 40 * 1000 * 1000;

const ACCEPTED_FORMATS = ['jpeg', 'png', 'webp'];
const HEIF_BRANDS = ['heic', 'heix', 'hevc', 'hevx', 'heim', 'heis', 'hevm', 'hevs', 'mif1', 'msf1'];

const HEIC_MESSAGE = 'iPhone HEIC photos are not supported yet. Export the photo as JPEG, or set the camera to Most Compatible, then try again.';
const UNSUPPORTED_MESSAGE = 'That file is not a supported image. Upload a JPEG, PNG or WebP photo.';

const failure = (code, message) => ({ ok: false, code, message });

function isHeif(buffer) {
  if (buffer.length < 12 || buffer.toString('latin1', 4, 8) !== 'ftyp') {return false;}
  return HEIF_BRANDS.includes(buffer.toString('latin1', 8, 12));
}

async function readFormat(buffer) {
  try {
    const { format } = await sharp(buffer, { limitInputPixels: MAX_INPUT_PIXELS }).metadata();
    return format;
  } catch {
    return null;
  }
}

async function processListingPhoto(buffer) {
  if (!Buffer.isBuffer(buffer) || buffer.length === 0) {
    return failure('unsupported', UNSUPPORTED_MESSAGE);
  }
  if (isHeif(buffer)) {return failure('heic', HEIC_MESSAGE);}

  const format = await readFormat(buffer);
  if (!ACCEPTED_FORMATS.includes(format)) {
    return failure('unsupported', UNSUPPORTED_MESSAGE);
  }

  try {
    const jpeg = await sharp(buffer, { limitInputPixels: MAX_INPUT_PIXELS })
      .rotate()
      .resize({ width: MAX_WIDTH, withoutEnlargement: true })
      .jpeg({ quality: JPEG_QUALITY })
      .toBuffer();
    return { ok: true, jpeg };
  } catch {
    return failure('unsupported', UNSUPPORTED_MESSAGE);
  }
}

const photoObjectPath = (userId, listingId) => `${userId}/${listingId}.jpg`;

module.exports = { processListingPhoto, photoObjectPath, MAX_UPLOAD_BYTES, MAX_WIDTH };
