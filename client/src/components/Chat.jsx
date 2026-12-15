import { useState, useEffect, useRef } from 'react';
import io from 'socket.io-client';
import { useNavigate, Link } from 'react-router-dom';
import { useAuth } from '../hooks/useAuth.js';

const SOCKET_URL = import.meta.env.VITE_SOCKET_URL || window.location.origin;

const ROOMS = [
  { id: 'general', label: 'Общий', icon: '💬' },
  { id: 'support', label: 'Поддержка', icon: '🎧' },
];

export default function Chat() {
  const socketRef = useRef(null);
  const messagesEndRef = useRef(null);
  const navigate = useNavigate();
  const { isAdmin, currentUser, logout } = useAuth();

  const formatDisplayName = (u) => {
    if (!u) return 'Гость';
    if (u.role === 'admin' || u.email === 'admin@test.ru') return 'Администратор';
    if (u.firstName) {
      const lastInitial = u.lastName ? ` ${u.lastName.charAt(0).toUpperCase()}.` : '';
      return `${u.firstName}${lastInitial}`;
    }
    return u.email;
  };

  const defaultUser = formatDisplayName(currentUser);
  const [user, setUser] = useState(defaultUser);
  const [room, setRoom] = useState('general');
  const [text, setText] = useState('');
  const [messages, setMessages] = useState([]);
  const [typingUsers, setTypingUsers] = useState([]);
  const [connected, setConnected] = useState(false);
  const [sidebarOpen, setSidebarOpen] = useState(true);

  const activePollRef = useRef(null);
  const myVotesRef = useRef({});
  const [creatingPoll, setCreatingPoll] = useState(false);
  const [pollQuestion, setPollQuestion] = useState('');
  const [pollOptions, setPollOptions] = useState(['']);
  const [pollVisible, setPollVisible] = useState(true);

  useEffect(() => {
    if (!user) return;
    const socket = io(SOCKET_URL, { 
      transports: ['polling', 'websocket'],
      reconnection: true,
      reconnectionAttempts: 10,
      reconnectionDelay: 1000,
      timeout: 20000
    });
    socketRef.current = socket;

    socket.on('connect', () => {
      setConnected(true);
      socket.emit('join room', { room, user });
    });

    socket.on('active poll', (poll) => {
      activePollRef.current = poll || null;
    });

    socket.on('disconnect', (reason) => {
      setConnected(false);
      console.log('Socket disconnected:', reason);
    });

    socket.on('connect_error', (err) => {
      console.error('Socket connection error:', err.message);
    });

    socket.on('poll created', (poll) => {
      if (poll.room === room) {
        activePollRef.current = poll;
        // Автоматически показываем виджет опроса при создании
        setPollVisible(true);
      }
    });
    socket.on('poll updated', (poll) => {
      if (poll.room === room) activePollRef.current = poll;
    });
    socket.on('poll closed', ({ pollId }) => {
      if (activePollRef.current && activePollRef.current.id === pollId) {
        activePollRef.current = null;
        setPollVisible(false);
      }
    });

    socket.on('chat message', (msg) => {
      setMessages((prev) => [...prev, msg]);
      setTimeout(() => { messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' }); }, 100);
    });

    socket.on('typing', ({ user: tUser }) => {
      if (tUser === user) return;
      setTypingUsers((prev) => (prev.includes(tUser) ? prev : [...prev, tUser]));
      setTimeout(() => { setTypingUsers((prev) => prev.filter((u) => u !== tUser)); }, 3000);
    });

    return () => {
      socket.disconnect();
      socketRef.current = null;
    };
  }, [user, room]);

  const handleSend = (e) => {
    e.preventDefault();
    const socket = socketRef.current;
    if (!socket || !text.trim()) return;
    socket.emit('chat message', { room, text: text.trim(), user: user.trim() });
    setText('');
  };

  const handleTyping = () => {
    const socket = socketRef.current;
    if (!socket) return;
    socket.emit('typing', { room, user: user.trim() });
  };

  const handleVote = (optionIndex) => {
    const socket = socketRef.current;
    if (!socket || !activePollRef.current) return;
    if (myVotesRef.current[activePollRef.current.id] !== undefined) return;
    socket.emit('vote', {
      pollId: activePollRef.current.id,
      optionIndex,
      user: user.trim() || 'Аноним'
    });
    myVotesRef.current = { ...myVotesRef.current, [activePollRef.current.id]: optionIndex };
  };

  const handleClosePoll = () => {
    const socket = socketRef.current;
    if (!socket || !activePollRef.current) return;
    socket.emit('close poll', { pollId: activePollRef.current.id });
    activePollRef.current = null;
    setPollVisible(false);
  };

  const submitPoll = (e) => {
    e.preventDefault();
    const socket = socketRef.current;
    if (!socket) return;
    const question = pollQuestion.trim();
    const options = pollOptions.map(o => o.trim()).filter(Boolean);
    if (!question || options.length < 2) return;
    socket.emit('create poll', { room, question, options });
    setCreatingPoll(false);
    setPollQuestion('');
    setPollOptions(['']);
  };

  const addPollOption = () => setPollOptions([...pollOptions, '']);
  const removePollOption = (index) => {
    if (pollOptions.length <= 2) return;
    setPollOptions(pollOptions.filter((_, i) => i !== index));
  };
  const updatePollOption = (index, value) => {
    const next = [...pollOptions];
    next[index] = value;
    setPollOptions(next);
  };

  const activePoll = activePollRef.current;
  const totalVotes = activePoll
    ? activePoll.options.reduce((sum, opt) => sum + opt.votes, 0)
    : 0;
  const optionPercent = (votes) => totalVotes ? Math.round((votes / totalVotes) * 100) : 0;

  return (
    <div className={`app-wrapper chat-page ${sidebarOpen ? 'sidebar-open' : ''}`}>
      <button className="sidebar-toggle" onClick={() => setSidebarOpen(!sidebarOpen)} aria-label={sidebarOpen ? 'Закрыть меню' : 'Открыть меню'}>
        {sidebarOpen ? '✕' : '☰'}
      </button>

      <aside className="room-sidebar" style={{ transform: sidebarOpen ? 'translateX(0)' : 'translateX(-100%)' }}>
        <div className="room-sidebar-head">
          <span className="room-sidebar-icon">💬</span>
          <span className="room-sidebar-title">Чат</span>
        </div>
        <Link to="/" className="room-nav-link">
          <button type="button" className="room-nav-button">← На главную</button>
        </Link>

        <div className="room-list-label">Комнаты</div>
        {ROOMS.map((r) => (
          <button
            key={r.id}
            onClick={() => { setRoom(r.id); }}
            className={`room-button${room === r.id ? ' active' : ''}`}
          >
            <span className="room-icon">{r.icon}</span>
            <span>{r.label}</span>
          </button>
        ))}

        {isAdmin && room === 'general' && (
          <>
            <div className="room-list-label" style={{ marginTop: 16 }}>Опросы</div>
            {!creatingPoll && !activePoll && (
              <button className="room-button poll-btn" onClick={() => setCreatingPoll(true)}>
                ➕ Создать опрос
              </button>
            )}
            {creatingPoll && (
              <button className="room-button" disabled style={{ opacity: 0.6 }}>
                Создание опроса...
              </button>
            )}
            {activePoll && !creatingPoll && (
              <div className="active-poll-mini">
                <div className="active-poll-question">{activePoll.question}</div>
                <div style={{ display: 'flex', gap: 6, marginTop: 8 }}>
                  <button className="room-button secondary" onClick={() => setPollVisible(!pollVisible)} style={{ flex: 1, fontSize: '0.8rem', padding: '6px' }}>
                    {pollVisible ? '🙈 Скрыть' : '👁 Показать'}
                  </button>
                  <button className="room-button danger" onClick={handleClosePoll} style={{ flex: 1, fontSize: '0.8rem', padding: '6px' }}>
                    Завершить
                  </button>
                </div>
              </div>
            )}
          </>
        )}

        <div className="room-sidebar-footer">
          <div className="room-user">{user}</div>
          <button className="room-logout" onClick={() => { logout(); navigate('/login', { replace: true }); }}>
            🚪 Выход
          </button>
        </div>
      </aside>

      {sidebarOpen && <div className="sidebar-overlay" onClick={() => setSidebarOpen(false)}></div>}

      <main className="chat-main">
        <header className="chat-header">
          <div className="room-name">
            <span className="room-icon">{ROOMS.find(r => r.id === room)?.icon || '💬'}</span>
            <span>{ROOMS.find(r => r.id === room)?.label || room}</span>
          </div>
          <div className="chat-status">
            {connected ? <span className="status-dot status-online"></span> : <span className="status-dot status-offline"></span>}
            {connected ? 'Подключено' : 'Отключено'}
          </div>
          <div className="chat-actions">
            {!creatingPoll && isAdmin && room === 'general' && !activePoll && (
              <button className="btn secondary" onClick={() => setCreatingPoll(true)}>Создать опрос</button>
            )}
            {activePoll && !creatingPoll && (
              <button className="btn secondary" onClick={() => setPollVisible(!pollVisible)} style={{ marginLeft: 6 }}>
                {pollVisible ? '🙈 Скрыть опрос' : '👁 Показать опрос'}
              </button>
            )}
          </div>
        </header>

        {creatingPoll && (
          <div className="create-poll-card">
            <form onSubmit={submitPoll} className="create-poll-form">
              <h3>Создать опрос</h3>
              <div className="input-group">
                <label>Вопрос</label>
                <input type="text" value={pollQuestion} onChange={(e) => setPollQuestion(e.target.value)} placeholder="Какую лотерею запустить следующей?" required autoFocus />
              </div>
              <div className="input-group" style={{ marginTop: 8 }}>
                <label>Варианты ответа</label>
                {pollOptions.map((opt, i) => (
                  <div key={i} style={{ display: 'flex', gap: 6, marginBottom: 6 }}>
                    <input type="text" value={opt} onChange={(e) => updatePollOption(i, e.target.value)} placeholder={`Вариант ${i + 1}`} required style={{ flex: 1 }} />
                    <button type="button" onClick={() => removePollOption(i)} disabled={pollOptions.length <= 2} className="icon-btn">×</button>
                  </div>
                ))}
                <button type="button" onClick={addPollOption} className="btn secondary" style={{ width: '100%', marginTop: 4 }}>+ Добавить вариант</button>
              </div>
              <div style={{ marginTop: 12, display: 'flex', gap: 8 }}>
                <button type="submit" className="btn primary">Создать опрос</button>
                <button type="button" className="btn secondary" onClick={() => setCreatingPoll(false)}>Отмена</button>
              </div>
            </form>
          </div>
        )}

        {typingUsers.length > 0 && (
          <div className="typing-indicator">
            {typingUsers.join(', ')} {typingUsers.length === 1 ? 'печатает...' : 'печатают...'}
          </div>
        )}

        <div className="messages" ref={messagesEndRef}>
          {messages.length === 0 && <div className="empty">Сообщений пока нет. Напишите первое!</div>}
          {messages.map((msg, i) => (
            <div key={msg.id || i} className={`message ${msg.system ? 'message-system' : (msg.user === user ? 'message-own' : 'message-other')}`}>
              {!msg.system && (
                <div className="message-header">
                  <span className="message-user">{msg.user}</span>
                  <span className="message-time">{new Date(msg.createdAt).toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' })}</span>
                </div>
              )}
              <div className="message-text">{msg.text}</div>
            </div>
          ))}
        </div>

        <form onSubmit={handleSend} className="chat-form">
          <input
            type="text"
            value={text}
            onChange={(e) => { setText(e.target.value); handleTyping(); }}
            onKeyDown={(e) => { if (e.key === 'Enter') handleTyping(); }}
            placeholder="Сообщение..."
            disabled={!connected}
          />
          <button type="submit" className="btn primary" disabled={!connected || !text.trim()}>Отправить</button>
        </form>

        {!connected && <div className="msg msg-error chat-error">Соединение потеряно. Переподключение...</div>}
      </main>

      {activePoll && pollVisible && (
        <div className="poll-widget">
          <div style={{ fontWeight: '700', fontSize: 16, marginBottom: 8, display: 'flex', alignItems: 'center', gap: 8 }}>📊 Опрос</div>
          <div style={{ fontWeight: '600', marginBottom: 12 }}>{activePoll.question}</div>
          {activePoll.options.map((opt, i) => {
            const pct = optionPercent(opt.votes);
            const alreadyVoted = myVotesRef.current[activePoll.id] !== undefined;
            return (
              <div key={i} style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 10 }}>
                <button onClick={() => handleVote(i)} disabled={alreadyVoted} className="poll-vote-btn" style={{ background: myVotesRef.current[activePoll.id] === i ? '#e3f2fd' : '#fff' }}>
                  ●
                </button>
                <div style={{ flex: 1, fontSize: 14 }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 2 }}>
                    <span>{opt.text}</span>
                    <span style={{ fontWeight: '600', color: '#333' }}>{opt.votes}</span>
                  </div>
                  <div style={{ height: 6, background: '#eee', borderRadius: 3, overflow: 'hidden', width: '100%' }}>
                    <div style={{ width: `${pct}%`, height: '100%', background: myVotesRef.current[activePoll.id] === i ? '#4caf50' : '#1976d2' }}></div>
                  </div>
                  <div style={{ fontSize: 12, color: '#666', marginTop: 2 }}>{pct}%</div>
                </div>
              </div>
            );
          })}
          <div style={{ marginTop: 10, paddingTop: 10, borderTop: '1px solid #eee', fontSize: 13, color: '#555' }}>Всего проголосовало: <strong style={{ color: '#333' }}>{totalVotes}</strong></div>
          {myVotesRef.current[activePoll.id] !== undefined && (
            <div style={{ marginTop: 8, fontSize: 13, color: '#4caf50', fontWeight: '600' }}>Вы голосовали за: {activePoll.options[myVotesRef.current[activePoll.id]].text}</div>
          )}
          {isAdmin && (
            <button onClick={handleClosePoll} className="btn danger" style={{ marginTop: 12, width: '100%' }}>Завершить опрос</button>
          )}
        </div>
      )}
    </div>
  );
}