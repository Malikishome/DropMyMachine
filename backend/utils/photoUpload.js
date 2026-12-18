const multer = require('multer');
const { MAX_UPLOAD_BYTES } = require('./photoProcessing');

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_UPLOAD_BYTES, files: 1 },
}).single('photo');

// Runs multer and turns its errors into the route's { message } responses.
function parsePhotoUpload(req, res, next) {
  upload(req, res, (err) => {
    if (!err) {
      if (!req.file) {return res.status(400).json({ message: 'Attach a photo in the "photo" field' });}
      return next();
    }
    if (err.code === 'LIMIT_FILE_SIZE') {
      return res.status(413).json({ message: 'That photo is too large. The limit is 8 MB.' });
    }
    if (err instanceof multer.MulterError) {
      return res.status(400).json({ message: 'Attach a single photo in the "photo" field' });
    }
    console.error('Error reading photo upload:', err);
    return res.status(400).json({ message: 'Could not read the upload' });
  });
}

module.exports = { parsePhotoUpload };
