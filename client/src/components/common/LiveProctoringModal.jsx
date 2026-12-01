import React, { useState, useEffect, useRef, useCallback } from 'react';
import { getSocket } from '../../services/socketService';
import {
  X,
  Video,
  VideoOff,
  Mic,
  MicOff,
  Users,
  ShieldAlert,
  Radio,
  RefreshCw,
  Volume2,
  VolumeX,
  CheckCircle,
  AlertTriangle,
  WifiOff
} from 'lucide-react';

const ICE_SERVERS = {
  iceServers: [
    { urls: 'stun:stun.l.google.com:19302' },
    { urls: 'stun:stun1.l.google.com:19302' }
  ]
};

// Sub-component for individual candidate video tile
const CandidateVideoTile = ({ student, isAudioMuted, toggleAudioMute }) => {
  const videoRef = useRef(null);

  useEffect(() => {
    if (videoRef.current && student.stream) {
      videoRef.current.srcObject = student.stream;
    }
  }, [student.stream]);

  const hasInfractions = (student.infractions && student.infractions.length > 0) || (student.infractionCount > 0);

  return (
    <div className="bg-slate-900 rounded-2xl overflow-hidden border border-slate-800 flex flex-col justify-between relative shadow-lg group">
      {/* Video stream container */}
      <div className="relative aspect-video bg-black flex items-center justify-center overflow-hidden">
        {student.stream && student.camActive !== false ? (
          <video
            ref={videoRef}
            autoPlay
            playsInline
            muted={isAudioMuted}
            className="w-full h-full object-cover"
          />
        ) : (
          <div className="flex flex-col items-center justify-center text-slate-500 space-y-2 p-4 text-center">
            <VideoOff className="w-8 h-8 text-slate-600 animate-pulse" />
            <span className="text-xs font-semibold">
              {student.status === 'submitted'
                ? 'Examination Submitted'
                : student.camActive === false
                ? 'Camera Feed Disabled / Permission Denied'
                : student.status === 'offline'
                ? 'Candidate Offline'
                : 'Connecting Video Stream...'}
            </span>
          </div>
        )}

        {/* Top Floating Status Overlay */}
        <div className="absolute top-2.5 left-2.5 right-2.5 flex items-center justify-between pointer-events-none">
          <div className="flex items-center space-x-1.5">
            {student.status === 'submitted' ? (
              <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-blue-500/90 text-white backdrop-blur-sm flex items-center gap-1 shadow-sm">
                <CheckCircle className="w-3 h-3" />
                <span>SUBMITTED</span>
              </span>
            ) : student.status === 'offline' ? (
              <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-slate-600/90 text-slate-200 backdrop-blur-sm flex items-center gap-1 shadow-sm">
                <WifiOff className="w-3 h-3" />
                <span>OFFLINE</span>
              </span>
            ) : student.camActive === false ? (
              <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-500/90 text-white backdrop-blur-sm flex items-center gap-1 shadow-sm">
                <VideoOff className="w-3 h-3" />
                <span>CAMERA OFF</span>
              </span>
            ) : (
              <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-500/90 text-white backdrop-blur-sm flex items-center gap-1 shadow-sm">
                <span className="w-1.5 h-1.5 rounded-full bg-white animate-ping" />
                <span>LIVE</span>
              </span>
            )}
          </div>

          <div className="flex items-center space-x-1">
            {student.micActive === false && (
              <span className="p-1 rounded-md bg-amber-500/90 text-white shadow-sm" title="Mic Muted / Off">
                <MicOff className="w-3 h-3" />
              </span>
            )}
            {student.camActive === false && (
              <span className="p-1 rounded-md bg-rose-500/90 text-white shadow-sm" title="Camera Disabled">
                <VideoOff className="w-3 h-3" />
              </span>
            )}
            {hasInfractions && (
              <span className="px-1.5 py-0.5 rounded-md bg-rose-600/90 text-white text-[10px] font-bold flex items-center gap-1 shadow-sm" title="Infractions recorded">
                <ShieldAlert className="w-3 h-3" />
                <span>{student.infractionCount || student.infractions?.length}</span>
              </span>
            )}
          </div>
        </div>

        {/* Audio Mute/Unmute Overlay Control for Supervisor */}
        {student.stream && (
          <button
            onClick={() => toggleAudioMute(student.studentId)}
            className="absolute bottom-2.5 right-2.5 p-1.5 rounded-lg bg-black/60 hover:bg-black/80 text-white transition backdrop-blur-sm cursor-pointer"
            title={isAudioMuted ? 'Unmute candidate audio' : 'Mute audio'}
          >
            {isAudioMuted ? <VolumeX className="w-3.5 h-3.5" /> : <Volume2 className="w-3.5 h-3.5 text-emerald-400" />}
          </button>
        )}

        {/* Recent Telemetry Alert Pill */}
        {student.recentTelemetry && (
          <div className="absolute bottom-2.5 left-2.5 max-w-[80%] px-2 py-0.5 rounded-md bg-rose-950/90 border border-rose-500/40 text-[10px] font-bold text-rose-200 truncate backdrop-blur-sm animate-pulse">
            {student.recentTelemetry}
          </div>
        )}
      </div>

      {/* Candidate Footer Information */}
      <div className="p-3 bg-slate-900/95 border-t border-slate-800 flex items-center justify-between">
        <div className="min-w-0 pr-2">
          <p className="text-xs font-bold text-white truncate">{student.name}</p>
          <p className="text-[10px] text-slate-400 truncate">{student.email}</p>
        </div>
      </div>
    </div>
  );
};

