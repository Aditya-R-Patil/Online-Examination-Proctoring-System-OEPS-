const multer = require('multer');

// Configure Multer to use in-memory buffer storage with strict 5 MB limit
const storage = multer.memoryStorage();

const upload = multer({
  storage,
  limits: {
    fileSize: 5 * 1024 * 1024, // 5 MB strict limit
    files: 1
  }
}).single('idCard');

/**
 * Express middleware wrapper to catch Multer errors gracefully
 */
function uploadCollegeIdFile(req, res, next) {
  upload(req, res, (err) => {
    if (err) {
      if (err instanceof multer.MulterError) {
        if (err.code === 'LIMIT_FILE_SIZE') {
          return res.status(400).json({
            error: 'BadRequest',
            message: 'File size exceeds maximum limit of 5 MB.'
          });
        }
        return res.status(400).json({
          error: 'BadRequest',
          message: 'Upload error: Only a single file under field name "idCard" is accepted.'
        });
      }
      return res.status(400).json({
        error: 'BadRequest',
        message: 'Unable to process uploaded file.'
      });
    }

    if (!req.file) {
      return res.status(400).json({
        error: 'BadRequest',
        message: 'No file uploaded. Please upload a College ID document under field name "idCard".'
      });
    }

    next();
  });
}

module.exports = {
  uploadCollegeIdFile
};
