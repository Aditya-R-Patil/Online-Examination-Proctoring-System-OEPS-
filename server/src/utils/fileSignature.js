/**
 * Binary file signature (magic bytes) detection and validation
 * Strictly validates JPEG, PNG, and PDF formats from raw buffer bytes.
 */

const ALLOWED_MIME_TYPES = {
  'image/jpeg': { ext: 'jpg', mime: 'image/jpeg' },
  'image/png': { ext: 'png', mime: 'image/png' },
  'application/pdf': { ext: 'pdf', mime: 'application/pdf' }
};

/**
 * Checks magic byte signatures directly on the buffer
 */
function detectMagicBytes(buffer) {
  if (!buffer || !Buffer.isBuffer(buffer) || buffer.length < 4) {
    return null;
  }

  // 1. JPEG: FF D8 FF
  if (buffer[0] === 0xFF && buffer[1] === 0xD8 && buffer[2] === 0xFF) {
    return { ext: 'jpg', mime: 'image/jpeg' };
  }

  // 2. PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    buffer.length >= 8 &&
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4E &&
    buffer[3] === 0x47 &&
    buffer[4] === 0x0D &&
    buffer[5] === 0x0A &&
    buffer[6] === 0x1A &&
    buffer[7] === 0x0A
  ) {
    return { ext: 'png', mime: 'image/png' };
  }

  // 3. PDF: %PDF- (25 50 44 46 2D)
  if (
    buffer.length >= 5 &&
    buffer[0] === 0x25 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x44 &&
    buffer[3] === 0x46 &&
    buffer[4] === 0x2D
  ) {
    return { ext: 'pdf', mime: 'application/pdf' };
  }

  return null;
}

/**
 * Validates file buffer against whitelisted formats
 * Uses direct binary header inspection and verifies with file-type if possible.
 */
async function validateFileBuffer(buffer) {
  if (!buffer || !Buffer.isBuffer(buffer)) {
    return {
      isValid: false,
      error: 'Invalid file data provided.'
    };
  }

  // Inspect raw binary magic bytes
  const magicResult = detectMagicBytes(buffer);

  if (!magicResult || !ALLOWED_MIME_TYPES[magicResult.mime]) {
    return {
      isValid: false,
      error: 'Invalid file format. Only JPEG, PNG, and PDF files are permitted.'
    };
  }

  // Optional secondary confirmation via dynamic file-type import
  try {
    const { fileTypeFromBuffer } = await import('file-type');
    const ftResult = await fileTypeFromBuffer(buffer);
    if (ftResult && !ALLOWED_MIME_TYPES[ftResult.mime]) {
      return {
        isValid: false,
        error: 'Binary signature mismatch. File format not permitted.'
      };
    }
  } catch {
    // Direct magic-byte analysis remains primary and sufficient
  }

  return {
    isValid: true,
    ext: magicResult.ext,
    mime: magicResult.mime
  };
}

module.exports = {
  detectMagicBytes,
  validateFileBuffer,
  ALLOWED_MIME_TYPES
};