export const LiveProctoringModal = ({ isOpen, exam, onClose, userRole }) => {
  const [candidates, setCandidates] = useState(new Map());
  const [loading, setLoading] = useState(true);
  const [mutedAudios, setMutedAudios] = useState({});
  const [socketConnected, setSocketConnected] = useState(false);

  const peerConnectionsRef = useRef(new Map()); // studentSocketId => RTCPeerConnection
  const socketRef = useRef(null);

  const upsertCandidate = useCallback((studentId, data) => {
    setCandidates((prev) => {
      const next = new Map(prev);
      const existing = next.get(studentId) || {};
      next.set(studentId, { ...existing, ...data });
      return next;
    });
  }, []);

  // WebRTC: Supervisor initiates offer to student socket
  const initiateOffer = useCallback(async (studentSocketId, studentId, socket, examId) => {
    if (!studentSocketId) return;

    try {
      if (peerConnectionsRef.current.has(studentSocketId)) {
        peerConnectionsRef.current.get(studentSocketId).close();
      }

      const pc = new RTCPeerConnection(ICE_SERVERS);
      peerConnectionsRef.current.set(studentSocketId, pc);

      pc.ontrack = (event) => {
        if (event.streams && event.streams[0]) {
          upsertCandidate(studentId, {
            stream: event.streams[0],
            status: 'live'
          });
        }
      };

      pc.onicecandidate = (event) => {
        if (event.candidate) {
          socket.emit('ice_candidate', {
            target_socket_id: studentSocketId,
            candidate: event.candidate,
            exam_id: examId
          });
        }
      };

      // Add transceivers to receive both video and audio from candidate
      pc.addTransceiver('video', { direction: 'recvonly' });
      pc.addTransceiver('audio', { direction: 'recvonly' });

      const offer = await pc.createOffer();
      await pc.setLocalDescription(offer);

      socket.emit('webrtc_offer', {
        target_socket_id: studentSocketId,
        offer,
        exam_id: examId
      });
    } catch (err) {
      console.warn('[LiveProctoring WebRTC] Offer initiation error:', err.message);
    }
  }, [upsertCandidate]);

  useEffect(() => {
    if (!isOpen || !exam) return;

    setLoading(true);
    const token = localStorage.getItem('oeps_token');
    const socket = getSocket(token);
    socketRef.current = socket;

    // Join room as proctor
    const handleConnect = () => {
      setSocketConnected(true);
      socket.emit('join_exam', { exam_id: exam.id }, (res) => {
        setLoading(false);
        if (res?.success && Array.isArray(res.active_students)) {
          res.active_students.forEach((s) => {
            upsertCandidate(s.studentId, {
              studentId: s.studentId,
              name: s.name,
              email: s.email,
              socketId: s.socketId,
              camActive: s.camActive,
              micActive: s.micActive,
              status: s.camActive === false ? 'camera_off' : 'connecting',
              infractionCount: 0
            });

            // Initiate WebRTC connection to pull candidate stream
            initiateOffer(s.socketId, s.studentId, socket, exam.id);
          });
        }
      });
    };

    if (socket.connected) {
      handleConnect();
    } else {
      socket.on('connect', handleConnect);
    }

    // 1. Candidate came online
    socket.on('student_online', (data) => {
      upsertCandidate(data.student_id, {
        studentId: data.student_id,
        name: data.student_name,
        email: data.student_email,
        socketId: data.socket_id,
        camActive: data.cam_active,
        micActive: data.mic_active,
        status: data.cam_active === false ? 'camera_off' : 'connecting',
        infractionCount: 0
      });

      // Initiate WebRTC to new candidate
      initiateOffer(data.socket_id, data.student_id, socket, exam.id);
    });

    // 2. Candidate answered our WebRTC SDP Offer
    socket.on('webrtc_answer', async ({ sender_socket_id, answer }) => {
      try {
        const pc = peerConnectionsRef.current.get(sender_socket_id);
        if (pc && answer) {
          await pc.setRemoteDescription(new RTCSessionDescription(answer));
        }
      } catch (err) {
        console.warn('[LiveProctoring WebRTC] Answer handling error:', err.message);
      }
    });

    // 3. Fallback: Candidate sent WebRTC SDP Offer
    socket.on('webrtc_offer', async ({ sender_socket_id, sender_user, offer }) => {
      try {
        let pc = peerConnectionsRef.current.get(sender_socket_id);
        if (pc) pc.close();

        pc = new RTCPeerConnection(ICE_SERVERS);
        peerConnectionsRef.current.set(sender_socket_id, pc);

        pc.ontrack = (event) => {
          if (event.streams && event.streams[0]) {
            upsertCandidate(sender_user.id, {
              stream: event.streams[0],
              status: 'live'
            });
          }
        };

        pc.onicecandidate = (event) => {
          if (event.candidate) {
            socket.emit('ice_candidate', {
              target_socket_id: sender_socket_id,
              candidate: event.candidate,
              exam_id: exam.id
            });
          }
        };

        await pc.setRemoteDescription(new RTCSessionDescription(offer));
        const answer = await pc.createAnswer();
        await pc.setLocalDescription(answer);

        socket.emit('webrtc_answer', {
          target_socket_id: sender_socket_id,
          answer,
          exam_id: exam.id
        });
      } catch (err) {
        console.warn('[LiveProctoring WebRTC] Offer handling error:', err.message);
      }
    });

    // 4. ICE Candidate arrived from candidate
    socket.on('ice_candidate', async ({ sender_socket_id, candidate }) => {
      try {
        const pc = peerConnectionsRef.current.get(sender_socket_id);
        if (pc && candidate) {
          await pc.addIceCandidate(new RTCIceCandidate(candidate));
        }
      } catch (err) {
        console.warn('[LiveProctoring WebRTC] ICE add error:', err.message);
      }
    });

    // 5. Candidate Media Toggled (Cam/Mic)
    socket.on('student_media_status', ({ student_id, cam_active, mic_active }) => {
      upsertCandidate(student_id, {
        camActive: cam_active,
        micActive: mic_active,
        status: cam_active === false ? 'camera_off' : 'live'
      });
    });

    // 6. Candidate Submitted
    socket.on('student_status_submitted', ({ student_id }) => {
      upsertCandidate(student_id, { status: 'submitted', stream: null });
    });

    // 7. Candidate Offline / Disconnected
    socket.on('student_offline', ({ student_id, socket_id }) => {
      upsertCandidate(student_id, { status: 'offline', stream: null });
      if (socket_id && peerConnectionsRef.current.has(socket_id)) {
        peerConnectionsRef.current.get(socket_id).close();
        peerConnectionsRef.current.delete(socket_id);
      }
    });

    // 8. Live Proctoring Telemetry Infractions (Tab switch, focus loss)
    socket.on('proctoring_telemetry', (data) => {
      if (!data?.student_id) return;
      const label = {
        tab_switch: 'Tab Switch',
        focus_loss: 'Focus Lost',
        fullscreen_exit: 'Fullscreen Exit',
        camera_off: 'Camera Off',
        connection_loss: 'Offline'
      }[data.event_type] || data.event_type;

      setCandidates((prev) => {
        const next = new Map(prev);
        const existing = next.get(data.student_id) || {};
        const count = (existing.infractionCount || 0) + 1;
        next.set(data.student_id, {
          ...existing,
          infractionCount: count,
          recentTelemetry: label
        });
        return next;
      });
    });

    return () => {
      // Clean up peer connections and socket listeners
      peerConnectionsRef.current.forEach((pc) => pc.close());
      peerConnectionsRef.current.clear();

      socket.off('connect', handleConnect);
      socket.off('student_online');
      socket.off('webrtc_answer');
      socket.off('webrtc_offer');
      socket.off('ice_candidate');
      socket.off('student_media_status');
      socket.off('student_status_submitted');
      socket.off('student_offline');
      socket.off('proctoring_telemetry');
    };
  }, [isOpen, exam, initiateOffer, upsertCandidate]);

  const toggleAudioMute = (studentId) => {
    setMutedAudios((prev) => ({
      ...prev,
      [studentId]: prev[studentId] === false ? true : false
    }));
  };

  if (!isOpen || !exam) return null;

  const candidateList = Array.from(candidates.values());
  const activeCount = candidateList.filter((c) => c.status !== 'offline' && c.status !== 'submitted').length;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-md p-4 overflow-y-auto">
      <div className="bg-slate-950 rounded-3xl shadow-2xl border border-slate-800 w-full max-w-6xl max-h-[92vh] flex flex-col overflow-hidden animate-in fade-in zoom-in-95 duration-150">
        {/* Top Proctoring Bar */}
        <div className="px-6 py-4 border-b border-slate-800 flex items-center justify-between bg-slate-900/60">
          <div className="flex items-center space-x-3">
            <div className="p-2.5 bg-rose-500/10 text-rose-500 border border-rose-500/20 rounded-2xl flex items-center justify-center">
              <Radio className="w-5 h-5 animate-pulse" />
            </div>
            <div>
              <div className="flex items-center space-x-2">
                <h2 className="text-lg font-black text-white tracking-tight">{exam.title}</h2>
                <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-indigo-500/20 text-[#7655D9] border border-indigo-500/30">
                  {exam.subject}
                </span>
              </div>
              <p className="text-xs text-slate-400">
                Live WebRTC Telemetry Feed • {userRole === 'admin' ? 'Institutional Supervisor View' : 'Course Instructor View'}
              </p>
            </div>
          </div>

          <div className="flex items-center space-x-3">
            <div className="px-3 py-1.5 rounded-xl bg-slate-900 border border-slate-800 text-xs font-semibold text-slate-300 flex items-center space-x-2">
              <Users className="w-4 h-4 text-[#7655D9]" />
              <span>{activeCount} Active Streams</span>
            </div>

            <button
              onClick={onClose}
              className="text-slate-400 hover:text-white p-2 rounded-xl hover:bg-slate-800 transition cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Video Grid Body */}
        <div className="flex-1 p-6 overflow-y-auto bg-slate-950">
          {loading ? (
            <div className="py-24 text-center space-y-3">
              <RefreshCw className="w-8 h-8 animate-spin mx-auto text-[#7655D9]" />
              <p className="text-sm font-semibold text-slate-400">Connecting to secure WebRTC signaling mesh...</p>
            </div>
          ) : candidateList.length === 0 ? (
            <div className="py-24 text-center max-w-sm mx-auto space-y-3">
              <div className="w-14 h-14 bg-slate-900 border border-slate-800 rounded-3xl flex items-center justify-center mx-auto text-slate-500">
                <Video className="w-7 h-7" />
              </div>
              <h3 className="text-base font-bold text-white">No Active Candidate Streams</h3>
              <p className="text-xs text-slate-400 leading-relaxed">
                When assigned candidates enter and start the exam with camera permissions, their live video and audio feeds will appear here automatically.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {candidateList.map((candidate) => (
                <CandidateVideoTile
                  key={candidate.studentId}
                  student={candidate}
                  isAudioMuted={mutedAudios[candidate.studentId] !== false}
                  toggleAudioMute={toggleAudioMute}
                />
              ))}
            </div>
          )}
        </div>

        {/* Footer Bar */}
        <div className="px-6 py-3.5 border-t border-slate-800 bg-slate-900/80 flex items-center justify-between text-xs text-slate-400">
          <div className="flex items-center space-x-2">
            <span className="w-2 h-2 rounded-full bg-emerald-500" />
            <span>P2P Encrypted Media Transmission • Zero Storage Overhead</span>
          </div>
          <button
            onClick={onClose}
            className="px-4 py-1.5 bg-slate-800 hover:bg-slate-700 text-white font-bold rounded-xl transition cursor-pointer"
          >
            Close Feed
          </button>
        </div>
      </div>
    </div>
  );
};

export default LiveProctoringModal;
