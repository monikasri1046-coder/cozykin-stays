import React, { useState, useEffect, useRef, useCallback } from 'react';
import {
  Send,
  Image as ImageIcon,
  Mic,
  MicOff,
  Square,
  Video,
  VideoOff,
  PhoneIncoming,
  PhoneOff,
  Ban,
  Flag,
  X,
  CheckCheck,
  Check,
  AlertCircle,
  CheckCircle2,
} from 'lucide-react';
import {
  ALLOWED_IMAGE_TYPES,
  MAX_IMAGE_SIZE_BYTES,
  MAX_VOICE_SIZE_BYTES,
  REPORT_REASONS,
  getConfirmedConversations,
  getMessagesForConversation,
  markConversationMessagesRead,
  sendChatMessage,
  getBlockedConversations,
  blockConversation,
  submitUserReport,
} from '../../services/chatService';
import {
  CALL_STATUS,
  createSignalingClient,
  createPeerConnection,
  saveCallRecord,
} from '../../services/videoCallService';
import './ChatSystem.css';

function formatDateSeparator(isoString) {
  const d = new Date(isoString);
  const today = new Date();
  const yesterday = new Date();
  yesterday.setDate(today.getDate() - 1);

  if (d.toDateString() === today.toDateString()) return 'Today';
  if (d.toDateString() === yesterday.toDateString()) return 'Yesterday';
  return d.toLocaleDateString([], { year: 'numeric', month: 'short', day: 'numeric' });
}

function formatCallDuration(seconds) {
  const mins = String(Math.floor(seconds / 60)).padStart(2, '0');
  const secs = String(seconds % 60).padStart(2, '0');
  return `${mins}:${secs}`;
}

