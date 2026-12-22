import { describe, expect, it } from 'vitest';
import { MAX_PHOTO_BYTES, validatePhotoFile } from '../src/listingPhoto.js';

const file = (name, type, size = 1000) => ({ name, type, size });

describe('validatePhotoFile', () => {
  it.each([
    ['a.jpg', 'image/jpeg'],
    ['a.png', 'image/png'],
    ['a.webp', 'image/webp'],
  ])('accepts %s', (name, type) => {
    expect(validatePhotoFile(file(name, type))).toBeNull();
  });

  it('rejects HEIC by type', () => {
    expect(validatePhotoFile(file('a.jpg', 'image/heic'))).toMatch(/HEIC/);
  });

  it('rejects HEIC by extension when the type is empty', () => {
    expect(validatePhotoFile(file('IMG_1.HEIC', ''))).toMatch(/HEIC/);
  });

  it('rejects text and PDF files', () => {
    expect(validatePhotoFile(file('a.txt', 'text/plain'))).toMatch(/not a supported image/);
    expect(validatePhotoFile(file('a.pdf', 'application/pdf'))).toMatch(/not a supported image/);
  });

  it('allows exactly 8 MB and rejects one byte more', () => {
    expect(validatePhotoFile(file('a.jpg', 'image/jpeg', MAX_PHOTO_BYTES))).toBeNull();
    expect(validatePhotoFile(file('a.jpg', 'image/jpeg', MAX_PHOTO_BYTES + 1))).toMatch(/too large/);
  });

  it('rejects an empty file', () => {
    expect(validatePhotoFile(file('a.jpg', 'image/jpeg', 0))).toMatch(/empty/);
  });

  it('asks for a photo when given null', () => {
    expect(validatePhotoFile(null)).toMatch(/Choose a photo/);
  });
});
