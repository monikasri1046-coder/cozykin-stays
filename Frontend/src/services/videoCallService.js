// Module 12: WebRTC & Socket.IO Video Call Signaling Service
// Uses socket.io-client when VITE_API_URL is configured, and BroadcastChannel for
// local two-tab WebRTC testing when backend signaling server is not yet running.

import { io } from 'socket.io-client';

const API_BASE_URL = import.meta.env.VITE_API_URL || '';
const CALL_HISTORY_KEY = 'cozykin_video_call_records_v1';

export const CALL_STATUS = {
  IDLE: 'idle',
  CALLING: 'Calling',
  RINGING: 'Ringing',
  ACCEPTED: 'Accepted',
  CONNECTED: 'Connected',
  REJECTED: 'Rejected',
  ENDED: 'Ended',
  MISSED: 'Missed',
  FAILED: 'Failed',
};

export function getIceServersConfig() {
  const iceServers = [
    { urls: 'stun:stun.l.google.com:19302' },
    { urls: 'stun:stun1.l.google.com:19302' },
  ];

  const turnUrl = import.meta.env.VITE_TURN_URL;
  const turnUsername = import.meta.env.VITE_TURN_USERNAME;
  const turnCredential = import.meta.env.VITE_TURN_CREDENTIAL;

  if (turnUrl) {
    iceServers.push({
      urls: turnUrl,
      username: turnUsername || undefined,
      credential: turnCredential || undefined,
    });
  }

  return { iceServers };
}

export function createSignalingClient(currentUserId) {
  if (API_BASE_URL) {
    const socket = io(API_BASE_URL, {
      withCredentials: true,
      transports: ['websocket', 'polling'],
      auth: { userId: currentUserId },
    });
    return {
      mode: 'socket.io',
      emit: (event, payload) => socket.emit(event, payload),
      on: (event, handler) => {
        socket.on(event, handler);
        return () => socket.off(event, handler);
      },
      disconnect: () => socket.disconnect(),
    };
  }

  // Local BroadcastChannel fallback for two-tab WebRTC testing without a backend server
  const channel =
    typeof BroadcastChannel !== 'undefined'
      ? new BroadcastChannel('cozykin_webrtc_signaling')
      : null;
  const listeners = new Map();

  if (channel) {
    channel.onmessage = (ev) => {
      const { event, payload, senderClientId } = ev.data || {};
      if (!event || senderClientId === String(currentUserId)) return;
      const handlers = listeners.get(event) || [];
      handlers.forEach((fn) => fn(payload));
    };
  }

  return {
    mode: 'local-broadcast',
    emit: (event, payload) => {
      channel?.postMessage({
        event,
        payload,
        senderClientId: String(currentUserId),
      });
    },
    on: (event, handler) => {
      const existing = listeners.get(event) || [];
      listeners.set(event, [...existing, handler]);
      return () => {
        const list = listeners.get(event) || [];
        listeners.set(
          event,
          list.filter((fn) => fn !== handler)
        );
      };
    },
    disconnect: () => {
      listeners.clear();
      channel?.close();
    },
  };
}

export function createPeerConnection({ onIceCandidate, onTrack, onConnectionStateChange }) {
  const pc = new RTCPeerConnection(getIceServersConfig());

  pc.onicecandidate = (event) => {
    if (event.candidate) {
      onIceCandidate?.(event.candidate);
    }
  };

  pc.ontrack = (event) => {
    const [remoteStream] = event.streams;
    if (remoteStream) {
      onTrack?.(remoteStream);
    }
  };

  pc.onconnectionstatechange = () => {
    onConnectionStateChange?.(pc.connectionState);
  };

  return pc;
}

export function saveCallRecord(record) {
  try {
    const raw = localStorage.getItem(CALL_HISTORY_KEY);
    const list = raw ? JSON.parse(raw) : [];
    const next = [record, ...list].slice(0, 50);
    localStorage.setItem(CALL_HISTORY_KEY, JSON.stringify(next));
    return next;
  } catch {
    return [];
  }
}
