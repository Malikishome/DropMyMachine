const test = require('node:test');
const assert = require('node:assert/strict');
const sharp = require('sharp');
const {
  processListingPhoto,
  photoObjectPath,
  MAX_UPLOAD_BYTES,
  MAX_WIDTH,
} = require('../utils/photoProcessing');

const solid = (width, height) => sharp({
  create: { width, height, channels: 3, background: { r: 200, g: 60, b: 60 } },
});

test('PNG and WebP inputs come out as JPEG', async () => {
  for (const make of ['png', 'webp']) {
    const input = await solid(300, 200)[make]().toBuffer();
    const result = await processListingPhoto(input);
    assert.equal(result.ok, true);
    assert.equal((await sharp(result.jpeg).metadata()).format, 'jpeg');
  }
});

test('a wide original is downscaled to the max width', async () => {
  const input = await solid(3000, 1500).jpeg().toBuffer();
  const result = await processListingPhoto(input);
  const meta = await sharp(result.jpeg).metadata();
  assert.equal(meta.width, MAX_WIDTH);
  assert.equal(meta.height, 800);
});

test('a small original is not enlarged', async () => {
  const input = await solid(400, 300).jpeg().toBuffer();
  const meta = await sharp((await processListingPhoto(input)).jpeg).metadata();
  assert.equal(meta.width, 400);
});

test('EXIF orientation is applied and the tag is dropped', async () => {
  const input = await solid(400, 200).jpeg().withMetadata({ orientation: 6 }).toBuffer();
  const meta = await sharp((await processListingPhoto(input)).jpeg).metadata();
  assert.equal(meta.width, 200);
  assert.equal(meta.height, 400);
  assert.ok(!meta.orientation || meta.orientation === 1);
});

test('a HEIC buffer gets the HEIC message', async () => {
  const heic = Buffer.concat([
    Buffer.from([0, 0, 0, 24]),
    Buffer.from('ftypheic', 'latin1'),
    Buffer.alloc(16),
  ]);
  const result = await processListingPhoto(heic);
  assert.equal(result.ok, false);
  assert.equal(result.code, 'heic');
  assert.match(result.message, /HEIC/);
});

test('non-image bytes and empty input are rejected', async () => {
  for (const bad of [Buffer.from('definitely not an image'), Buffer.alloc(0), null]) {
    const result = await processListingPhoto(bad);
    assert.equal(result.ok, false);
    assert.equal(result.code, 'unsupported');
  }
});

test('an image over the pixel limit is rejected', async () => {
  const input = await solid(7000, 7000).png({ compressionLevel: 9 }).toBuffer();
  const result = await processListingPhoto(input);
  assert.equal(result.ok, false);
  assert.equal(result.code, 'unsupported');
});

test('the object path is scoped under the owner id', () => {
  assert.equal(photoObjectPath('user-1', 'listing-9'), 'user-1/listing-9.jpg');
});

test('the upload cap is 8 MB', () => {
  assert.equal(MAX_UPLOAD_BYTES, 8 * 1024 * 1024);
});
