import React, { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { io } from 'socket.io-client';
import { API_BASE_URL } from '../services/apiClient';
import { useAuth } from '../context/AuthContext';
import { Action, Field, Records, api, media, money, useResource } from './shared';

export function Roommates() {
  const { user } = useAuth();
  const verification = useResource(user?.role === 'user' ? '/verification/status' : null);
  return (
    <section className="live container">
      <h2>Find a roommate</h2>
      <p>Only profiles with the same declared gender appear here.</p>
      {!user ? (
        <Link to="/login">Sign in to discover roommates</Link>
      ) : user.role !== 'user' ? (
        <p>Roommate matching is available to resident accounts.</p>
      ) : verification.pending ? (
        verification.pending
      ) : verification.data.status !== 'Verified' ? (
        <Link to="/user-dashboard?tab=Verification">Complete verification first</Link>
      ) : (
        <Records path="/roommates/find">
          {(r, reload) => (
            <>
              <h3>
                {r.fullName} · {r.compatibilityPercentage}% compatible
              </h3>
              <p>
                {r.userCategory} · {r.preferredLocation || r.city}
              </p>
              {r.preferences.maxBudget != null && (
                <p>Budget up to {money(r.preferences.maxBudget)}</p>
              )}
              {r.eligibleForRequest ? (
                <Action
                  label="Send request"
                  path="/roommates/requests"
                  body={{ receiverId: r.id }}
                  done={reload}
                />
              ) : (
                <p>Budget overlap and at least 50% compatibility are required.</p>
              )}
              <Action
                label="Block"
                path="/roommates/block"
                body={{ targetUserId: r.id }}
                confirm="Block this profile?"
                done={reload}
              />
            </>
          )}
        </Records>
      )}
    </section>
  );
}

export function Matches() {
  const { user } = useAuth();
  return (
    <Records path="/roommates/requests">
      {(r, reload) => {
        const sent = r.sender_id === user.id;
        const canAccept = sent ? r.status === 'ReceiverAccepted' : r.status === 'Pending';
        return (
          <>
            <h3>{sent ? r.receiver_name : r.sender_name}</h3>
            <p>
              {sent ? 'Sent' : 'Received'} · {r.status}
            </p>
            {['Pending', 'ReceiverAccepted'].includes(r.status) && (
              <div className="live-actions">
                {[...(canAccept ? ['Accept'] : []), sent ? 'Cancel' : 'Reject'].map((decision) => (
                  <Action
                    key={decision}
                    label={decision}
                    path={'/roommates/requests/' + r.id + '/respond'}
                    method="PATCH"
                    body={{ decision }}
                    done={reload}
                  />
                ))}
              </div>
            )}
          </>
        );
      }}
    </Records>
  );
}

function Call({ socket, id }) {
  const local = useRef(),
    remote = useRef(),
    peer = useRef(),
    offer = useRef();
  const generation = useRef(0);
  const [state, setState] = useState('idle');
  const [error, setError] = useState('');
  function signal(data) {
    socket.emit('webrtc:signal', { matchId: id, signal: data });
  }
  function stop() {
    generation.current++;
    peer.current?.close();
    peer.current = null;
    local.current?.srcObject?.getTracks().forEach((track) => track.stop());
    if (local.current) local.current.srcObject = null;
    if (remote.current) remote.current.srcObject = null;
    offer.current = null;
    setState('idle');
  }
  useEffect(() => {
    const video = local.current;
    async function receive(event) {
      if (event.matchId !== id || !event.signal) return;
      const data = event.signal;
      if (data.type === 'end') stop();
      if (data.type === 'offer' && !peer.current) {
        offer.current = data;
        setState('incoming');
      }
      if (data.type === 'answer' && peer.current) {
        try {
          await peer.current.setRemoteDescription(data);
          setState('connected');
        } catch (err) {
          setError(err.message);
          stop();
        }
      }
    }
    socket.on('webrtc:signal', receive);
    return () => {
      socket.off('webrtc:signal', receive);
      if (peer.current) signal({ type: 'end' });
      peer.current?.close();
      video?.srcObject?.getTracks().forEach((track) => track.stop());
    };
  }, [socket, id]);
  async function start() {
    const attempt = ++generation.current;
    setError('');
    setState('connecting');
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: true, audio: true });
      if (!local.current || attempt !== generation.current) {
        stream.getTracks().forEach((t) => t.stop());
        return;
      }
      local.current.srcObject = stream;
      const iceServers = [{ urls: 'stun:stun.l.google.com:19302' }];
      if (import.meta.env.VITE_TURN_URL)
        iceServers.push({
          urls: import.meta.env.VITE_TURN_URL,
          username: import.meta.env.VITE_TURN_USERNAME,
          credential: import.meta.env.VITE_TURN_CREDENTIAL,
        });
      else {
        const servers = await api('/chat/' + id + '/ice-servers');
        if (!local.current || attempt !== generation.current) return;
        iceServers.push(...servers);
      }
      const pc = new RTCPeerConnection({ iceServers });
      peer.current = pc;
      stream.getTracks().forEach((track) => pc.addTrack(track, stream));
      pc.ontrack = (e) => {
        if (remote.current) remote.current.srcObject = e.streams[0];
      };
      pc.onicecandidate = (e) => {
        if (!e.candidate && peer.current === pc) signal(pc.localDescription.toJSON());
      };
      pc.onconnectionstatechange = () => {
        if (pc.connectionState === 'failed') {
          setError('Call connection failed.');
          stop();
        }
      };
      if (offer.current) {
        await pc.setRemoteDescription(offer.current);
        setState('connected');
      }
      await pc.setLocalDescription();
    } catch (err) {
      if (attempt === generation.current) {
        setError(err.message);
        stop();
      }
    }
  }
  return (
    <div>
      {['idle', 'incoming'].includes(state) && (
        <button onClick={start}>{state === 'idle' ? 'Video call' : 'Accept call'}</button>
      )}
      {state !== 'idle' && (
        <button
          onClick={() => {
            signal({ type: 'end' });
            stop();
          }}
        >
          End call
        </button>
      )}
      {error && <p role="alert">{error}</p>}
      <video ref={local} autoPlay muted playsInline hidden={state === 'idle'} />
      <video ref={remote} autoPlay playsInline hidden={state !== 'connected'} />
    </div>
  );
}

