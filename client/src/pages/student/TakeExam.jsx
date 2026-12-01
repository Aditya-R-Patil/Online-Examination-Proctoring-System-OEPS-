import React, { useState, useEffect, useRef } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import {
  startStudentExam,
  saveStudentAnswer,
  submitStudentExam,
  recordProctoringEvent
} from '../../services/studentService';
import { getSocket, disconnectSocket } from '../../services/socketService';
import CodingEditorArea from '../../components/student/CodingEditorArea';
import {
  Clock,
  Award,
  ChevronLeft,
  ChevronRight,
  Send,
  CheckCircle,
  AlertCircle,
  HelpCircle,
  CheckCircle2,
  FileText,
  ShieldAlert,
  Maximize2,
  X,
  Video,
  VideoOff,
  Mic,
  MicOff,
  Radio
} from 'lucide-react';

const ICE_SERVERS = {
  iceServers: [
    { urls: 'stun:stun.l.google.com:19302' },
    { urls: 'stun:stun1.l.google.com:19302' }
  ]
};

export const TakeExam = () => {
  const { examId } = useParams();
  const navigate = useNavigate();

  const [exam, setExam] = useState(null);
  const [questions, setQuestions] = useState([]);
  const [answers, setAnswers] = useState({}); // { [question_id]: selected_option_id }
  const [currentIndex, setCurrentIndex] = useState(0);
  const [timeLeftSeconds, setTimeLeftSeconds] = useState(null);

  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState(null);
  const [resultOutcome, setResultOutcome] = useState(null);
  const [showConfirmSubmit, setShowConfirmSubmit] = useState(false);
  const [telemetryNotice, setTelemetryNotice] = useState(null);
  const [isFullscreen, setIsFullscreen] = useState(false);

  // WebRTC & Media State
  const [localStream, setLocalStream] = useState(null);
  const [camActive, setCamActive] = useState(true);
  const [micActive, setMicActive] = useState(true);
  const [mediaError, setMediaError] = useState(null);

  const videoPreviewRef = useRef(null);
  const localStreamRef = useRef(null);
  const peerConnectionsRef = useRef(new Map()); // proctorSocketId => RTCPeerConnection
  const socketRef = useRef(null);
  const telemetryNoticeTimerRef = useRef(null);

  const showTelemetryAlert = (msg) => {
    setTelemetryNotice(msg);
    if (telemetryNoticeTimerRef.current) clearTimeout(telemetryNoticeTimerRef.current);
    telemetryNoticeTimerRef.current = setTimeout(() => {
      setTelemetryNotice(null);
    }, 5000);
  };

  useEffect(() => {
    initExam();
  }, [examId]);

  const initExam = async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await startStudentExam(examId);
      setExam(data.exam);
      setQuestions(data.questions || []);

      // Prepopulate saved answers
      const answerMap = {};
      if (Array.isArray(data.saved_answers)) {
        data.saved_answers.forEach((ans) => {
          if (ans.selected_option_id) {
            answerMap[ans.question_id] = ans.selected_option_id;
          } else if (ans.code_content) {
            answerMap[ans.question_id] = ans.code_content;
          }
        });
      }
      if (Array.isArray(data.saved_submissions)) {
        data.saved_submissions.forEach((sub) => {
          if (sub.question_id && !answerMap[sub.question_id]) {
            answerMap[sub.question_id] = sub.source_code || true;
          }
        });
      }
      setAnswers(answerMap);

      // Initialize timer based on duration
      const durationSeconds = (Number(data.exam?.duration_minutes) || 60) * 60;
      setTimeLeftSeconds(durationSeconds);
    } catch (err) {
      console.error('Failed to start exam:', err);
      if (err.response?.data?.result) {
        setResultOutcome(err.response.data.result);
      } else {
        setError(err.response?.data?.message || 'Failed to initialize exam session.');
      }
    } finally {
      setLoading(false);
    }
  };

  // Initialize WebRTC Media Stream & Socket Signaling Connection
  useEffect(() => {
    if (!exam || resultOutcome) return;

    let activeStream = null;

    // 1. Request Camera and Microphone Media Stream
    if (navigator.mediaDevices && navigator.mediaDevices.getUserMedia) {
      navigator.mediaDevices
        .getUserMedia({
          video: { width: { ideal: 640 }, height: { ideal: 480 }, facingMode: 'user' },
          audio: true
        })
        .then((stream) => {
          activeStream = stream;
          localStreamRef.current = stream;
          setLocalStream(stream);
          if (videoPreviewRef.current) {
            videoPreviewRef.current.srcObject = stream;
          }

          // Listen for track disruptions
          stream.getTracks().forEach((track) => {
            track.onended = () => {
              recordProctoringEvent(examId, 'camera_off', { detail: 'Camera/Mic track disconnected' });
              showTelemetryAlert('Notice: Camera or microphone device status changed.');
            };
          });

          // Connect Socket and establish proctor signaling
          connectProctoringSocket(stream);
        })
        .catch((err) => {
          console.warn('Camera/Microphone permission denied:', err.message);
          setMediaError('Camera/Microphone access not granted. Live telemetry will log this event.');
          recordProctoringEvent(examId, 'camera_off', { detail: 'Permission denied: ' + err.message });
          // Still connect socket for telemetry even without local video
          connectProctoringSocket(null);
        });
    } else {
      setMediaError('WebRTC media devices are not supported by this browser.');
      connectProctoringSocket(null);
    }

    function connectProctoringSocket(stream) {
      const token = localStorage.getItem('oeps_token');
      const socket = getSocket(token);
      socketRef.current = socket;

      const handleConnect = () => {
        socket.emit(
          'join_exam',
          { exam_id: examId, cam_active: true, mic_active: true },
          (res) => {
            if (res?.success) {
              console.log('[WebRTC Socket] Candidate joined room successfully');
            }
          }
        );
      };

      if (socket.connected) {
        handleConnect();
      } else {
        socket.on('connect', handleConnect);
      }

      // Handle proctor requesting WebRTC connection or sending offer
      socket.on('webrtc_offer', async ({ sender_socket_id, offer }) => {
        try {
          let pc = peerConnectionsRef.current.get(sender_socket_id);
          if (pc) pc.close();

          pc = new RTCPeerConnection(ICE_SERVERS);
          peerConnectionsRef.current.set(sender_socket_id, pc);

          const currentStream = stream || localStreamRef.current;
          if (currentStream) {
            currentStream.getTracks().forEach((track) => pc.addTrack(track, currentStream));
          }

          pc.onicecandidate = (event) => {
            if (event.candidate) {
              socket.emit('ice_candidate', {
                target_socket_id: sender_socket_id,
                candidate: event.candidate,
                exam_id: examId
              });
            }
          };

          await pc.setRemoteDescription(new RTCSessionDescription(offer));
          const answer = await pc.createAnswer();
          await pc.setLocalDescription(answer);

          socket.emit('webrtc_answer', {
            target_socket_id: sender_socket_id,
            answer,
            exam_id: examId
          });
        } catch (err) {
          console.error('[WebRTC student answer error]:', err);
        }
      });

      // Handle ICE candidates from proctor
      socket.on('ice_candidate', async ({ sender_socket_id, candidate }) => {
        try {
          const pc = peerConnectionsRef.current.get(sender_socket_id);
          if (pc && candidate) {
            await pc.addIceCandidate(new RTCIceCandidate(candidate));
          }
        } catch (err) {
          console.warn('[WebRTC Candidate ICE add error]:', err);
        }
      });
    }

    return () => {
      // Clean up all media tracks and peer connections
      if (activeStream) {
        activeStream.getTracks().forEach((track) => track.stop());
      }
      peerConnectionsRef.current.forEach((pc) => pc.close());
      peerConnectionsRef.current.clear();
      if (socketRef.current) {
        socketRef.current.off('connect');
        socketRef.current.off('webrtc_offer');
        socketRef.current.off('ice_candidate');
      }
    };
  }, [exam, resultOutcome, examId]);

  useEffect(() => {
    if (videoPreviewRef.current && localStream) {
      videoPreviewRef.current.srcObject = localStream;
    }
  }, [localStream]);

  // Suspicious Activity Telemetry Listeners
  useEffect(() => {
    if (!exam || resultOutcome) return;

    // 1. Tab Visibility Change
    const handleVisibilityChange = () => {
      if (document.visibilityState === 'hidden') {
        recordProctoringEvent(examId, 'tab_switch', { detail: 'Tab switched or window minimized' });
        showTelemetryAlert('Notice: Tab switch detected. This event has been logged for supervisor audit.');
      }
    };

    // 2. Window Focus Loss
    const handleWindowBlur = () => {
      recordProctoringEvent(examId, 'focus_loss', { detail: 'Window lost focus' });
      showTelemetryAlert('Notice: Window focus loss detected and logged.');
    };

    // 3. Connection Offline
    const handleOffline = () => {
      recordProctoringEvent(examId, 'connection_loss', { detail: 'Browser reported network offline' });
      showTelemetryAlert('Notice: Network connectivity loss detected and logged.');
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);
    window.addEventListener('blur', handleWindowBlur);
    window.addEventListener('offline', handleOffline);

    return () => {
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      window.removeEventListener('blur', handleWindowBlur);
      window.removeEventListener('offline', handleOffline);
      if (telemetryNoticeTimerRef.current) clearTimeout(telemetryNoticeTimerRef.current);
    };
  }, [exam, resultOutcome, examId]);

  // Toggle Camera
  const toggleCamera = () => {
    if (localStreamRef.current) {
      const videoTracks = localStreamRef.current.getVideoTracks();
      if (videoTracks.length > 0) {
        const nextState = !camActive;
        videoTracks[0].enabled = nextState;
        setCamActive(nextState);

        if (socketRef.current?.connected) {
          socketRef.current.emit('media_status_change', {
            cam_active: nextState,
            mic_active: micActive
          });
        }

        if (!nextState) {
          recordProctoringEvent(examId, 'camera_off', { detail: 'Camera manually toggled off' });
          showTelemetryAlert('Notice: Camera turned off. Telemetry infraction logged.');
        }
      }
    }
  };

  // Toggle Microphone
  const toggleMicrophone = () => {
    if (localStreamRef.current) {
      const audioTracks = localStreamRef.current.getAudioTracks();
      if (audioTracks.length > 0) {
        const nextState = !micActive;
        audioTracks[0].enabled = nextState;
        setMicActive(nextState);

        if (socketRef.current?.connected) {
          socketRef.current.emit('media_status_change', {
            cam_active: camActive,
            mic_active: nextState
          });
        }
      }
    }
  };

  const requestFullscreenMode = () => {
    if (!document.fullscreenElement) {
      document.documentElement.requestFullscreen?.().catch(() => {});
    }
  };

  // Timer countdown
  useEffect(() => {
    if (timeLeftSeconds === null || timeLeftSeconds <= 0 || resultOutcome) return;

    const interval = setInterval(() => {
      setTimeLeftSeconds((prev) => {
        if (prev <= 1) {
          clearInterval(interval);
          handleAutoSubmit();
          return 0;
        }
        return prev - 1;
      });
    }, 1000);

    return () => clearInterval(interval);
  }, [timeLeftSeconds, resultOutcome]);

  const handleSelectOption = async (questionId, optionId) => {
    setAnswers((prev) => ({ ...prev, [questionId]: optionId }));

    // Auto-save answer to backend with server-side timeout detection
    try {
      await saveStudentAnswer(examId, {
        question_id: questionId,
        selected_option_id: optionId,
        is_marked_for_review: false
      });
    } catch (err) {
      if (err.response?.data?.expired || err.response?.data?.error === 'ExamExpired') {
        showTelemetryAlert('Examination time limit exceeded. Auto-evaluating and finalizing attempt...');
        handleSubmitExam();
      } else {
        console.warn('Auto-save error:', err);
      }
    }
  };

  const handleAutoSubmit = () => {
    handleSubmitExam();
  };

  const handleSubmitExam = async () => {
    setShowConfirmSubmit(false);
    setSubmitting(true);
    try {
      // Build answers array
      const answerPayload = Object.entries(answers).map(([qId, optId]) => ({
        question_id: Number(qId),
        selected_option_id: optId
      }));

      const res = await submitStudentExam(examId, { answers: answerPayload });
      setResultOutcome(res.result);

      // WebRTC & track cleanup
      if (localStreamRef.current) {
        localStreamRef.current.getTracks().forEach((track) => track.stop());
      }
      if (socketRef.current?.connected) {
        socketRef.current.emit('student_submitted');
      }

      if (document.fullscreenElement) {
        document.exitFullscreen?.().catch(() => {});
      }
    } catch (err) {
      console.error('Failed to submit exam:', err);
      setError(err.response?.data?.message || 'Failed to submit exam.');
    } finally {
      setSubmitting(false);
    }
  };

  const formatTime = (seconds) => {
    if (seconds === null) return '--:--';
    const m = Math.floor(seconds / 60);
    const s = seconds % 60;
    return `${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
  };

  if (loading) {
    return (
      <div className="min-h-[70vh] flex flex-col items-center justify-center space-y-4">
        <div className="w-10 h-10 border-4 border-[#7655D9] border-t-transparent rounded-full animate-spin" />
        <p className="text-sm font-semibold text-slate-600">Initializing secure examination session...</p>
      </div>
    );
  }

  if (error && !resultOutcome) {
    return (
      <div className="bg-white p-8 rounded-2xl border border-slate-100 max-w-lg mx-auto text-center space-y-4 mt-8">
        <div className="w-12 h-12 bg-red-50 text-red-600 rounded-2xl flex items-center justify-center mx-auto">
          <AlertCircle className="w-6 h-6" />
        </div>
        <h2 className="text-lg font-bold text-slate-800">Exam Session Notice</h2>
        <p className="text-sm text-slate-600">{error}</p>
        <button
          onClick={() => navigate('/student/exams')}
          className="px-5 py-2.5 bg-[#241044] text-white text-sm font-semibold rounded-xl"
        >
          Return to My Exams
        </button>
      </div>
    );
  }

  // Outcome screen after submission
  if (resultOutcome) {
    return (
      <div className="max-w-xl mx-auto py-8">
        <div className="bg-white rounded-3xl border border-slate-100 shadow-xl overflow-hidden p-8 text-center space-y-6">
          <div className="w-16 h-16 bg-emerald-50 text-emerald-600 rounded-3xl flex items-center justify-center mx-auto shadow-inner">
            <CheckCircle2 className="w-8 h-8" />
          </div>

          <div>
            <h2 className="text-2xl font-black text-slate-800">Exam Completed & Evaluated</h2>
            <p className="text-xs text-slate-400 mt-1">Automatic grading performed and securely saved</p>
          </div>

          <div className="p-6 bg-purple-50/60 rounded-2xl border border-purple-100">
            <p className="text-xs font-bold text-[#7655D9] uppercase tracking-wider">Score Obtained</p>
            <p className="text-5xl font-black text-[#241044] mt-2">
              {resultOutcome.mcq_marks}
              <span className="text-lg text-slate-400 font-normal"> / {resultOutcome.total_marks}</span>
            </p>
            <div className="mt-3 flex items-center justify-center gap-3 text-xs font-bold">
              <span className="bg-white px-3 py-1 rounded-full text-slate-700 shadow-sm border border-slate-100">
                Percentage: {resultOutcome.percentage}%
              </span>
              <span className="bg-white px-3 py-1 rounded-full text-[#7655D9] shadow-sm border border-slate-100">
                Grade: {resultOutcome.grade}
              </span>
              <span
                className={`px-3 py-1 rounded-full shadow-sm border ${
                  resultOutcome.passed
                    ? 'bg-emerald-100 text-emerald-800 border-emerald-200'
                    : 'bg-red-100 text-red-800 border-red-200'
                }`}
              >
                {resultOutcome.passed ? 'PASSED' : 'FAILED'}
              </span>
            </div>
          </div>

          <div className="pt-2">
            <button
              onClick={() => navigate('/student/exams')}
              className="w-full py-3 bg-[#241044] hover:bg-[#1a0c33] text-white font-bold rounded-xl transition shadow-lg shadow-purple-900/10"
            >
              Back to Dashboard
            </button>
          </div>
        </div>
      </div>
    );
  }

  const currentQ = questions[currentIndex];
  const answeredCount = Object.keys(answers).length;

  return (
    <div className="space-y-6">
      {/* Top Header with Timer and Progress */}
      <div className="bg-white p-5 rounded-2xl border border-slate-100 shadow-sm flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <span className="text-xs font-bold text-[#7655D9] uppercase tracking-wider bg-indigo-50 px-2 py-0.5 rounded-md">
            {exam?.subject}
          </span>
          <h1 className="text-xl font-black text-slate-800 mt-1">{exam?.title}</h1>
        </div>

        <div className="flex items-center space-x-3 self-end md:self-auto">
          {/* Time Countdown */}
          <div className="flex items-center space-x-2 px-4 py-2 bg-purple-50 text-[#241044] rounded-xl font-mono text-base font-bold border border-purple-100">
            <Clock className="w-4 h-4 text-[#7655D9]" />
            <span>{formatTime(timeLeftSeconds)}</span>
          </div>

          <button
            onClick={() => setShowConfirmSubmit(true)}
            disabled={submitting}
            className="px-5 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold rounded-xl transition shadow-sm flex items-center space-x-1.5"
          >
            <Send className="w-3.5 h-3.5" />
            <span>Submit Exam</span>
          </button>
        </div>
      </div>

      {/* Telemetry Notice Banner */}
      {telemetryNotice && (
        <div className="p-3.5 bg-amber-50 border border-amber-200 text-amber-900 text-xs font-semibold rounded-2xl flex items-center justify-between shadow-sm animate-in fade-in">
          <div className="flex items-center space-x-2.5">
            <ShieldAlert className="w-4 h-4 text-amber-600 flex-shrink-0" />
            <span>{telemetryNotice}</span>
          </div>
          <button
            onClick={() => setTelemetryNotice(null)}
            className="p-1 hover:bg-amber-100 rounded-lg text-amber-600 transition"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {questions.length === 0 ? (
        <div className="bg-white p-12 rounded-2xl border border-slate-100 text-center text-slate-400">
          No questions found in this examination.
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-4 gap-6">
          {/* Main Question Area (3 Cols) */}
          <div className="lg:col-span-3 space-y-6">
            {currentQ.type === 'coding' ? (
              <CodingEditorArea
                question={currentQ}
                examId={examId}
                initialDraft={typeof answers[currentQ.id] === 'string' ? answers[currentQ.id] : ''}
                onAnswerSaved={(qId, code) => {
                  setAnswers((prev) => ({ ...prev, [qId]: code }));
                }}
              />
            ) : (
              <div className="bg-white p-6 rounded-2xl border border-slate-100 shadow-sm space-y-6">
                <div className="flex items-center justify-between border-b border-slate-100 pb-4">
                  <span className="text-xs font-bold text-slate-400 uppercase tracking-wider">
                    Question {currentIndex + 1} of {questions.length} (MCQ)
                  </span>
                  <div className="flex items-center space-x-2">
                    <span className="text-xs font-bold text-indigo-700 bg-indigo-50 px-2.5 py-1 rounded-lg">
                      {currentQ.marks} Mark{currentQ.marks > 1 ? 's' : ''}
                    </span>
                    {Number(currentQ.negative_marks) > 0 && (
                      <span className="text-xs font-bold text-red-600 bg-red-50 px-2 py-0.5 rounded-md">
                        -{currentQ.negative_marks} for wrong
                      </span>
                    )}
                  </div>
                </div>

                {/* Question Statement */}
                <p className="text-base font-semibold text-slate-800 leading-relaxed whitespace-pre-wrap">
                  {currentQ.question_text}
                </p>

                {/* Options */}
                <div className="space-y-3 pt-2">
                  {currentQ.options &&
                    currentQ.options.map((opt) => {
                      const isSelected = answers[currentQ.id] === opt.id;
                      return (
                        <div
                          key={opt.id}
                          onClick={() => handleSelectOption(currentQ.id, opt.id)}
                          className={`flex items-center space-x-3 p-4 rounded-xl border-2 cursor-pointer transition ${
                            isSelected
                              ? 'border-[#7655D9] bg-indigo-50/50 shadow-sm'
                              : 'border-slate-100 hover:border-slate-200 bg-white'
                          }`}
                        >
                          <div
                            className={`w-5 h-5 rounded-full border-2 flex items-center justify-center transition ${
                              isSelected ? 'border-[#7655D9]' : 'border-slate-300'
                            }`}
                          >
                            {isSelected && <div className="w-2.5 h-2.5 bg-[#7655D9] rounded-full" />}
                          </div>
                          <span className={`text-sm ${isSelected ? 'font-bold text-slate-900' : 'text-slate-700'}`}>
                            {opt.option_text}
                          </span>
                        </div>
                      );
                    })}
                </div>
              </div>
            )}

            {/* Bottom Nav Controls */}
            <div className="bg-white p-4 rounded-2xl border border-slate-100 shadow-sm flex items-center justify-between">
              <button
                onClick={() => setCurrentIndex((prev) => Math.max(0, prev - 1))}
                disabled={currentIndex === 0}
                className="px-4 py-2 border border-slate-200 text-xs font-bold text-slate-600 rounded-xl hover:bg-slate-50 transition disabled:opacity-30 flex items-center gap-1"
              >
                <ChevronLeft className="w-4 h-4" />
                <span>Previous</span>
              </button>

              <span className="text-xs text-slate-400 font-medium">
                {answers[currentQ.id] ? (
                  <span className="text-emerald-600 font-bold flex items-center gap-1">
                    <CheckCircle className="w-3.5 h-3.5" /> Answer Recorded
                  </span>
                ) : (
                  'Not Answered'
                )}
              </span>

              <button
                onClick={() => setCurrentIndex((prev) => Math.min(questions.length - 1, prev + 1))}
                disabled={currentIndex === questions.length - 1}
                className="px-4 py-2 bg-[#241044] text-xs font-bold text-white rounded-xl hover:bg-[#1a0c33] transition disabled:opacity-30 flex items-center gap-1"
              >
                <span>Next</span>
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Question Palette Sidebar (1 Col) */}
          <div className="space-y-4">
            {/* Live Proctoring Candidate Preview */}
            <div className="bg-white p-4 rounded-2xl border border-slate-100 shadow-sm space-y-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center space-x-2">
                  <Radio className="w-4 h-4 text-emerald-500 animate-pulse" />
                  <span className="text-xs font-bold text-slate-700 uppercase tracking-wider">Live Proctoring</span>
                </div>
                <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-50 text-emerald-600 border border-emerald-100">
                  MONITORED
                </span>
              </div>

              {/* Video Box */}
              <div className="relative w-full h-36 bg-slate-900 rounded-xl overflow-hidden flex items-center justify-center border border-slate-200">
                <video
                  ref={videoPreviewRef}
                  autoPlay
                  playsInline
                  muted
                  className={`w-full h-full object-cover -scale-x-100 ${!camActive || mediaError ? 'hidden' : 'block'}`}
                />

                {(!camActive || mediaError) && (
                  <div className="text-center p-3 text-slate-400 space-y-1">
                    <VideoOff className="w-6 h-6 mx-auto text-slate-500" />
                    <p className="text-xs font-medium text-slate-300">
                      {mediaError ? 'Camera Unavailable' : 'Camera Muted'}
                    </p>
                  </div>
                )}

                <div className="absolute bottom-2 left-2 px-1.5 py-0.5 bg-black/60 backdrop-blur-sm rounded text-[10px] text-white font-medium">
                  Student Preview
                </div>
              </div>

              {mediaError && (
                <div className="text-[11px] text-amber-700 bg-amber-50 border border-amber-200 rounded-lg p-2 leading-snug">
                  {mediaError}
                </div>
              )}

              {/* Controls */}
              <div className="flex items-center gap-2 pt-1">
                <button
                  type="button"
                  onClick={toggleCamera}
                  className={`flex-1 py-1.5 px-2 rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 border transition ${
                    camActive
                      ? 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
                      : 'border-red-200 bg-red-50 text-red-600 hover:bg-red-100'
                  }`}
                  title={camActive ? 'Mute Camera' : 'Enable Camera'}
                >
                  {camActive ? <Video className="w-3.5 h-3.5 text-indigo-600" /> : <VideoOff className="w-3.5 h-3.5" />}
                  <span>{camActive ? 'Cam On' : 'Cam Off'}</span>
                </button>

                <button
                  type="button"
                  onClick={toggleMicrophone}
                  className={`flex-1 py-1.5 px-2 rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 border transition ${
                    micActive
                      ? 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
                      : 'border-red-200 bg-red-50 text-red-600 hover:bg-red-100'
                  }`}
                  title={micActive ? 'Mute Microphone' : 'Enable Microphone'}
                >
                  {micActive ? <Mic className="w-3.5 h-3.5 text-indigo-600" /> : <MicOff className="w-3.5 h-3.5" />}
                  <span>{micActive ? 'Mic On' : 'Mic Off'}</span>
                </button>
              </div>
            </div>

            <div className="bg-white p-5 rounded-2xl border border-slate-100 shadow-sm space-y-4">
              <h3 className="text-xs font-bold text-slate-700 uppercase tracking-wider">Question Palette</h3>

              <div className="grid grid-cols-4 gap-2">
                {questions.map((q, idx) => {
                  const isCurrent = idx === currentIndex;
                  const isAnswered = !!answers[q.id];

                  let btnStyle = 'border-slate-200 text-slate-600 hover:bg-slate-50';
                  if (isCurrent) {
                    btnStyle = 'border-[#241044] bg-[#241044] text-white shadow-sm';
                  } else if (isAnswered) {
                    btnStyle = 'border-emerald-200 bg-emerald-50 text-emerald-700 font-bold';
                  }

                  return (
                    <button
                      key={q.id}
                      onClick={() => setCurrentIndex(idx)}
                      className={`h-10 rounded-xl text-xs font-bold border-2 transition ${btnStyle}`}
                    >
                      {idx + 1}
                    </button>
                  );
                })}
              </div>

              <div className="pt-3 border-t border-slate-100 space-y-2 text-xs text-slate-500">
                <div className="flex items-center justify-between">
                  <span>Answered:</span>
                  <span className="font-bold text-emerald-600">{answeredCount}</span>
                </div>
                <div className="flex items-center justify-between">
                  <span>Unanswered:</span>
                  <span className="font-bold text-slate-600">{questions.length - answeredCount}</span>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Confirmation Modal */}
      {showConfirmSubmit && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm p-4">
          <div className="bg-white rounded-2xl shadow-2xl border border-slate-100 w-full max-w-sm overflow-hidden p-6 text-center space-y-4 animate-in fade-in zoom-in-95 duration-150">
            <div className="w-12 h-12 bg-purple-50 text-[#7655D9] rounded-2xl flex items-center justify-center mx-auto">
              <Send className="w-6 h-6" />
            </div>
            <h3 className="text-lg font-bold text-slate-800">Submit Examination?</h3>
            <p className="text-xs text-slate-500">
              You have answered <span className="font-bold text-slate-800">{answeredCount}</span> of{' '}
              <span className="font-bold text-slate-800">{questions.length}</span> questions. Once submitted, your
              answers will be automatically graded and cannot be modified.
            </p>
            <div className="flex items-center space-x-3 pt-2">
              <button
                type="button"
                onClick={() => setShowConfirmSubmit(false)}
                className="flex-1 py-2.5 rounded-xl border border-slate-200 text-xs font-semibold text-slate-600 hover:bg-slate-50 transition"
              >
                Continue Exam
              </button>
              <button
                type="button"
                onClick={handleSubmitExam}
                disabled={submitting}
                className="flex-1 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold transition shadow-sm disabled:opacity-50"
              >
                {submitting ? 'Submitting...' : 'Yes, Submit'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default TakeExam;
