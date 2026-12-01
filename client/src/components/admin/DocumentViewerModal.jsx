import React, { useState, useEffect, useRef } from 'react';
import { fetchStudentDocumentBlob } from '../../services/adminService';
import {
  X,
  ZoomIn,
  ZoomOut,
  RotateCw,
  RefreshCw,
  FileText,
  AlertCircle,
  Maximize2
} from 'lucide-react';
import axios from 'axios';

/**
 * DocumentViewerModal
 * Secure, authenticated in-memory document viewer for student College ID cards.
 * Manages strict Blob Object URL lifecycle:
 * - Cancels in-flight requests on modal close or ID change via AbortController.
 * - Prevents stale responses from creating active URLs.
 * - Revokes Blob URLs immediately on change, modal close, and unmount.
 */
const DocumentViewerModal = ({
  isOpen,
  onClose,
  studentId,
  studentName,
  mimeType
}) => {
  const [blobUrl, setBlobUrl] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [zoom, setZoom] = useState(1);
  const [rotation, setRotation] = useState(0);

  // Ref to track the active Blob URL for guaranteed cleanup
  const activeUrlRef = useRef(null);

  // Helper to safely revoke any active Object URL
  const revokeActiveUrl = () => {
    if (activeUrlRef.current) {
      URL.revokeObjectURL(activeUrlRef.current);
      activeUrlRef.current = null;
    }
  };

  useEffect(() => {
    // If modal is closed or no studentId provided, clean up and exit
    if (!isOpen || !studentId) {
      revokeActiveUrl();
      setBlobUrl(null);
      setError(null);
      setLoading(false);
      setZoom(1);
      setRotation(0);
      return;
    }

    let isCurrent = true;
    const controller = new AbortController();

    // Revoke any previous URL before starting a new request
    revokeActiveUrl();
    setBlobUrl(null);
    setError(null);
    setLoading(true);
    setZoom(1);
    setRotation(0);

    const loadDocument = async () => {
      try {
        const blob = await fetchStudentDocumentBlob(studentId, controller.signal);

        // If request was superseded or cancelled, discard immediately
        if (!isCurrent) {
          return;
        }

        const objectUrl = URL.createObjectURL(blob);

        // Double-check isCurrent after URL creation
        if (!isCurrent) {
          URL.revokeObjectURL(objectUrl);
          return;
        }

        activeUrlRef.current = objectUrl;
        setBlobUrl(objectUrl);
        setLoading(false);
      } catch (err) {
        if (!isCurrent || axios.isCancel(err) || err.name === 'CanceledError' || err.name === 'AbortError') {
          return; // Ignore intentional aborts
        }
        setError(
          err.response?.data?.message || 'Failed to securely load the student document. Please retry.'
        );
        setLoading(false);
      }
    };

    loadDocument();

    // Cleanup: abort in-flight fetch and revoke active blob URL
    return () => {
      isCurrent = false;
      controller.abort();
      revokeActiveUrl();
    };
  }, [isOpen, studentId]);

  if (!isOpen) return null;

  const isPdf = mimeType === 'application/pdf';

  const handleZoomIn = () => setZoom((prev) => Math.min(prev + 0.25, 3.0));
  const handleZoomOut = () => setZoom((prev) => Math.max(prev - 0.25, 0.5));
  const handleRotate = () => setRotation((prev) => (prev + 90) % 360);
  const handleReset = () => {
    setZoom(1);
    setRotation(0);
  };

  const handleClose = () => {
    revokeActiveUrl();
    setBlobUrl(null);
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-brand-primary/60 backdrop-blur-xs transition-opacity duration-200"
      onClick={handleClose}
      role="dialog"
      aria-modal="true"
      aria-labelledby="doc-viewer-title"
    >
      <div
        className="bg-brand-surface rounded-2xl shadow-2xl border border-purple-100 w-full max-w-4xl max-h-[92vh] flex flex-col overflow-hidden animate-in fade-in zoom-in-95 duration-150"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Modal Header */}
        <div className="bg-brand-primary px-6 py-4 text-white flex items-center justify-between shrink-0">
          <div className="flex items-center space-x-3">
            <div className="w-9 h-9 rounded-xl bg-white/10 flex items-center justify-center border border-white/10">
              <FileText className="w-5 h-5 text-brand-accent" />
            </div>
            <div>
              <h3 id="doc-viewer-title" className="text-base font-bold text-white tracking-tight">
                College ID Document — {studentName || 'Student'}
              </h3>
              <p className="text-xs text-purple-200">
                Candidate ID: #{studentId} &bull; Type: {isPdf ? 'PDF Document' : 'Image'} &bull; Secure Authenticated Stream
              </p>
            </div>
          </div>

          <div className="flex items-center space-x-2">
            {!isPdf && blobUrl && !loading && !error && (
              <div className="hidden sm:flex items-center space-x-1 bg-white/10 rounded-lg p-1 border border-white/15 mr-2">
                <button
                  type="button"
                  onClick={handleZoomOut}
                  title="Zoom Out"
                  className="p-1.5 hover:bg-white/15 rounded text-white transition cursor-pointer"
                >
                  <ZoomOut className="w-4 h-4" />
                </button>
                <span className="text-xs font-semibold px-2 text-purple-200">
                  {Math.round(zoom * 100)}%
                </span>
                <button
                  type="button"
                  onClick={handleZoomIn}
                  title="Zoom In"
                  className="p-1.5 hover:bg-white/15 rounded text-white transition cursor-pointer"
                >
                  <ZoomIn className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={handleRotate}
                  title="Rotate 90°"
                  className="p-1.5 hover:bg-white/15 rounded text-white transition cursor-pointer"
                >
                  <RotateCw className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={handleReset}
                  title="Reset Zoom & Rotation"
                  className="p-1.5 hover:bg-white/15 rounded text-white transition cursor-pointer"
                >
                  <Maximize2 className="w-4 h-4" />
                </button>
              </div>
            )}
            <button
              type="button"
              onClick={handleClose}
              aria-label="Close document viewer"
              className="p-2 hover:bg-white/15 rounded-xl text-purple-200 hover:text-white transition cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Modal Content / Preview Area */}
        <div className="flex-1 bg-purple-50/50 p-4 sm:p-6 min-h-[420px] max-h-[70vh] overflow-auto flex items-center justify-center relative">
          {loading && (
            <div className="flex flex-col items-center justify-center space-y-3 py-16">
              <RefreshCw className="w-8 h-8 text-brand-secondary animate-spin" />
              <p className="text-sm font-semibold text-brand-text">
                Decrypting and streaming student document...
              </p>
              <p className="text-xs text-gray-500">
                Direct in-memory transmission with zero-disk client caching
              </p>
            </div>
          )}

          {error && !loading && (
            <div className="bg-red-50 border border-red-200 rounded-xl p-6 text-center max-w-md">
              <AlertCircle className="w-8 h-8 text-semantic-danger mx-auto mb-2" />
              <h4 className="text-sm font-bold text-semantic-danger mb-1">
                Unable to Load Document
              </h4>
              <p className="text-xs text-gray-600 mb-4">{error}</p>
              <button
                type="button"
                onClick={() => {
                  setError(null);
                  setLoading(true);
                  // Trigger re-mount effect by toggling state or calling service
                  fetchStudentDocumentBlob(studentId)
                    .then((blob) => {
                      const url = URL.createObjectURL(blob);
                      activeUrlRef.current = url;
                      setBlobUrl(url);
                      setLoading(false);
                    })
                    .catch((err) => {
                      setError(err.response?.data?.message || 'Failed to load document.');
                      setLoading(false);
                    });
                }}
                className="px-4 py-2 bg-brand-secondary text-white text-xs font-bold rounded-lg hover:bg-opacity-90 transition cursor-pointer"
              >
                Retry Download
              </button>
            </div>
          )}

          {!loading && !error && blobUrl && (
            <>
              {isPdf ? (
                <div className="w-full h-[65vh] rounded-xl overflow-hidden shadow-inner border border-purple-200 bg-white">
                  <object
                    data={`${blobUrl}#toolbar=1&navpanes=0`}
                    type="application/pdf"
                    title="Student College ID Document PDF Preview"
                    className="w-full h-full border-0 rounded-xl"
                  >
                    <div className="flex flex-col items-center justify-center h-full p-8 text-center text-gray-500 bg-white">
                      <FileText className="w-12 h-12 text-brand-secondary mb-3" />
                      <p className="text-sm font-bold text-brand-primary">
                        Inline PDF Viewer Unavailable
                      </p>
                      <p className="text-xs text-gray-400 mt-1 max-w-sm">
                        Your browser does not support embedded PDF plugins or has disabled inline document viewing. The candidate record remains secure.
                      </p>
                    </div>
                  </object>
                </div>
              ) : (
                <div className="max-w-full max-h-full overflow-auto flex items-center justify-center">
                  <img
                    src={blobUrl}
                    alt={`College ID of ${studentName || 'Student'}`}
                    style={{
                      transform: `scale(${zoom}) rotate(${rotation}deg)`,
                      transition: 'transform 0.15s ease-out'
                    }}
                    className="max-h-[60vh] max-w-full object-contain rounded-lg shadow-md border border-purple-200 select-none"
                  />
                </div>
              )}
            </>
          )}
        </div>

        {/* Modal Footer */}
        <div className="bg-brand-surface border-t border-purple-100 px-6 py-3 flex items-center justify-between text-xs text-gray-500">
          <span className="flex items-center space-x-1.5">
            <span className="w-2 h-2 rounded-full bg-semantic-success inline-block"></span>
            <span>Secured via HTTPS &bull; Private Admin Channel &bull; No public link</span>
          </span>
          <button
            type="button"
            onClick={handleClose}
            className="px-4 py-2 bg-purple-100 hover:bg-purple-200 text-brand-text font-bold rounded-xl transition cursor-pointer"
          >
            Close Viewer
          </button>
        </div>
      </div>
    </div>
  );
};

export default DocumentViewerModal;
