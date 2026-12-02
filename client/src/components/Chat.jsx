import { useState, useEffect, useRef } from 'react';
import io from 'socket.io-client';
import { useNavigate, Link } from 'react-router-dom';
import { useAuth } from '../hooks/useAuth.js';

const SOCKET_URL = import.meta.env.VITE_SOCKET_URL || 'http://localhost:3000';

const ROOMS = [
  { id: 'general', label: 'Общий' },
  { id: 'support', label: 'Поддержка' },
  { id: 'orders', label: 'Заказы' },
];

export default function Chat() {
  const socketRef = useRef(null);
  const messagesEndRef = useRef(null);
  const navigate = useNavigate();
  const { isAdmin, currentUser, logout } = useAuth();

  const formatDisplayName = (u) => {
    if (isAdmin) return 'Администратор';
    if (u?.firstName) {
      const lastInitial = u.lastName ? ` ${u.lastName.charAt(0).toUpperCase()}.` : '';
      return `${u.firstName}${lastInitial}`;
    }
    return u?.email || 'Гость';
  };

  const defaultUser = formatDisplayName(currentUser);
  const [user, setUser] = useState(defaultUser);
  const [room, setRoom] = useState('general');
  const [text, setText] = useState('');
  const [messages, setMessages] = useState([]);
  const [typingUsers, setTypingUsers] = useState([]);
  const [connected, setConnected] = useState(false);

  // Опросы (доп. функция)
  const [activePoll, setActivePoll] = useState(null);
  const [myVotes, setMyVotes] = useState({}); // pollId -> optionIndex
  const [pollVisible, setPollVisible] = useState(true);
  const [creatingPoll, setCreatingPoll] = useState(false);
  const [pollQuestion, setPollQuestion] = useState('');
  const [pollOptions, setPollOptions] = useState(['']); // массив полей ввода вариантов

  useEffect(() => {
    if (!user) return;
    const socket = io(SOCKET_URL, { transports: ['websocket', 'polling'] });
    socketRef.current = socket;

    socket.on('connect', () => {
      setConnected(true);
      // Присоединяемся к комнате только после установки соединения
      socket.emit('join room', { room, user });
      fetch(`${SOCKET_URL.replace('ws', 'http')}/api/messages?room=${encodeURIComponent(room)}&limit=100`)
        .then((r) => r.json())
        .then((data) => { if (Array.isArray(data)) setMessages(data); })
        .catch((err) => console.error('Не удалось загрузить историю:', err));
    });
    socket.on('disconnect', () => setConnected(false));

    // Уведомления о входе/выходе пользователей
    socket.on('user joined', ({ user: u, room: r }) => {
      if (r !== room) return;
      setMessages(prev => [...prev, {
        id: 'sys-' + Date.now(),
        user: 'Система',
        text: `${u} вошёл в комнату`,
        createdAt: new Date(),
        system: true
      }]);
    });

    socket.on('user left', ({ user: u, room: r }) => {
      if (r !== room) return;
      setMessages(prev => [...prev, {
        id: 'sys-' + Date.now(),
        user: 'Система',
        text: `${u} покинул комнату`,
        createdAt: new Date(),
        system: true
      }]);
    });

    // Опросы в реальном времени
    socket.on('poll created', (poll) => {
      if (poll.room === room) setActivePoll(poll);
    });
    socket.on('poll updated', (poll) => {
      if (poll.room === room) setActivePoll(poll);
    });
    socket.on('poll closed', ({ pollId }) => {
      if (activePoll && activePoll.id === pollId) {
        setActivePoll(null);
        setPollVisible(true);
      }
    });

    // Получение сообщений и индикатор набора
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

  // Голосование в опросе
  const handleVote = (optionIndex) => {
    const socket = socketRef.current;
    if (!socket || !activePoll) return;
    if (myVotes[activePoll.id] !== undefined) return;
    socket.emit('vote', {
      pollId: activePoll.id,
      optionIndex,
      user: user.trim() || 'Аноним'
    });
    setMyVotes(prev => ({ ...prev, [activePoll.id]: optionIndex }));
  };

  // Завершение опроса (только админ)
  const handleClosePoll = () => {
    const socket = socketRef.current;
    if (!socket || !activePoll) return;
    socket.emit('close poll', { pollId: activePoll.id });
    setActivePoll(null);
  };

  // Создание опроса (только админ)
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

  const addPollOption = () => {
    setPollOptions([...pollOptions, '']);
  };

  const removePollOption = (index) => {
    if (pollOptions.length <= 2) return; // минимум 2 поля
    setPollOptions(pollOptions.filter((_, i) => i !== index));
  };

  const updatePollOption = (index, value) => {
    const next = [...pollOptions];
    next[index] = value;
    setPollOptions(next);
  };

  // Подсчёт статистики опроса
  const totalVotes = activePoll
    ? activePoll.options.reduce((sum, opt) => sum + opt.votes, 0)
    : 0;

  const optionPercent = (votes) => {
    if (!totalVotes) return 0;
    return Math.round((votes / totalVotes) * 100);
  };

  return (
    <div className="app-wrapper" style={{ display: 'flex', height: '100vh', maxHeight: '100vh' }}>
      <nav className="room-sidebar" style={{
        width: 220,
        background: '#fff',
        borderRight: '1px solid #e5e7eb',
        display: 'flex',
        flexDirection: 'column',
        padding: 16,
        gap: 8,
        flexShrink: 0
      }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 16 }}>
          <span style={{ fontWeight: 700, fontSize: '1.1rem' }}>💬</span>
          <span style={{ fontWeight: 700, fontSize: '0.95rem' }}>Чат</span>
        </div>
        <Link to="/" style={{ textDecoration: 'none' }}>
          <button type="button" style={{ width: '100%', padding: 8, border: '1px solid #d1d5db', borderRadius: 6, background: '#fff', cursor: 'pointer', textAlign: 'left', fontSize: '0.9rem' }}>
            ← На главную
          </button>
        </Link>
        <div style={{ fontSize: '0.8rem', fontWeight: 600, color: '#6b7280', textTransform: 'uppercase', marginBottom: 8 }}>
          Комнаты
        </div>
        {ROOMS.map((r) => (
          <button
            key={r.id}
            onClick={() => setRoom(r.id)}
            style={{
              width: '100%',
              padding: 10,
              marginBottom: 6,
              border: `1px solid ${room === r.id ? '#2563eb' : '#d1d5db'}`,
              borderRadius: 8,
              background: room === r.id ? '#eef2ff' : '#fff',
              color: room === r.id ? '#1d4ed8' : '#111827',
              cursor: 'pointer',
              fontSize: '0.9rem',
              textAlign: 'left',
              fontWeight: room === r.id ? 600 : 400
            }}
          >
            {r.label}
          </button>
        ))}
        <div style={{ marginTop: 'auto', paddingTop: 12, borderTop: '1px solid #e5e7eb', fontSize: '0.85rem', color: '#555' }}>
          {user}
        </div>
        <button
          onClick={() => { logout(); navigate('/login', { replace: true }); }}
          style={{
            width: '100%',
            padding: 8,
            marginTop: 8,
            border: '1px solid #b91c1c',
            borderRadius: 6,
            background: '#fff',
            color: '#b91c1c',
            cursor: 'pointer',
            fontSize: '0.85rem'
          }}
        >
          🚪 Выход
        </button>
      </nav>

      <main style={{ flex: 1, display: 'flex', flexDirection: 'column', minWidth: 0 }}>
        <header className="chat-header" style={{ padding: '14px 20px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <span className="room-name">{ROOMS.find(r => r.id === room)?.label || room}</span>
          </div>
          <div className="chat-status">
            {connected ? (
              <span className="status-dot status-online"></span>
            ) : (
              <span className="status-dot status-offline"></span>
            )}
            {connected ? 'Подключено' : 'Отключено'}
          </div>
          <div className="chat-actions">
            {!creatingPoll && isAdmin && (
              <button className="btn secondary" onClick={() => setCreatingPoll(true)}>Создать опрос</button>
            )}
            {activePoll && !creatingPoll && (
              <button
                className="btn secondary"
                onClick={() => setPollVisible(!pollVisible)}
                style={{ marginLeft: 6 }}
              >
                {pollVisible ? 'Убрать опрос' : 'Показать опрос'}
              </button>
            )}
          </div>
        </header>

        {creatingPoll && (
          <div className="create-poll-card" style={{ padding: '0 20px 12px 20px' }}>
            <form onSubmit={submitPoll} className="create-poll-form">
              <h3 style={{ margin: '0 0 10px 0' }}>Создать опрос</h3>
              <div className="input-group">
                <label>Вопрос</label>
                <input
                  type="text"
                  value={pollQuestion}
                  onChange={(e) => setPollQuestion(e.target.value)}
                  placeholder="Какую лотерею запустить следующей?"
                  required
                />
              </div>
              <div className="input-group" style={{ marginTop: 8 }}>
                <label>Варианты ответа</label>
                {pollOptions.map((opt, i) => (
                  <div key={i} style={{ display: 'flex', gap: 6, marginBottom: 6 }}>
                    <input
                      type="text"
                      value={opt}
                      onChange={(e) => updatePollOption(i, e.target.value)}
                      placeholder={`Вариант ${i + 1}`}
                      required
                      style={{ flex: 1 }}
                    />
                    <button
                      type="button"
                      onClick={() => removePollOption(i)}
                      disabled={pollOptions.length <= 2}
                      style={{
                        padding: '0 8px',
                        border: '1px solid #d1d5db',
                        borderRadius: 6,
                        background: '#fff',
                        cursor: pollOptions.length <= 2 ? 'not-allowed' : 'pointer',
                        fontSize: '0.85rem',
                        color: pollOptions.length <= 2 ? '#9ca3af' : '#b91c1c'
                      }}
                    >
                      ×
                    </button>
                  </div>
                ))}
                <button
                  type="button"
                  onClick={addPollOption}
                  style={{
                    marginTop: 4,
                    padding: '6px 12px',
                    border: '1px solid #2563eb',
                    borderRadius: 6,
                    background: '#fff',
                    color: '#2563eb',
                    cursor: 'pointer',
                    fontSize: '0.85rem'
                  }}
                >
                  + Добавить вариант
                </button>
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

        <div className="messages" ref={messagesEndRef} style={{ padding: '20px 20px 0 20px' }}>
          {messages.length === 0 && (
            <div className="empty">Сообщений пока нет. Напишите первое!</div>
          )}
          {messages.map((msg, i) => (
            <div
              key={msg.id || i}
              className={`message ${msg.system ? 'message-system' : (msg.user === user ? 'message-own' : 'message-other')}`}
            >
              {!msg.system && (
                <div className="message-header">
                  <span className="message-user">{msg.user}</span>
                  <span className="message-time">
                    {new Date(msg.createdAt).toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' })}
                  </span>
                </div>
              )}
              <div className="message-text">{msg.text}</div>
            </div>
          ))}
        </div>

        <form onSubmit={handleSend} className="chat-form" style={{ padding: '14px 20px' }}>
          <input
            type="text"
            value={text}
            onChange={(e) => {
              setText(e.target.value);
              handleTyping();
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter') handleTyping();
            }}
            placeholder="Сообщение..."
            disabled={!connected}
          />
          <button type="submit" className="btn primary" disabled={!connected || !text.trim()}>
            Отправить
          </button>
        </form>

        {!connected && (
          <div className="msg msg-error" style={{ marginLeft: 20, marginRight: 20 }}>Соединение потеряно. Переподключение...</div>
        )}
      </main>

      {/* Виджет опроса справа снизу — position: fixed, не сдвигает основной контент */}
      {activePoll && pollVisible && (
        <div
          className="poll-widget"
          style={{
            position: 'fixed',
            bottom: 20,
            right: 20,
            width: 320,
            background: '#fff',
            border: '1px solid #ddd',
            borderRadius: 12,
            boxShadow: '0 4px 12px rgba(0,0,0,0.15)',
            padding: 16,
            zIndex: 1000,
            fontFamily: 'inherit',
            fontSize: 14
          }}
        >
          <div style={{ fontWeight: '700', fontSize: 16, marginBottom: 8, display: 'flex', alignItems: 'center', gap: 8 }}>
            📊 Опрос
          </div>
          <div style={{ fontWeight: '600', marginBottom: 12 }}>{activePoll.question}</div>
          {activePoll.options.map((opt, i) => {
            const pct = optionPercent(opt.votes);
            const alreadyVoted = myVotes[activePoll.id] !== undefined;
            return (
              <div
                key={i}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 8,
                  marginBottom: 10
                }}
              >
                <button
                  onClick={() => handleVote(i)}
                  disabled={alreadyVoted}
                  style={{
                    padding: 6,
                    borderRadius: 6,
                    border: '1px solid #ccc',
                    background: myVotes[activePoll.id] === i ? '#e3f2fd' : '#fff',
                    cursor: alreadyVoted ? 'not-allowed' : 'pointer',
                    fontSize: 13,
                    width: 34,
                    height: 34,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center'
                  }}
                >
                  ●
                </button>
                <div style={{ flex: 1, fontSize: 14 }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 2 }}>
                    <span>{opt.text}</span>
                    <span style={{ fontWeight: '600', color: '#333' }}>{opt.votes}</span>
                  </div>
                  <div
                    style={{
                      height: 6,
                      background: '#eee',
                      borderRadius: 3,
                      overflow: 'hidden',
                      width: '100%'
                    }}
                  >
                    <div
                      style={{
                        width: `${pct}%`,
                        height: '100%',
                        background: myVotes[activePoll.id] === i ? '#4caf50' : '#1976d2'
                      }}
                    ></div>
                  </div>
                  <div style={{ fontSize: 12, color: '#666', marginTop: 2 }}>
                    {pct}%
                  </div>
                </div>
              </div>
            );
          })}
          <div style={{ marginTop: 10, paddingTop: 10, borderTop: '1px solid #eee', fontSize: 13, color: '#555' }}>
            Всего проголосовало: <strong style={{ color: '#333' }}>{totalVotes}</strong>
          </div>
          {myVotes[activePoll.id] !== undefined && (
            <div style={{ marginTop: 8, fontSize: 13, color: '#4caf50', fontWeight: '600' }}>
              Вы голосовали за: {activePoll.options[myVotes[activePoll.id]].text}
            </div>
          )}
          {isAdmin && (
            <button
              onClick={handleClosePoll}
              style={{
                marginTop: 12,
                width: '100%',
                padding: 8,
                background: '#f44336',
                color: '#fff',
                border: 'none',
                borderRadius: 6,
                cursor: 'pointer',
                fontSize: 13,
                fontWeight: '600'
              }}
            >
              Завершить опрос
            </button>
          )}
        </div>
      )}
    </div>
  );
}
