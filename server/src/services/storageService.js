const fs = require('fs');
const path = require('path');
const { v4: uuidv4 } = require('uuid');

const STORAGE_DIR = path.resolve(__dirname, '../../storage/college_ids');

// Ensure storage directory exists
if (!fs.existsSync(STORAGE_DIR)) {
  fs.mkdirSync(STORAGE_DIR, { recursive: true });
}

/**
 * Saves a file buffer to private disk storage with a randomized UUIDv4 filename
 * @param {Buffer} buffer - File binary buffer
 * @param {string} extension - Server-validated extension (jpg, png, pdf)
 * @returns {Promise<string>} Saved filename
 */
async function saveCollegeIdFile(buffer, extension) {
  const allowedExtensions = ['jpg', 'png', 'pdf'];
  if (!allowedExtensions.includes(extension)) {
    throw new Error(`Unsupported file extension: ${extension}`);
  }

  const filename = `${uuidv4()}.${extension}`;
  const filePath = path.join(STORAGE_DIR, filename);

  await fs.promises.writeFile(filePath, buffer);
  return filename;
}

/**
 * Safely deletes a file from private storage
 * @param {string} filename - Filename to delete
 * @returns {Promise<boolean>} True if deleted, false if file did not exist
 */
async function deleteCollegeIdFile(filename) {
  if (!filename || typeof filename !== 'string') {
    return false;
  }

  const safeFilename = path.basename(filename);
  const filePath = path.join(STORAGE_DIR, safeFilename);

  try {
    await fs.promises.unlink(filePath);
    return true;
  } catch (error) {
    if (error.code === 'ENOENT') {
      return false; // File did not exist
    }
    console.error('[StorageService] Error deleting file:', error.code);
    return false;
  }
}

/**
 * Resolves safe absolute path for a private college ID file
 * @param {string} filename
 * @returns {string} Absolute path
 */
function getCollegeIdFilePath(filename) {
  if (!filename || typeof filename !== 'string') {
    return null;
  }
  const safeFilename = path.basename(filename);
  return path.join(STORAGE_DIR, safeFilename);
}

/**
 * Checks whether a file exists in private storage
 * @param {string} filename
 * @returns {boolean}
 */
function collegeIdFileExists(filename) {
  const filePath = getCollegeIdFilePath(filename);
  return filePath ? fs.existsSync(filePath) : false;
}

module.exports = {
  STORAGE_DIR,
  saveCollegeIdFile,
  deleteCollegeIdFile,
  getCollegeIdFilePath,
  collegeIdFileExists
};