function formatMessageTime(isoString) {
  return new Date(isoString).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

function ChatSystem({ matchRequests, currentUser }) {
  const currentUserId = currentUser?.id || 'usr-101';
  const conversations = getConfirmedConversations(matchRequests, currentUserId);

  const [selectedConvId, setSelectedConvId] = useState(
    () => conversations[0]?.conversationId || null
  );
  const [messages, setMessages] = useState([]);
  const [blockedMap, setBlockedMap] = useState(() => getBlockedConversations());

  const [textInput, setTextInput] = useState('');
  const [pendingImage, setPendingImage] = useState(null); // { dataUrl, name }
  const [chatError, setChatError] = useState('');
  const [chatNotice, setChatNotice] = useState('');

  // Voice recording state
  const [isRecording, setIsRecording] = useState(false);
  const [pendingVoice, setPendingVoice] = useState(null); // { dataUrl, size }
  const mediaRecorderRef = useRef(null);
  const audioChunksRef = useRef([]);
  const micStreamRef = useRef(null);

  // Module 12: Real WebRTC + Socket.IO Video Call state
  const [callState, setCallState] = useState(CALL_STATUS.IDLE);
  const [activeCallId, setActiveCallId] = useState(null);
  const [incomingCall, setIncomingCall] = useState(null);
  const [isMicMuted, setIsMicMuted] = useState(false);
  const [isCameraOff, setIsCameraOff] = useState(false);
  const [peerMicMuted, setPeerMicMuted] = useState(false);
  const [peerCameraOff, setPeerCameraOff] = useState(false);
  const [callDurationSec, setCallDurationSec] = useState(0);
  const [callStartedAt, setCallStartedAt] = useState(null);

  const localVideoRef = useRef(null);
  const remoteVideoRef = useRef(null);
  const callStreamRef = useRef(null);
  const peerConnRef = useRef(null);
  const signalingRef = useRef(null);

  // Report modal state
  const [showReportModal, setShowReportModal] = useState(false);
  const [reportReason, setReportReason] = useState('');
  const [reportDescription, setReportDescription] = useState('');

  const imageInputRef = useRef(null);
  const messagesEndRef = useRef(null);

  const activeConv =
    conversations.find((c) => c.conversationId === selectedConvId) || conversations[0] || null;

  useEffect(() => {
    if (!activeConv) {
      setMessages([]);
      return;
    }
    if (selectedConvId !== activeConv.conversationId) {
      setSelectedConvId(activeConv.conversationId);
    }
    const loaded = getMessagesForConversation(activeConv.conversationId, activeConv.peerName);
    const readUpdated = markConversationMessagesRead(activeConv.conversationId, currentUserId);
    setMessages(readUpdated.length ? readUpdated : loaded);
  }, [activeConv?.conversationId, currentUserId]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length]);

  const cleanupWebRTC = useCallback(() => {
    if (peerConnRef.current) {
      peerConnRef.current.onicecandidate = null;
      peerConnRef.current.ontrack = null;
      peerConnRef.current.onconnectionstatechange = null;
      peerConnRef.current.close();
      peerConnRef.current = null;
    }
    if (callStreamRef.current) {
      callStreamRef.current.getTracks().forEach((t) => t.stop());
      callStreamRef.current = null;
    }
    if (localVideoRef.current) localVideoRef.current.srcObject = null;
    if (remoteVideoRef.current) remoteVideoRef.current.srcObject = null;
    setIsMicMuted(false);
    setIsCameraOff(false);
    setPeerMicMuted(false);
    setPeerCameraOff(false);
  }, []);

  const stopMicTracks = useCallback(() => {
    if (micStreamRef.current) {
      micStreamRef.current.getTracks().forEach((t) => t.stop());
      micStreamRef.current = null;
    }
  }, []);

  useEffect(() => {
    return () => {
      cleanupWebRTC();
      stopMicTracks();
      signalingRef.current?.disconnect();
    };
  }, [cleanupWebRTC, stopMicTracks]);

  // Call duration timer when Connected
  useEffect(() => {
    if (callState !== CALL_STATUS.CONNECTED && callState !== CALL_STATUS.ACCEPTED) {
      return undefined;
    }
    const timer = setInterval(() => {
      setCallDurationSec((prev) => prev + 1);
    }, 1000);
    return () => clearInterval(timer);
  }, [callState]);

  const setupPeerAndMedia = useCallback(async (callId, peerId, isCaller) => {
    if (!navigator.mediaDevices?.getUserMedia) {
      throw new Error('Camera and microphone access are not supported in this browser.');
    }

    const localStream = await navigator.mediaDevices.getUserMedia({
      video: { facingMode: 'user' },
      audio: true,
    });
    callStreamRef.current = localStream;
    setTimeout(() => {
      if (localVideoRef.current) localVideoRef.current.srcObject = localStream;
    }, 40);

    const pc = createPeerConnection({
      onIceCandidate: (candidate) => {
        signalingRef.current?.emit('call:ice-candidate', {
          callId,
          toUserId: peerId,
          candidate,
        });
      },
      onTrack: (remoteStream) => {
        if (remoteVideoRef.current) {
          remoteVideoRef.current.srcObject = remoteStream;
        }
        setCallState(CALL_STATUS.CONNECTED);
      },
      onConnectionStateChange: (connState) => {
        if (connState === 'connected') {
          setCallState(CALL_STATUS.CONNECTED);
        } else if (connState === 'failed' || connState === 'disconnected') {
          setCallState(CALL_STATUS.FAILED);
        }
      },
    });

    localStream.getTracks().forEach((track) => pc.addTrack(track, localStream));
    peerConnRef.current = pc;

    if (isCaller) {
      const offer = await pc.createOffer();
      await pc.setLocalDescription(offer);
      signalingRef.current?.emit('call:offer', {
        callId,
        toUserId: peerId,
        sdp: offer,
      });
    }
  }, []);

  // Socket.IO / local signaling listener setup
  useEffect(() => {
    const client = createSignalingClient(currentUserId);
    signalingRef.current = client;

    const unsubs = [
      client.on('call:incoming', (payload) => {
        if (!payload || String(payload.receiverId) !== String(currentUserId)) return;
        setIncomingCall(payload);
        setActiveCallId(payload.callId);
        setCallState(CALL_STATUS.RINGING);
      }),
      client.on('call:accept', async (payload) => {
        if (!payload || payload.callId !== activeCallId) return;
        try {
          setCallState(CALL_STATUS.ACCEPTED);
          setCallStartedAt(new Date().toISOString());
          setCallDurationSec(0);
          await setupPeerAndMedia(payload.callId, payload.receiverId, true);
        } catch (err) {
          setChatError(err.message || 'Failed to establish WebRTC connection.');
          setCallState(CALL_STATUS.FAILED);
          cleanupWebRTC();
        }
      }),
      client.on('call:reject', (payload) => {
        if (!payload || payload.callId !== activeCallId) return;
        cleanupWebRTC();
        setCallState(CALL_STATUS.REJECTED);
        setChatNotice('Video call was rejected. You can continue text messaging.');
      }),
      client.on('call:offer', async (payload) => {
        if (!payload || String(payload.toUserId) !== String(currentUserId)) return;
        try {
          if (!peerConnRef.current) {
            await setupPeerAndMedia(payload.callId, payload.fromUserId, false);
          }
          await peerConnRef.current.setRemoteDescription(new RTCSessionDescription(payload.sdp));
          const answer = await peerConnRef.current.createAnswer();
          await peerConnRef.current.setLocalDescription(answer);
          client.emit('call:answer', {
            callId: payload.callId,
            toUserId: payload.fromUserId,
            sdp: answer,
          });
        } catch (err) {
          setChatError(err.message || 'Unable to process call offer.');
        }
      }),
      client.on('call:answer', async (payload) => {
        if (!payload || String(payload.toUserId) !== String(currentUserId)) return;
        if (peerConnRef.current && payload.sdp) {
          await peerConnRef.current.setRemoteDescription(new RTCSessionDescription(payload.sdp));
          setCallState(CALL_STATUS.CONNECTED);
        }
      }),
      client.on('call:ice-candidate', async (payload) => {
        if (!payload || String(payload.toUserId) !== String(currentUserId)) return;
        if (peerConnRef.current && payload.candidate) {
          try {
            await peerConnRef.current.addIceCandidate(new RTCIceCandidate(payload.candidate));
          } catch {
            // Ignore late ICE candidates
          }
        }
      }),
      client.on('call:mute', (payload) => {
        if (payload?.callId === activeCallId) setPeerMicMuted(Boolean(payload.muted));
      }),
      client.on('call:camera', (payload) => {
        if (payload?.callId === activeCallId) setPeerCameraOff(Boolean(payload.cameraOff));
      }),
      client.on('call:end', (payload) => {
        if (payload?.callId === activeCallId) {
          cleanupWebRTC();
          setIncomingCall(null);
          setCallState(CALL_STATUS.ENDED);
        }
      }),
    ];

    return () => {
      unsubs.forEach((fn) => fn?.());
      client.disconnect();
    };
  }, [currentUserId, activeCallId, setupPeerAndMedia, cleanupWebRTC]);

  if (!activeConv) {
    return null;
  }

  const isBlocked = Boolean(blockedMap[activeConv.conversationId]);

  const handleSendTextOrImage = async (e) => {
    e.preventDefault();
    setChatError('');
    setChatNotice('');
    if (isBlocked) {
      setChatError('This conversation is blocked.');
      return;
    }

    try {
      if (pendingImage) {
        const updated = await sendChatMessage({
          conversationId: activeConv.conversationId,
          senderId: currentUserId,
          receiverId: activeConv.peerId,
          type: 'image',
          content: pendingImage.dataUrl,
          fileName: pendingImage.name,
        });
        setMessages(updated);
        setPendingImage(null);
        if (imageInputRef.current) imageInputRef.current.value = '';
      }

      if (textInput.trim()) {
        const updated = await sendChatMessage({
          conversationId: activeConv.conversationId,
          senderId: currentUserId,
          receiverId: activeConv.peerId,
          type: 'text',
          content: textInput.trim(),
        });
        setMessages(updated);
        setTextInput('');
      }
    } catch (err) {
      setChatError(err.message || 'Failed to send message.');
    }
  };

  const handleImageSelect = (e) => {
    const file = e.target.files?.[0];
    setChatError('');
    if (!file) return;

    if (!ALLOWED_IMAGE_TYPES.includes(file.type)) {
      setChatError('Supported image formats: JPG, JPEG, PNG, WEBP, GIF.');
      return;
    }
    if (file.size > MAX_IMAGE_SIZE_BYTES) {
      setChatError('Image size must be 5 MB or less.');
      return;
    }

    const reader = new FileReader();
    reader.onloadend = () => {
      setPendingImage({
        dataUrl: typeof reader.result === 'string' ? reader.result : '',
        name: file.name,
      });
    };
    reader.readAsDataURL(file);
  };

  const handleStartRecording = async () => {
    setChatError('');
    if (isBlocked) return;
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
      setChatError('Voice recording is not supported in this browser.');
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      micStreamRef.current = stream;
      audioChunksRef.current = [];
      const recorder = new MediaRecorder(stream);
      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) audioChunksRef.current.push(ev.data);
      };
      recorder.onstop = () => {
        const blob = new Blob(audioChunksRef.current, { type: 'audio/webm' });
        stopMicTracks();
        if (blob.size > MAX_VOICE_SIZE_BYTES) {
          setChatError('Voice recording must be 10 MB or less.');
          return;
        }
        const reader = new FileReader();
        reader.onloadend = () => {
          setPendingVoice({
            dataUrl: typeof reader.result === 'string' ? reader.result : '',
            size: blob.size,
          });
        };
        reader.readAsDataURL(blob);
      };
      mediaRecorderRef.current = recorder;
      recorder.start();
      setIsRecording(true);
    } catch {
      setChatError('Microphone permission denied or unavailable.');
    }
  };

  const handleStopRecording = () => {
    if (mediaRecorderRef.current && isRecording) {
      mediaRecorderRef.current.stop();
      setIsRecording(false);
    }
  };

  const handleSendVoice = async () => {
    if (!pendingVoice) return;
    setChatError('');
    try {
      const updated = await sendChatMessage({
        conversationId: activeConv.conversationId,
        senderId: currentUserId,
        receiverId: activeConv.peerId,
        type: 'voice',
        content: pendingVoice.dataUrl,
        fileName: 'voice-message.webm',
      });
      setMessages(updated);
      setPendingVoice(null);
    } catch (err) {
      setChatError(err.message || 'Failed to send voice message.');
    }
  };

  // Video Call Handlers (Module 12)
  const handleStartVideoCall = () => {
    if (isBlocked) return;
    setChatError('');
    setChatNotice('');
    const newCallId = `CALL-${Date.now()}`;
    setActiveCallId(newCallId);
    setCallDurationSec(0);
    setCallState(CALL_STATUS.CALLING);

    signalingRef.current?.emit('call:initiate', {
      callId: newCallId,
      conversationId: activeConv.conversationId,
      callerId: currentUserId,
      callerName: currentUser?.name || 'Cozykin Member',
      callerImage: '',
      receiverId: activeConv.peerId,
    });
  };

  const handleAcceptCall = async () => {
    const callId = incomingCall?.callId || activeCallId;
    const callerId = incomingCall?.callerId || activeConv.peerId;
    setChatError('');
    try {
      setCallState(CALL_STATUS.ACCEPTED);
      setCallStartedAt(new Date().toISOString());
      setCallDurationSec(0);
      await setupPeerAndMedia(callId, callerId, false);
      signalingRef.current?.emit('call:accept', {
        callId,
        callerId,
        receiverId: currentUserId,
      });
      setIncomingCall(null);
    } catch (err) {
      setChatError(
        err.name === 'NotAllowedError'
          ? 'Camera or microphone permission was denied.'
          : err.message || 'Unable to start video call.'
      );
      cleanupWebRTC();
      setCallState(CALL_STATUS.FAILED);
    }
  };

  const handleRejectCall = () => {
    const callId = incomingCall?.callId || activeCallId;
    signalingRef.current?.emit('call:reject', {
      callId,
      callerId: incomingCall?.callerId || activeConv.peerId,
      receiverId: currentUserId,
    });
    cleanupWebRTC();
    setIncomingCall(null);
    setCallState(CALL_STATUS.REJECTED);
    setChatNotice('Video call rejected. Returned to text chat.');
  };

  const handleToggleMic = () => {
    if (!callStreamRef.current) return;
    const nextMuted = !isMicMuted;
    callStreamRef.current.getAudioTracks().forEach((track) => {
      track.enabled = !nextMuted;
    });
    setIsMicMuted(nextMuted);
    signalingRef.current?.emit('call:mute', {
      callId: activeCallId,
      muted: nextMuted,
    });
  };

  const handleToggleCamera = () => {
    if (!callStreamRef.current) return;
    const nextOff = !isCameraOff;
    callStreamRef.current.getVideoTracks().forEach((track) => {
      track.enabled = !nextOff;
    });
    setIsCameraOff(nextOff);
    signalingRef.current?.emit('call:camera', {
      callId: activeCallId,
      cameraOff: nextOff,
    });
  };

  const handleEndCall = () => {
    const endTime = new Date().toISOString();
    signalingRef.current?.emit('call:end', {
      callId: activeCallId,
      conversationId: activeConv.conversationId,
    });
    if (callStartedAt) {
      saveCallRecord({
        callId: activeCallId,
        callerId: currentUserId,
        receiverId: activeConv.peerId,
        conversationId: activeConv.conversationId,
        status: CALL_STATUS.ENDED,
        startTime: callStartedAt,
        endTime,
        durationSeconds: callDurationSec,
      });
    }
    cleanupWebRTC();
    setIncomingCall(null);
    setCallState(CALL_STATUS.ENDED);
  };

  const handleBlockUser = async () => {
    if (
      !window.confirm(
        `Block ${activeConv.peerName}? You will no longer be able to send messages or start video calls.`
      )
    ) {
      return;
    }
    const nextBlocks = await blockConversation({
      conversationId: activeConv.conversationId,
      blockedBy: currentUserId,
      blockedUserId: activeConv.peerId,
    });
    setBlockedMap({ ...nextBlocks });
    cleanupWebRTC();
    setCallState(CALL_STATUS.IDLE);
    setChatNotice(`${activeConv.peerName} has been blocked.`);
  };

  const handleReportSubmit = async (e) => {
    e.preventDefault();
    setChatError('');
    try {
      await submitUserReport({
        reporterId: currentUserId,
        reportedUserId: activeConv.peerId,
        reportedUserName: activeConv.peerName,
        reason: reportReason,
        description: reportDescription,
      });
      setShowReportModal(false);
      setReportReason('');
      setReportDescription('');
      setChatNotice('User report submitted for administrative review.');
    } catch (err) {
      setChatError(err.message || 'Unable to submit report.');
    }
  };

  return (
    <div className="chat-system-layout">
      {/* Left: Mutually Matched Conversations List */}
      <aside className="chat-conv-sidebar">
        <div className="chat-conv-sidebar-head">
          <h3>Matched Chats ({conversations.length})</h3>
        </div>
        <div className="chat-conv-list">
          {conversations.map((conv) => {
            const convMessages = getMessagesForConversation(conv.conversationId, conv.peerName);
            const lastMsg = convMessages[convMessages.length - 1];
            const convBlocked = Boolean(blockedMap[conv.conversationId]);
            return (
              <button
                key={conv.conversationId}
                type="button"
                className={`chat-conv-item ${
                  activeConv.conversationId === conv.conversationId ? 'active' : ''
                }`}
                onClick={() => {
                  setSelectedConvId(conv.conversationId);
                  setChatError('');
                  setChatNotice('');
                  setCallState(CALL_STATUS.IDLE);
                  cleanupWebRTC();
                }}
              >
                <div className="chat-avatar-wrap">
                  <img src={conv.peerImage} alt={conv.peerName} className="chat-list-avatar" />
                  <span className={`online-dot ${conv.online ? 'online' : 'offline'}`} />
                </div>
                <div className="chat-conv-meta">
                  <div className="chat-conv-top">
                    <strong>{conv.peerName}</strong>
                    {convBlocked && <span className="blocked-tag">Blocked</span>}
                  </div>
                  <p className="chat-conv-preview">
                    {lastMsg
                      ? lastMsg.type === 'text'
                        ? lastMsg.content
                        : `[${lastMsg.type.toUpperCase()}]`
                      : 'Start a conversation'}
                  </p>
                </div>
              </button>
            );
          })}
        </div>
      </aside>

      {/* Right: Active Chat Window */}
      <div className="chat-main-window">
        <div className="chat-window-header">
          <div className="chat-peer-info">
            <img
              src={activeConv.peerImage}
              alt={activeConv.peerName}
              className="chat-header-avatar"
            />
            <div>
              <h3>{activeConv.peerName}</h3>
              <span className="chat-peer-status">
                {activeConv.online ? 'Online' : 'Offline'} &bull;{' '}
                {activeConv.compatibilityPercentage}% Match
              </span>
            </div>
          </div>

          <div className="chat-header-actions">
            <button
              type="button"
              className="btn btn-navy chat-action-btn"
              disabled={isBlocked}
              onClick={handleStartVideoCall}
            >
              <Video size={15} />
              <span>Start Video Call</span>
            </button>
            <button
              type="button"
              className="btn btn-outline chat-action-btn"
              disabled={isBlocked}
              onClick={handleBlockUser}
              title="Block User"
            >
              <Ban size={15} />
              <span>{isBlocked ? 'Blocked' : 'Block'}</span>
            </button>
            <button
              type="button"
              className="btn btn-outline chat-action-btn"
              onClick={() => setShowReportModal(true)}
              title="Report User"
            >
              <Flag size={15} />
              <span>Report</span>
            </button>
          </div>
        </div>

        {/* Module 12: Optional WebRTC Video Call Panel */}
        {callState !== CALL_STATUS.IDLE && (
          <div className="video-call-panel">
            <div className="video-call-status-row">
              <div className="video-call-meta">
                <strong>
                  {incomingCall ? incomingCall.callerName : activeConv.peerName} &bull; {callState}
                </strong>
                {(callState === CALL_STATUS.CONNECTED || callState === CALL_STATUS.ACCEPTED) && (
                  <span className="video-call-timer">
                    {formatCallDuration(callDurationSec)} &bull;{' '}
                    {isMicMuted ? 'Mic Muted' : 'Mic On'} &bull;{' '}
                    {isCameraOff ? 'Camera Off' : 'Camera On'}
                  </span>
                )}
              </div>

              <div className="video-call-controls">
                {callState === CALL_STATUS.CALLING && (
                  <button
                    type="button"
                    className="btn btn-outline"
                    style={{
                      padding: '5px 10px',
                      fontSize: '0.78rem',
                      color: '#fff',
                      borderColor: 'rgba(255,255,255,0.4)',
                    }}
                    onClick={() => setCallState(CALL_STATUS.RINGING)}
                  >
                    <PhoneIncoming size={14} /> Ringing...
                  </button>
                )}

                {callState === CALL_STATUS.RINGING && (
                  <>
                    <button
                      type="button"
                      className="btn btn-primary"
                      style={{ padding: '5px 10px', fontSize: '0.78rem' }}
                      onClick={handleAcceptCall}
                    >
                      Accept Call
                    </button>
                    <button
                      type="button"
                      className="btn btn-outline"
                      style={{
                        padding: '5px 10px',
                        fontSize: '0.78rem',
                        color: '#fecaca',
                        borderColor: '#f87171',
                      }}
                      onClick={handleRejectCall}
                    >
                      Reject Call
                    </button>
                  </>
                )}

                {(callState === CALL_STATUS.ACCEPTED || callState === CALL_STATUS.CONNECTED) && (
                  <>
                    <button
                      type="button"
                      className="btn btn-outline"
                      style={{
                        padding: '5px 10px',
                        fontSize: '0.78rem',
                        color: '#fff',
                        borderColor: 'rgba(255,255,255,0.4)',
                      }}
                      onClick={handleToggleMic}
                    >
                      {isMicMuted ? <MicOff size={14} /> : <Mic size={14} />}
                      <span>{isMicMuted ? 'Unmute' : 'Mute'}</span>
                    </button>
                    <button
                      type="button"
                      className="btn btn-outline"
                      style={{
                        padding: '5px 10px',
                        fontSize: '0.78rem',
                        color: '#fff',
                        borderColor: 'rgba(255,255,255,0.4)',
                      }}
                      onClick={handleToggleCamera}
                    >
                      {isCameraOff ? <VideoOff size={14} /> : <Video size={14} />}
                      <span>{isCameraOff ? 'Camera On' : 'Camera Off'}</span>
                    </button>
                  </>
                )}

                {(callState === CALL_STATUS.CALLING ||
                  callState === CALL_STATUS.RINGING ||
                  callState === CALL_STATUS.ACCEPTED ||
                  callState === CALL_STATUS.CONNECTED) && (
                  <button
                    type="button"
                    className="btn btn-outline"
                    style={{
                      padding: '5px 10px',
                      fontSize: '0.78rem',
                      color: '#fecaca',
                      borderColor: '#ef4444',
                    }}
                    onClick={handleEndCall}
                  >
                    <PhoneOff size={14} /> End Call
                  </button>
                )}

                {(callState === CALL_STATUS.REJECTED ||
                  callState === CALL_STATUS.ENDED ||
                  callState === CALL_STATUS.FAILED) && (
                  <button
                    type="button"
                    className="btn btn-outline"
                    style={{
                      padding: '5px 10px',
                      fontSize: '0.78rem',
                      color: '#fff',
                      borderColor: 'rgba(255,255,255,0.4)',
                    }}
                    onClick={() => setCallState(CALL_STATUS.IDLE)}
                  >
                    <X size={14} /> Back to Chat
                  </button>
                )}
              </div>
            </div>

            {(callState === CALL_STATUS.ACCEPTED || callState === CALL_STATUS.CONNECTED) && (
              <div className="video-streams-grid">
                <div className="video-stream-box">
                  <video
                    ref={localVideoRef}
                    autoPlay
                    playsInline
                    muted
                    className="video-call-local"
                  />
                  <span className="video-stream-label">
                    You ({isMicMuted ? 'Muted' : 'Mic On'} • {isCameraOff ? 'Cam Off' : 'Cam On'})
                  </span>
                </div>
                <div className="video-stream-box">
                  <video ref={remoteVideoRef} autoPlay playsInline className="video-call-remote" />
                  <span className="video-stream-label">
                    {activeConv.peerName}
                    {peerMicMuted ? ' • Muted' : ''}
                    {peerCameraOff ? ' • Cam Off' : ''}
                  </span>
                </div>
              </div>
            )}
          </div>
        )}

        {chatNotice && (
          <div className="contact-success" style={{ margin: '10px 14px 0' }} role="status">
            <CheckCircle2 size={16} />
            <span>{chatNotice}</span>
          </div>
        )}

        {chatError && (
          <div className="pref-error-banner" style={{ margin: '10px 14px 0' }} role="alert">
            <AlertCircle size={16} />
            <span>{chatError}</span>
          </div>
        )}

        {/* Messages Timeline */}
        <div className="chat-messages-scroll">
          {messages.map((msg, idx) => {
            const prevMsg = messages[idx - 1];
            const currentDateLabel = formatDateSeparator(msg.timestamp);
            const prevDateLabel = prevMsg ? formatDateSeparator(prevMsg.timestamp) : null;
            const showDateSep = currentDateLabel !== prevDateLabel;
            const isSelf = String(msg.senderId) === String(currentUserId);

            return (
              <React.Fragment key={msg.id}>
                {showDateSep && (
                  <div className="chat-date-separator">
                    <span>{currentDateLabel}</span>
                  </div>
                )}
                <div className={`chat-msg-row ${isSelf ? 'sent' : 'received'}`}>
                  <div className="chat-msg-bubble">
                    {msg.type === 'text' && <p>{msg.content}</p>}
                    {msg.type === 'image' && (
                      <div className="chat-media-wrap">
                        <img src={msg.content} alt={msg.fileName || 'Attachment'} />
                      </div>
                    )}
                    {msg.type === 'voice' && (
                      <div className="chat-voice-wrap">
                        <audio controls src={msg.content} />
                      </div>
                    )}
                    <div className="chat-msg-footer">
                      <span>{formatMessageTime(msg.timestamp)}</span>
                      {isSelf && (
                        <span className="chat-read-status">
                          {msg.status === 'Read' ? <CheckCheck size={13} /> : <Check size={13} />}
                          {msg.status}
                        </span>
                      )}
                    </div>
                  </div>
                </div>
              </React.Fragment>
            );
          })}
          <div ref={messagesEndRef} />
        </div>

        {/* Pending Image / Voice Previews */}
        {pendingImage && (
          <div className="chat-attachment-preview">
            <img src={pendingImage.dataUrl} alt="Preview" />
            <span>{pendingImage.name}</span>
            <button type="button" onClick={() => setPendingImage(null)}>
              <X size={15} />
            </button>
          </div>
        )}

        {pendingVoice && (
          <div className="chat-attachment-preview">
            <audio controls src={pendingVoice.dataUrl} />
            <button type="button" className="btn btn-primary" onClick={handleSendVoice}>
              Send Voice
            </button>
            <button type="button" onClick={() => setPendingVoice(null)}>
              <X size={15} />
            </button>
          </div>
        )}

        {/* Composer */}
        {isBlocked ? (
          <div className="chat-blocked-footer">
            This conversation is blocked. Messaging and video calls are disabled.
          </div>
        ) : (
          <form className="chat-composer-bar" onSubmit={handleSendTextOrImage}>
            <input
              ref={imageInputRef}
              type="file"
              accept="image/jpeg,image/png,image/webp,image/gif"
              style={{ display: 'none' }}
              onChange={handleImageSelect}
            />
            <button
              type="button"
              className="chat-icon-btn"
              title="Send Image"
              onClick={() => imageInputRef.current?.click()}
            >
              <ImageIcon size={18} />
            </button>

            {!isRecording ? (
              <button
                type="button"
                className="chat-icon-btn"
                title="Start Voice Recording"
                onClick={handleStartRecording}
              >
                <Mic size={18} />
              </button>
            ) : (
              <button
                type="button"
                className="chat-icon-btn recording"
                title="Stop Recording"
                onClick={handleStopRecording}
              >
                <Square size={16} />
              </button>
            )}

            <input
              type="text"
              className="chat-text-input"
              placeholder="Type your message..."
              value={textInput}
              onChange={(e) => setTextInput(e.target.value)}
            />

            <button
              type="submit"
              className="btn btn-primary chat-send-btn"
              disabled={!textInput.trim() && !pendingImage}
            >
              <Send size={16} />
              <span>Send</span>
            </button>
          </form>
        )}
      </div>

      {/* Report User Modal */}
      {showReportModal && (
        <div
          className="modal-backdrop"
          role="dialog"
          aria-modal="true"
          onClick={() => setShowReportModal(false)}
        >
          <div
            className="modal-card"
            style={{ maxWidth: 460 }}
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              className="modal-close"
              aria-label="Close report modal"
              onClick={() => setShowReportModal(false)}
            >
              <X size={18} />
            </button>
            <div className="modal-body">
              <h3 style={{ marginBottom: 8 }}>Report {activeConv.peerName}</h3>
              <p style={{ fontSize: '0.88rem', color: 'var(--slate-600)', marginBottom: 14 }}>
                Select a reason to submit a report to the Cozykin Stays moderation team.
              </p>
              <form onSubmit={handleReportSubmit}>
                <div className="form-group">
                  <label htmlFor="chat-report-reason">Reason *</label>
                  <select
                    id="chat-report-reason"
                    required
                    value={reportReason}
                    onChange={(e) => setReportReason(e.target.value)}
                  >
                    <option value="">Select reason</option>
                    {REPORT_REASONS.map((r) => (
                      <option key={r} value={r}>
                        {r}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="form-group">
                  <label htmlFor="chat-report-desc">Optional Description</label>
                  <textarea
                    id="chat-report-desc"
                    rows={3}
                    placeholder="Provide additional context..."
                    value={reportDescription}
                    onChange={(e) => setReportDescription(e.target.value)}
                  />
                </div>
                <button type="submit" className="btn btn-primary" style={{ width: '100%' }}>
                  Submit Report
                </button>
              </form>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default ChatSystem;
