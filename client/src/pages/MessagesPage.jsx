import { useCallback, useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { api } from '../api/client.js';
import { useAuth } from '../context/AuthContext.jsx';
import { useToast } from '../context/ToastContext.jsx';
import { timeAgo } from '../utils/format.js';
import { Avatar, Empty, Spinner } from '../components/ui.jsx';

export default function MessagesPage() {
  const { user: me, socket } = useAuth();
  const toast = useToast();
  const [params] = useSearchParams();
  const [conversations, setConversations] = useState(null);
  const [activeId, setActiveId] = useState(null);
  const [activeOther, setActiveOther] = useState(null);
  const [messages, setMessages] = useState([]);
  const [draft, setDraft] = useState('');
  const [typing, setTyping] = useState(false);
  const [dmUsername, setDmUsername] = useState('');
  const typingTimer = useRef(null);
  const bottomRef = useRef(null);
  const activeIdRef = useRef(null);
  activeIdRef.current = activeId;

  const loadConversations = useCallback(async () => {
    try { setConversations((await api('/conversations')).conversations); }
    catch (e) { toast(e.message, true); }
  }, [toast]);

  useEffect(() => { loadConversations(); }, [loadConversations]);

  const openConversation = useCallback(async (convId, other) => {
    setActiveId(convId);
    if (other) setActiveOther(other);
    try {
      const { messages: msgs } = await api(`/conversations/${convId}/messages?limit=50`);
      setMessages(msgs);
      await api(`/conversations/${convId}/read`, { method: 'PATCH' });
      loadConversations();
    } catch (e) { toast(e.message, true); }
  }, [loadConversations, toast]);

  // Deep link: /messages?user=<username> (from profile "Message") or ?conv=<id>
  useEffect(() => {
    const username = params.get('user');
    const convId = params.get('conv');
    if (convId) openConversation(convId);
    else if (username) {
      (async () => {
        try {
          const { conversation } = await api('/conversations', { method: 'POST', body: { receiverId: username } });
          const { user } = await api(`/users/${username}`);
          await loadConversations();
          openConversation(conversation.id, user);
        } catch (e) { toast(e.message, true); }
      })();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Realtime: incoming messages + typing
  useEffect(() => {
    if (!socket) return undefined;
    const onMessage = (m) => {
      if (m.conversationId === activeIdRef.current) {
        setMessages((prev) => (prev.some((x) => x.id === m.id) ? prev : [...prev, m]));
        api(`/conversations/${m.conversationId}/read`, { method: 'PATCH' }).catch(() => {});
      } else {
        loadConversations();
      }
    };
    const onTyping = ({ userId, typing: isTyping }) => {
      if (userId !== me?.id) setTyping(!!isTyping);
    };
    socket.on('message:new', onMessage);
    socket.on('typing', onTyping);
    return () => { socket.off('message:new', onMessage); socket.off('typing', onTyping); };
  }, [socket, me, loadConversations]);

  useEffect(() => { bottomRef.current?.scrollIntoView({ behavior: 'smooth' }); }, [messages]);

  const onTypingInput = () => {
    if (!socket || !activeOther) return;
    socket.emit('typing:start', { receiverId: activeOther.id });
    clearTimeout(typingTimer.current);
    typingTimer.current = setTimeout(() => socket.emit('typing:stop', { receiverId: activeOther.id }), 1500);
  };

  const send = async (e) => {
    e.preventDefault();
    const content = draft.trim();
    if (!content || !activeId) return;
    setDraft('');
    const append = (m) => setMessages((prev) => (prev.some((x) => x.id === m.id) ? prev : [...prev, m]));
    if (socket) {
      socket.emit('message:send', { conversationId: activeId, content }, (ack) => {
        if (ack?.ok) append(ack.message);
        else toast(ack?.error || 'Could not send message', true);
      });
    } else {
      try { append((await api(`/conversations/${activeId}/messages`, { method: 'POST', body: { content } })).message); }
      catch (err) { toast(err.message, true); }
    }
  };

  const startByUsername = async () => {
    const username = dmUsername.trim();
    if (!username) return;
    try {
      const { conversation } = await api('/conversations', { method: 'POST', body: { receiverId: username } });
      const { user } = await api(`/users/${username}`);
      setDmUsername('');
      await loadConversations();
      openConversation(conversation.id, user);
    } catch (err) { toast(err.message, true); }
  };

  return (
    <section>
      <h2>💬 Messages</h2>
      <div className="chat-layout">
        <div className="card conv-list">
          <h3>Conversations</h3>
          <div className="row">
            <input placeholder="Username to message" value={dmUsername} onChange={(e) => setDmUsername(e.target.value)} aria-label="Username to message" />
            <button className="btn small primary" onClick={startByUsername}>Chat</button>
          </div>
          {conversations === null ? <Spinner /> : conversations.length === 0 ? (
            <Empty>No conversations yet. Message someone by username above.</Empty>
          ) : conversations.map((c) => (
            <div key={c.id} className={`conv-item${activeId === c.id ? ' active' : ''}`}
              onClick={() => openConversation(c.id, c.otherUser)}>
              <Avatar user={c.otherUser} size="sm" />
              <div>
                <strong>{c.otherUser?.name}</strong> {c.unreadCount ? <span className="badge">{c.unreadCount}</span> : null}
                <div className="muted small">{c.lastMessage?.content || 'Say hello 👋'}</div>
              </div>
            </div>
          ))}
        </div>

        <div className="card chat-window">
          <div className="muted">
            {activeOther ? <><strong>{activeOther.name}</strong> <span className="muted">@{activeOther.username}</span></> : 'Select a conversation'}
          </div>
          <div className="chat-messages">
            {messages.map((m) => (
              <div key={m.id} className={`msg${m.senderId === me.id ? ' mine' : ''}`}>
                {m.content}
                <div className="meta">{timeAgo(m.createdAt)}{m.senderId === me.id ? (m.readBy?.length > 1 ? ' · seen' : ' · sent') : ''}</div>
              </div>
            ))}
            <div ref={bottomRef} />
          </div>
          <div className="muted small">{typing ? 'typing…' : ''}</div>
          <form className="row" onSubmit={send}>
            <input placeholder="Type a message…" autoComplete="off" value={draft}
              onChange={(e) => { setDraft(e.target.value); onTypingInput(); }} aria-label="Message" />
            <button className="btn primary" type="submit" disabled={!activeId}>Send</button>
          </form>
        </div>
      </div>
    </section>
  );
}
