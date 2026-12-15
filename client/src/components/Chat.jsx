import { useState, useEffect, useRef, useCallback } from 'react';
import io from 'socket.io-client';
import { useNavigate, Link } from 'react-router-dom';
import { useAuth } from '../hooks/useAuth.js';
import api from '../api.js';

const SOCKET_URL = import.meta.env.VITE_SOCKET_URL || window.location.origin;
const ADMIN_NAME = 'Администратор';

const ROOMS = [
  { id: 'general', label: 'Общий', icon: '💬' },
  { id: 'support', label: 'Поддержка', icon: '🎧' },
];

const isMobileViewport = () => typeof window !== 'undefined' && window.innerWidth <= 720;

export default function Chat() {
  const socketRef = useRef(null);
  const messagesRef = useRef(null);
  const historyRequestRef = useRef(0);
  const myVotesRef = useRef({});
  const navigate = useNavigate();
  const { isAdmin, currentUser, logout } = useAuth();

  const formatDisplayName = (u) => {
    if (!u) return 'Гость';
    if (u.role === 'admin' || u.email === 'admin@test.ru') return ADMIN_NAME;
    if (u.firstName) {
      const lastInitial = u.lastName ? ` ${u.lastName.charAt(0).toUpperCase()}.` : '';
      return `${u.firstName}${lastInitial}`;
    }
    return u.email;
  };

  const defaultUser = formatDisplayName(currentUser);
  const supportKey = (currentUser?.email || defaultUser || '').trim().toLowerCase();
  const [user] = useState(defaultUser);
  const [room, setRoom] = useState('general');
  const [text, setText] = useState('');
  const [messages, setMessages] = useState([]);
  const [typingUsers, setTypingUsers] = useState([]);
  const [connected, setConnected] = useState(false);
  const [sidebarOpen, setSidebarOpen] = useState(() => !isMobileViewport());
  const [activePoll, setActivePoll] = useState(null);
  const [creatingPoll, setCreatingPoll] = useState(false);
  const [pollQuestion, setPollQuestion] = useState('');
  const [pollOptions, setPollOptions] = useState(['', '']);
  const [pollVisible, setPollVisible] = useState(true);
  const [pollNotice, setPollNotice] = useState('');
  const [supportConversations, setSupportConversations] = useState([]);
  const [selectedSupportKey, setSelectedSupportKey] = useState(null);
  const [unreadCounts, setUnreadCounts] = useState({});

  const isSupportRoom = room === 'support';
  const isAdminSupport = isAdmin && isSupportRoom;
  const currentSupportKey = isAdmin ? selectedSupportKey : supportKey;

  const roomRef = useRef(room);
  const selectedSupportRef = useRef(selectedSupportKey);
  const activePollRef = useRef(activePoll);
  roomRef.current = room;
  selectedSupportRef.current = selectedSupportKey;
  activePollRef.current = activePoll;

  const loadHistory = useCallback(async (targetRoom, targetSupportKey) => {
    const requestId = ++historyRequestRef.current;
    try {
      const params = { room: targetRoom, limit: 100 };
      if (targetRoom === 'support') {
        if (!targetSupportKey) {
          setMessages([]);
          return;
        }
        params.supportKey = targetSupportKey;
      }
      const response = await api.get('/api/messages', { params });
      if (requestId !== historyRequestRef.current) return;
      const data = response?.data;
      setMessages(Array.isArray(data) ? data : []);
    } catch (err) {
      if (requestId !== historyRequestRef.current) return;
      console.error('Не удалось загрузить историю сообщений:', err.message);
      setMessages([]);
    }
  }, []);

  useEffect(() => {
    if (!user) return undefined;

    const socket = io(SOCKET_URL, {
      transports: ['polling', 'websocket'],
      reconnection: true,
      reconnectionAttempts: 10,
      reconnectionDelay: 1000,
      timeout: 20000
    });
    socketRef.current = socket;

    socket.on('connect', () => setConnected(true));
    socket.on('disconnect', () => setConnected(false));
    socket.on('connect_error', (err) => {
      console.error('Ошибка подключения к чату:', err.message);
    });

    socket.on('active poll', (poll) => {
      setActivePoll(poll || null);
      setPollNotice('');
    });
    socket.on('poll created', (poll) => {
      if (poll.room === roomRef.current) {
        setActivePoll(poll);
        setPollVisible(true);
        setPollNotice('');
      }
    });
    socket.on('poll updated', (poll) => {
      if (poll.room === roomRef.current) setActivePoll(poll);
    });
    socket.on('poll closed', ({ pollId }) => {
      const current = activePollRef.current;
      if (current && current.id === pollId) {
        setActivePoll(null);
        setPollVisible(false);
      }
    });
    socket.on('poll error', ({ message }) => {
      setPollNotice(message || 'Не удалось проголосовать');
    });

    socket.on('chat message', (msg) => {
      setMessages((prev) => {
        if (msg.id && prev.some((item) => item.id === msg.id)) return prev;
        return [...prev, msg];
      });
    });

    socket.on('typing', ({ user: typingUser }) => {
      if (!typingUser || typingUser === user) return;
      setTypingUsers((prev) => (prev.includes(typingUser) ? prev : [...prev, typingUser]));
      setTimeout(() => {
        setTypingUsers((prev) => prev.filter((u) => u !== typingUser));
      }, 3000);
    });

    socket.on('support user list', (list) => {
      setSupportConversations(Array.isArray(list) ? list : []);
    });

    socket.on('support user joined', (item) => {
      if (!item || !item.supportKey) return;
      setSupportConversations((prev) => {
        const exists = prev.some((c) => c.supportKey === item.supportKey);
        if (exists) {
          return prev.map((c) => (
            c.supportKey === item.supportKey
              ? { ...c, name: item.name || c.name, online: item.online !== false }
              : c
          ));
        }
        return [
          {
            supportKey: item.supportKey,
            name: item.name || item.supportKey,
            lastMessage: '',
            lastMessageAt: null,
            online: item.online !== false
          },
          ...prev
        ];
      });
    });

    socket.on('support presence', ({ supportKey: key, online, name }) => {
      if (!key) return;
      setSupportConversations((prev) => {
        const exists = prev.some((c) => c.supportKey === key);
        if (exists) {
          return prev.map((c) => (
            c.supportKey === key
              ? { ...c, online: Boolean(online), ...(name ? { name } : {}) }
              : c
          ));
        }
        if (!online) return prev;
        return [
          {
            supportKey: key,
            name: name || key,
            lastMessage: '',
            lastMessageAt: null,
            online: true
          },
          ...prev
        ];
      });
    });

    socket.on('support conversation update', (data) => {
      if (!data || !data.supportKey) return;
      setSupportConversations((prev) => {
        const exists = prev.some((c) => c.supportKey === data.supportKey);
        if (!exists) {
          return [
            {
              supportKey: data.supportKey,
              name: data.name || data.supportKey,
              lastMessage: data.lastMessage || '',
              lastMessageAt: data.lastMessageAt || null,
              online: true
            },
            ...prev
          ];
        }
        return prev.map((c) => (
          c.supportKey === data.supportKey
            ? {
                ...c,
                ...(data.name ? { name: data.name } : {}),
                lastMessage: data.lastMessage || c.lastMessage,
                lastMessageAt: data.lastMessageAt || c.lastMessageAt
              }
            : c
        ));
      });

      if (isAdmin && !data.fromAdmin && data.supportKey !== selectedSupportRef.current) {
        setUnreadCounts((prev) => ({
          ...prev,
          [data.supportKey]: (prev[data.supportKey] || 0) + 1
        }));
      }
    });

    return () => {
      socket.disconnect();
      socketRef.current = null;
    };
  }, [user, isAdmin]);

  useEffect(() => {
    const socket = socketRef.current;
    if (!socket || !connected) return;

    socket.emit('join room', {
      room,
      user: user.trim() || 'Аноним',
      supportKey: isSupportRoom && currentSupportKey ? currentSupportKey : undefined,
      supportUser: isAdmin && isSupportRoom && selectedSupportKey ? selectedSupportKey : undefined,
      role: currentUser?.role || 'user'
    });
  }, [room, connected, isSupportRoom, currentSupportKey, selectedSupportKey, isAdmin, user, currentUser?.role]);

  useEffect(() => {
    setTypingUsers([]);
    setPollNotice('');
    if (isSupportRoom && isAdmin && !selectedSupportKey) {
      historyRequestRef.current += 1;
      setMessages([]);
      return;
    }
    setMessages([]);
    loadHistory(room, isSupportRoom ? currentSupportKey : null);
  }, [room, isSupportRoom, isAdmin, selectedSupportKey, currentSupportKey, loadHistory]);

  useEffect(() => {
    const el = messagesRef.current;
    if (el) {
      el.scrollTop = el.scrollHeight;
    }
  }, [messages, room, selectedSupportKey]);

  const handleSend = (e) => {
    e.preventDefault();
    const socket = socketRef.current;
    const messageText = text.trim();
    if (!socket || !messageText || !connected) return;
    if (isAdminSupport && !selectedSupportKey) return;

    const payload = {
      room,
      text: messageText,
      user: user.trim() || 'Аноним'
    };

    if (isSupportRoom) {
      payload.supportKey = isAdmin ? selectedSupportKey : supportKey;
      payload.role = currentUser?.role || 'user';
    }

    socket.emit('chat message', payload);
    setText('');
  };

  const handleTyping = () => {
    const socket = socketRef.current;
    if (!socket || !connected) return;
    const payload = { room, user: user.trim() || 'Аноним' };
    if (isSupportRoom) {
      payload.supportKey = isAdmin ? selectedSupportKey : supportKey;
    }
    socket.emit('typing', payload);
  };

  const handleVote = (optionIndex) => {
    const socket = socketRef.current;
    if (!socket || !activePoll) return;
    if (myVotesRef.current[activePoll.id] !== undefined) return;
    socket.emit('vote', {
      pollId: activePoll.id,
      optionIndex,
      voterKey: supportKey || user.trim() || 'Аноним',
      user: user.trim() || 'Аноним'
    });
    myVotesRef.current = { ...myVotesRef.current, [activePoll.id]: optionIndex };
  };

  const handleClosePoll = () => {
    const socket = socketRef.current;
    if (!socket || !activePoll) return;
    socket.emit('close poll', { pollId: activePoll.id });
    setActivePoll(null);
    setPollVisible(false);
  };

  const submitPoll = (e) => {
    e.preventDefault();
    const socket = socketRef.current;
    if (!socket) return;
    const question = pollQuestion.trim();
    const options = pollOptions.map((o) => o.trim()).filter(Boolean);
    if (!question || options.length < 2) return;
    socket.emit('create poll', { room, question, options });
    setCreatingPoll(false);
    setPollQuestion('');
    setPollOptions(['', '']);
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

  const handleRoomSelect = (roomId) => {
    setRoom(roomId);
    if (roomId !== 'support') {
      setSelectedSupportKey(null);
    }
    if (isMobileViewport()) {
      if (roomId === 'support' && isAdmin && !selectedSupportKey) {
        setSidebarOpen(true);
      } else {
        setSidebarOpen(false);
      }
    }
  };

  const handleSelectSupportUser = (key) => {
    setSelectedSupportKey(key);
    setUnreadCounts((prev) => ({ ...prev, [key]: 0 }));
    if (isMobileViewport()) setSidebarOpen(false);
  };

  const currentRoomInfo = ROOMS.find((r) => r.id === room) || { icon: '💬', label: room };
  const selectedConversation = isAdminSupport && selectedSupportKey
    ? supportConversations.find((c) => c.supportKey === selectedSupportKey)
    : null;

  const totalVotes = activePoll
    ? activePoll.options.reduce((sum, opt) => sum + opt.votes, 0)
    : 0;
  const optionPercent = (votes) => (totalVotes ? Math.round((votes / totalVotes) * 100) : 0);
  const sendDisabled = !connected || (isAdminSupport && !selectedSupportKey);

  return (
    <div className={`app-wrapper chat-page ${sidebarOpen ? 'sidebar-open' : ''}`}>
      <button
        className="sidebar-toggle"
        type="button"
        onClick={() => setSidebarOpen((open) => !open)}
        aria-label={sidebarOpen ? 'Закрыть меню' : 'Открыть меню'}
      >
        {sidebarOpen ? '✕' : '☰'}
      </button>

      <aside className="room-sidebar">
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
            type="button"
            onClick={() => handleRoomSelect(r.id)}
            className={`room-button${room === r.id ? ' active' : ''}`}
          >
            <span className="room-icon">{r.icon}</span>
            <span>{r.label}</span>
          </button>
        ))}

        {isAdminSupport && (
          <>
            <div className="room-list-label" style={{ marginTop: 16 }}>Обращения</div>
            <div className="support-users-list">
              {supportConversations.map((conversation) => {
                const unread = unreadCounts[conversation.supportKey] || 0;
                const isSelected = selectedSupportKey === conversation.supportKey;
                return (
                  <button
                    key={conversation.supportKey}
                    type="button"
                    onClick={() => handleSelectSupportUser(conversation.supportKey)}
                    className={`support-user-item${isSelected ? ' active' : ''}${unread > 0 ? ' has-unread' : ''}`}
                  >
                    <div className="support-user-info">
                      <span className="support-user-name">{conversation.name || conversation.supportKey}</span>
                      <span className="support-user-email">{conversation.supportKey}</span>
                    </div>
                    <div className="support-user-meta">
                      {unread > 0 && <span className="unread-badge">{unread > 99 ? '99+' : unread}</span>}
                      <span className={`online-dot ${conversation.online ? 'online' : 'offline'}`}></span>
                    </div>
                  </button>
                );
              })}
              {supportConversations.length === 0 && (
                <div className="support-empty">Нет обращений в поддержку</div>
              )}
            </div>
          </>
        )}

        {isAdmin && room === 'general' && (
          <>
            <div className="room-list-label" style={{ marginTop: 16 }}>Опросы</div>
            {!creatingPoll && !activePoll && (
              <button type="button" className="room-button poll-btn" onClick={() => setCreatingPoll(true)}>
                ➕ Создать опрос
              </button>
            )}
            {creatingPoll && (
              <button type="button" className="room-button" disabled style={{ opacity: 0.6 }}>
                Создание опроса...
              </button>
            )}
            {activePoll && !creatingPoll && (
              <div className="active-poll-mini">
                <div className="active-poll-question">{activePoll.question}</div>
                <div style={{ display: 'flex', gap: 6, marginTop: 8 }}>
                  <button
                    type="button"
                    className="room-button secondary"
                    onClick={() => setPollVisible(!pollVisible)}
                    style={{ flex: 1, fontSize: '0.8rem', padding: '6px' }}
                  >
                    {pollVisible ? '🙈 Скрыть' : '👁 Показать'}
                  </button>
                  <button
                    type="button"
                    className="room-button danger"
                    onClick={handleClosePoll}
                    style={{ flex: 1, fontSize: '0.8rem', padding: '6px' }}
                  >
                    Завершить
                  </button>
                </div>
              </div>
            )}
          </>
        )}

        <div className="room-sidebar-footer">
          <div className="room-user">{user}</div>
          <button
            type="button"
            className="room-logout"
            onClick={() => { logout(); navigate('/login', { replace: true }); }}
          >
            🚪 Выход
          </button>
        </div>
      </aside>

      {sidebarOpen && <div className="sidebar-overlay" onClick={() => setSidebarOpen(false)}></div>}

      <main className="chat-main">
        <header className="chat-header">
          <div className="room-name">
            {isAdminSupport && selectedSupportKey ? (
              <>
                <button
                  type="button"
                  className="back-btn"
                  onClick={() => {
                    setSelectedSupportKey(null);
                    if (isMobileViewport()) setSidebarOpen(true);
                  }}
                  aria-label="Назад к обращениям"
                >
                  ←
                </button>
                <span className="room-name-text">
                  {selectedConversation?.name || selectedSupportKey}
                  <span className="room-subtitle">Диалог с пользователем</span>
                </span>
              </>
            ) : (
              <>
                <span className="room-icon">{currentRoomInfo.icon}</span>
                <span>{currentRoomInfo.label}</span>
              </>
            )}
          </div>
          <div className="chat-status">
            {connected ? <span className="status-dot status-online"></span> : <span className="status-dot status-offline"></span>}
            {connected ? 'Подключено' : 'Отключено'}
          </div>
          <div className="chat-actions">
            {isAdminSupport && !selectedSupportKey && (
              <button type="button" className="btn secondary" onClick={() => setSidebarOpen(true)}>
                Выбрать диалог
              </button>
            )}
            {!creatingPoll && isAdmin && room === 'general' && !activePoll && (
              <button type="button" className="btn secondary" onClick={() => setCreatingPoll(true)}>
                Создать опрос
              </button>
            )}
            {activePoll && !creatingPoll && (
              <button type="button" className="btn secondary" onClick={() => setPollVisible(!pollVisible)}>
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
                <input
                  type="text"
                  value={pollQuestion}
                  onChange={(e) => setPollQuestion(e.target.value)}
                  placeholder="Какую лотерею запустить следующей?"
                  required
                  autoFocus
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
                      style={{ flex: 1, minWidth: 0 }}
                    />
                    <button
                      type="button"
                      onClick={() => removePollOption(i)}
                      disabled={pollOptions.length <= 2}
                      className="icon-btn"
                    >
                      ×
                    </button>
                  </div>
                ))}
                <button type="button" onClick={addPollOption} className="btn secondary" style={{ width: '100%', marginTop: 4 }}>
                  + Добавить вариант
                </button>
              </div>
              <div style={{ marginTop: 12, display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                <button type="submit" className="btn primary">Создать опрос</button>
                <button type="button" className="btn secondary" onClick={() => setCreatingPoll(false)}>
                  Отмена
                </button>
              </div>
            </form>
          </div>
        )}

        {typingUsers.length > 0 && (
          <div className="typing-indicator">
            {typingUsers.join(', ')} {typingUsers.length === 1 ? 'печатает...' : 'печатают...'}
          </div>
        )}

        <div className="messages" ref={messagesRef}>
          {messages.length === 0 && (
            <div className="empty">
              {isAdminSupport && !selectedSupportKey
                ? 'Выберите пользователя для продолжения диалога'
                : 'Сообщений пока нет. Напишите первое!'}
            </div>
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

        <form onSubmit={handleSend} className="chat-form">
          <input
            type="text"
            value={text}
            onChange={(e) => { setText(e.target.value); handleTyping(); }}
            placeholder={
              isAdminSupport && !selectedSupportKey
                ? 'Выберите пользователя для ответа'
                : 'Сообщение...'
            }
            disabled={sendDisabled}
          />
          <button type="submit" className="btn primary" disabled={sendDisabled || !text.trim()}>
            Отправить
          </button>
        </form>

        {!connected && <div className="msg msg-error chat-error">Соединение потеряно. Переподключение...</div>}
      </main>

      {activePoll && pollVisible && (
        <div className="poll-widget">
          <div className="poll-widget-title">📊 Опрос</div>
          <div className="poll-widget-question">{activePoll.question}</div>
          {activePoll.options.map((opt, i) => {
            const pct = optionPercent(opt.votes);
            const alreadyVoted = myVotesRef.current[activePoll.id] !== undefined;
            const votedForThis = myVotesRef.current[activePoll.id] === i;
            return (
              <div key={i} className="poll-option-row">
                <button
                  type="button"
                  onClick={() => handleVote(i)}
                  disabled={alreadyVoted}
                  className="poll-vote-btn"
                  style={{ background: votedForThis ? '#e3f2fd' : '#fff' }}
                  aria-label={`Голосовать за ${opt.text}`}
                >
                  ●
                </button>
                <div className="poll-option-body">
                  <div className="poll-option-head">
                    <span>{opt.text}</span>
                    <span className="poll-option-votes">{opt.votes}</span>
                  </div>
                  <div className="poll-progress">
                    <div
                      className="poll-progress-bar"
                      style={{
                        width: `${pct}%`,
                        background: votedForThis ? '#4caf50' : '#1976d2'
                      }}
                    ></div>
                  </div>
                  <div className="poll-option-percent">{pct}%</div>
                </div>
              </div>
            );
          })}
          <div className="poll-total">
            Всего проголосовало: <strong>{totalVotes}</strong>
          </div>
          {myVotesRef.current[activePoll.id] !== undefined && activePoll.options[myVotesRef.current[activePoll.id]] && (
            <div className="poll-voted-note">
              Вы голосовали за: {activePoll.options[myVotesRef.current[activePoll.id]].text}
            </div>
          )}
          {pollNotice && <div className="poll-notice">{pollNotice}</div>}
          {isAdmin && (
            <button type="button" onClick={handleClosePoll} className="btn danger poll-close-btn">
              Завершить опрос
            </button>
          )}
        </div>
      )}
    </div>
  );
}