function Conversation({ row, back }) {
  const id = row.match_id;
  const path = '/chat/' + id + '/messages';
  const { data, pending, reload } = useResource(path);
  const [socket, setSocket] = useState(null);
  useEffect(() => {
    const client = io(API_BASE_URL, { withCredentials: true });
    client.on('connect', () => {
      client.emit('chat:join', id);
      setSocket(client);
      reload();
    });
    client.on('disconnect', (reason) => {
      setSocket(null);
      if (reason === 'io server disconnect') window.location.reload();
    });
    client.on('chat:blocked', (event) => {
      if (event.partnerId === row.partner_id) back();
    });
    client.on('chat:message', (event) => {
      if (event.matchId === id) reload();
    });
    return () => client.disconnect();
  }, [id]);
  return (
    <>
      <button onClick={back}>All conversations</button>
      <h3>{row.partner_name}</h3>
      {socket ? (
        <Call socket={socket} id={id} />
      ) : (
        <button onClick={reload}>Refresh messages</button>
      )}
      {pending ||
        data.map((m) => (
          <p key={m.id}>
            <strong>{m.sender_id === row.partner_id ? row.partner_name : 'You'} </strong>
            {m.message_text}{' '}
            {m.attachment_url && <img src={media(m.attachment_url)} alt="Attachment" />}
          </p>
        ))}
      <Action
        label="Send"
        multipart
        reset
        run={async (fields) => {
          fields.set('messageType', fields.has('attachment') ? 'image' : 'text');
          await api(path, { method: 'POST', body: fields });
          socket?.emit('chat:message', { matchId: id });
        }}
        done={reload}
      >
        <Field name="messageText" label="Message" required={false} />
        <Field name="attachment" type="file" required={false} accept="image/*" />
      </Action>
      <Action
        label="Block partner"
        confirm="End chat and block this user?"
        path="/roommates/block"
        body={{ targetUserId: row.partner_id }}
        done={back}
      />
    </>
  );
}

export function Messages() {
  const [selected, setSelected] = useState(null);
  return selected ? (
    <Conversation row={selected} back={() => setSelected(null)} />
  ) : (
    <Records path="/chat/conversations">
      {(r) => (
        <>
          <button onClick={() => setSelected(r)}>{r.partner_name}</button> {r.last_message}
        </>
      )}
    </Records>
  );
}
