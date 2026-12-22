export const PHOTO_ACCEPT = 'image/jpeg,image/png,image/webp';
export const MAX_PHOTO_BYTES = 8 * 1024 * 1024;

const ALLOWED_TYPES = PHOTO_ACCEPT.split(',');
const HEIC_PATTERN = /\.(heic|heif)$/i;

const HEIC_MESSAGE =
  'iPhone HEIC photos are not supported yet. Export the photo as JPEG, or set the camera to Most Compatible, then try again.';
const UNSUPPORTED_MESSAGE =
  'That file is not a supported image. Upload a JPEG, PNG or WebP photo.';
const TOO_LARGE_MESSAGE = 'That photo is too large. The limit is 8 MB.';

function isHeic(file) {
  return /^image\/hei[cf]$/i.test(file.type) || HEIC_PATTERN.test(file.name || '');
}

export function validatePhotoFile(file) {
  if (!file) {return 'Choose a photo to upload.';}
  if (isHeic(file)) {return HEIC_MESSAGE;}
  if (!ALLOWED_TYPES.includes(file.type)) {return UNSUPPORTED_MESSAGE;}
  if (file.size === 0) {return 'That file is empty. Choose a different photo.';}
  if (file.size > MAX_PHOTO_BYTES) {return TOO_LARGE_MESSAGE;}
  return null;
}
