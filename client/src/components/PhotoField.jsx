import { useEffect, useRef, useState } from 'react';
import { PHOTO_ACCEPT, validatePhotoFile } from '../listingPhoto.js';

const buttonClass =
  'rounded-control border border-border px-3 py-1.5 text-xs font-semibold text-muted hover:text-text focus:outline-none focus-visible:ring-2 focus-visible:ring-accent disabled:opacity-55';

// onChange receives null (no change), { file } (upload) or { remove: true }.
function PhotoField({ existingUrl, onChange, disabled }) {
  const inputRef = useRef(null);
  const [picked, setPicked] = useState(null);
  const [removed, setRemoved] = useState(false);
  const [error, setError] = useState(null);
  const pickedUrlRef = useRef(null);

  useEffect(
    () => () => {
      if (pickedUrlRef.current) URL.revokeObjectURL(pickedUrlRef.current);
    },
    [],
  );

  const releasePicked = () => {
    if (pickedUrlRef.current) URL.revokeObjectURL(pickedUrlRef.current);
    pickedUrlRef.current = null;
  };

  const handleFile = (event) => {
    const file = event.target.files[0];
    event.target.value = '';
    if (!file) return;
    const problem = validatePhotoFile(file);
    setError(problem);
    if (problem) return;
    releasePicked();
    pickedUrlRef.current = URL.createObjectURL(file);
    setPicked({ file, url: pickedUrlRef.current });
    setRemoved(false);
    onChange({ file });
  };

  const handleRemove = () => {
    releasePicked();
    setPicked(null);
    setError(null);
    const removeExisting = Boolean(existingUrl);
    setRemoved(removeExisting);
    onChange(removeExisting ? { remove: true } : null);
  };

  const shownUrl = picked ? picked.url : removed ? null : existingUrl;

  return (
    <div>
      <span className="block text-xs font-semibold uppercase tracking-wide text-muted mb-1.5">
        Photo
        <span className="ml-1 normal-case font-normal text-faint">(optional)</span>
      </span>
      <div className="flex items-center gap-4">
        <div className="flex h-24 w-40 shrink-0 items-center justify-center overflow-hidden rounded-control border border-dashed border-border bg-input-bg">
          {shownUrl ? (
            <img src={shownUrl} alt="Listing preview" className="h-full w-full object-cover" />
          ) : (
            <span className="text-xs text-faint">No photo</span>
          )}
        </div>
        <div className="flex flex-col items-start gap-2">
          <input
            ref={inputRef}
            type="file"
            accept={PHOTO_ACCEPT}
            onChange={handleFile}
            className="hidden"
            aria-label="Choose listing photo"
          />
          <button
            type="button"
            onClick={() => inputRef.current.click()}
            disabled={disabled}
            className={buttonClass}
          >
            {shownUrl ? 'Replace' : 'Add photo'}
          </button>
          {shownUrl && (
            <button type="button" onClick={handleRemove} disabled={disabled} className={buttonClass}>
              Remove
            </button>
          )}
        </div>
      </div>
      <p className="text-xs text-faint mt-1.5">
        Landscape photos work best. Listing cards show a wide, short crop.
      </p>
      {error && <p className="text-xs text-danger mt-1">{error}</p>}
    </div>
  );
}

export default PhotoField;
