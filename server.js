require('dotenv').config();

const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const http = require('http');
const { Server } = require('socket.io');
const { User, Message, Poll, sequelize } = require('./models');
const { Op, DataTypes } = require('sequelize');
const auth = require('./middleware/auth');

const app = express();
const PORT = Number(process.env.PORT) || 3000;
const ADMIN_NAME = 'Администратор';

app.use(helmet({ crossOriginResourcePolicy: { policy: 'cross-origin' } }));
app.use(cors({ origin: true, credentials: true }));
app.use(express.json({ limit: '100kb' }));

app.get('/', (req, res) => {
  res.status(200).json({ status: 'ok', service: 'lottery-api' });
});

app.use('/auth', require('./routes/auth'));
app.use('/admin', require('./routes/admin'));
app.use('/tickets', require('./routes/tickets'));

app.get('/profile', auth, async (req, res) => {
  const user = await User.findByPk(req.user.id);

  if (!user) {
    return res.status(404).json({ error: 'Пользователь не найден' });
  }

  return res.status(200).json({
    id: user.id,
    email: user.email,
    role: user.role,
    createdAt: user.createdAt
  });
});

app.get('/api/messages', async (req, res) => {
  const room = req.query.room || 'general';
  const limit = Math.min(Math.max(parseInt(req.query.limit, 10) || 50, 1), 200);
  const supportKey = normalizeSupportKey(req.query.supportKey || req.query.user);

  let where = { room };
  if (room === 'support') {
    if (!supportKey) {
      return res.json([]);
    }
    where = { room, supportKey };
  }

  const messages = await Message.findAll({
    where,
    order: [['createdAt', 'DESC']],
    limit
  });

  return res.json(messages.reverse());
});

app.use((req, res) => {
  res.status(404).json({ error: 'Маршрут не найден' });
});

app.use((err, req, res, next) => {
  if (err.type === 'entity.parse.failed' || (err instanceof SyntaxError && err.status === 400)) {
    return res.status(400).json({ error: 'Некорректный JSON в теле запроса' });
  }
  console.error(err);
  return res.status(500).json({ error: 'Внутренняя ошибка сервера' });
});

function normalizeSupportKey(value) {
  return typeof value === 'string' ? value.trim().toLowerCase() : '';
}

function serializePoll(poll) {
  return {
    id: poll.id,
    room: poll.room,
    question: poll.question,
    options: poll.options,
    active: poll.active,
    createdAt: poll.createdAt
  };
}

const server = http.createServer(app);
const io = new Server(server, { cors: { origin: true, credentials: true } });

const supportOnline = new Map();
const pollVoters = new Map();

function isAdminSocket(socket, payload = {}) {
  return Boolean(
    socket.isAdmin ||
    payload.isAdmin === true ||
    payload.role === 'admin' ||
    payload.user === ADMIN_NAME ||
    (typeof payload.user === 'string' && payload.user.includes('admin@test.ru'))
  );
}

function updateSupportPresence(supportKey, name, delta) {
  if (!supportKey) return;
  const current = supportOnline.get(supportKey) || { name: name || supportKey, count: 0 };
  current.count += delta;
  if (name) current.name = name;
  if (current.count <= 0) {
    supportOnline.delete(supportKey);
  } else {
    supportOnline.set(supportKey, current);
  }
  io.to('support-admin').emit('support presence', {
    supportKey,
    online: current.count > 0,
    name: current.name
  });
}

async function getSupportUserList() {
  const result = new Map();
  const messages = await Message.findAll({
    where: { room: 'support', supportKey: { [Op.ne]: null } },
    order: [['createdAt', 'DESC']],
    limit: 1000
  });

  for (const message of messages) {
    const key = normalizeSupportKey(message.supportKey);
    if (!key) continue;
    if (!result.has(key)) {
      result.set(key, {
        supportKey: key,
        name: message.user === ADMIN_NAME ? key : message.user,
        lastMessage: message.text,
        lastMessageAt: message.createdAt,
        online: supportOnline.has(key)
      });
    } else if (message.user !== ADMIN_NAME && result.get(key).name === key) {
      result.get(key).name = message.user;
    }
  }

  for (const [key, info] of supportOnline.entries()) {
    if (!result.has(key)) {
      result.set(key, {
        supportKey: key,
        name: info.name || key,
        lastMessage: '',
        lastMessageAt: null,
        online: true
      });
    } else {
      const entry = result.get(key);
      entry.online = true;
      if (info.name) entry.name = info.name;
    }
  }

  return Array.from(result.values());
}

io.on('connection', (socket) => {
  socket.on('join room', async ({ room, user, supportKey, role, supportUser } = {}) => {
    const targetRoom = room || 'general';
    const targetUser = user || 'Аноним';
    const isAdmin = isAdminSocket(socket, { user, role });
    const normalizedKey = normalizeSupportKey(supportKey);

    if (socket.chatRoom) {
      socket.leave(socket.chatRoom);
      socket.chatRoom = null;
    }
    if (socket.adminRoom) {
      socket.leave('support-admin');
      socket.adminRoom = false;
    }
    if (socket.supportRoom) {
      socket.leave(socket.supportRoom);
      socket.supportRoom = null;
    }
    if (socket.supportKey) {
      updateSupportPresence(socket.supportKey, null, -1);
      socket.supportKey = null;
    }

    socket.user = targetUser;
    socket.room = targetRoom;
    socket.isAdmin = isAdmin;

    if (targetRoom === 'support') {
      if (isAdmin) {
        socket.join('support-admin');
        socket.adminRoom = true;
        const viewKey = normalizeSupportKey(supportUser);
        if (viewKey) {
          socket.supportRoom = `support:${viewKey}`;
          socket.join(socket.supportRoom);
        }
        try {
          socket.emit('support user list', await getSupportUserList());
        } catch (err) {
          console.error('Не удалось загрузить список обращений:', err.message);
        }
      } else {
        const key = normalizedKey || targetUser.trim().toLowerCase();
        socket.supportKey = key;
        socket.supportRoom = `support:${key}`;
        socket.join(socket.supportRoom);
        updateSupportPresence(key, targetUser, 1);
        io.to('support-admin').emit('support user joined', {
          supportKey: key,
          name: targetUser,
          online: true
        });
      }
    } else {
      socket.chatRoom = targetRoom;
      socket.join(targetRoom);
      io.to(targetRoom).emit('user joined', {
        user: targetUser,
        room: targetRoom,
        socketId: socket.id
      });
    }

    try {
      const poll = await Poll.findOne({
        where: { room: targetRoom, active: true },
        order: [['id', 'DESC']]
      });
      socket.emit('active poll', poll ? serializePoll(poll) : null);
    } catch (err) {
      console.error('Не удалось загрузить активный опрос:', err.message);
    }
  });

  socket.on('get support users', async () => {
    if (!socket.isAdmin) return;
    try {
      socket.emit('support user list', await getSupportUserList());
    } catch (err) {
      console.error('Не удалось загрузить список обращений:', err.message);
    }
  });

  socket.on('chat message', async ({ room, text, user, supportKey, isAdmin, role } = {}) => {
    const targetRoom = room || 'general';
    const targetUser = user || 'Аноним';
    const messageText = typeof text === 'string' ? text.trim() : '';
    const admin = socket.isAdmin || isAdminSocket(socket, { isAdmin, role, user });

    if (!messageText) return;

    let targetSocketRoom = targetRoom;
    let messageSupportKey = null;
    let messageUser = targetUser;

    if (targetRoom === 'support') {
      const key = normalizeSupportKey(supportKey) ||
        (admin && socket.supportRoom ? socket.supportRoom.slice('support:'.length) : socket.supportKey);
      if (!key) return;
      messageSupportKey = key;
      targetSocketRoom = `support:${key}`;
      messageUser = admin ? ADMIN_NAME : (socket.user || targetUser);
    }

    let payload;

    try {
      const message = await Message.create({
        room: targetRoom,
        text: messageText,
        user: messageUser,
        ...(messageSupportKey ? { supportKey: messageSupportKey } : {})
      });
      payload = {
        id: message.id,
        room: message.room,
        text: message.text,
        user: message.user,
        createdAt: message.createdAt,
        system: false,
        ...(messageSupportKey ? { supportKey: messageSupportKey, fromAdmin: admin } : {})
      };
    } catch (err) {
      console.error('Ошибка сохранения сообщения:', err.message);
      payload = {
        id: `local-${Date.now()}`,
        room: targetRoom,
        text: messageText,
        user: messageUser,
        createdAt: new Date(),
        system: false,
        local: true,
        ...(messageSupportKey ? { supportKey: messageSupportKey, fromAdmin: admin } : {})
      };
    }

    io.to(targetSocketRoom).emit('chat message', payload);

    if (targetRoom === 'support' && messageSupportKey) {
      io.to('support-admin').emit('support conversation update', {
        supportKey: messageSupportKey,
        name: admin ? null : messageUser,
        lastMessage: messageText,
        lastMessageAt: payload.createdAt,
        fromAdmin: admin
      });
    }
  });

  socket.on('typing', ({ room, user, supportKey } = {}) => {
    const targetRoom = room || 'general';
    const targetUser = user || 'Аноним';

    if (targetRoom === 'support') {
      const key = normalizeSupportKey(supportKey) ||
        (socket.isAdmin && socket.supportRoom ? socket.supportRoom.slice('support:'.length) : socket.supportKey);
      if (!key) return;
      socket.to(`support:${key}`).emit('typing', {
        user: socket.isAdmin ? ADMIN_NAME : targetUser,
        room: targetRoom
      });
      return;
    }

    socket.to(targetRoom).emit('typing', {
      user: targetUser,
      room: targetRoom
    });
  });

  socket.on('create poll', async ({ room, question, options } = {}) => {
    const targetRoom = room || 'general';
    const pollQuestion = typeof question === 'string' ? question.trim() : '';
    const pollOptions = Array.isArray(options)
      ? options.map((option) => String(option).trim()).filter(Boolean)
      : [];

    if (!pollQuestion || pollOptions.length < 2) return;

    try {
      const previousPolls = await Poll.findAll({
        where: { room: targetRoom, active: true }
      });

      for (const previous of previousPolls) {
        await previous.update({ active: false });
        pollVoters.delete(String(previous.id));
        io.to(targetRoom).emit('poll closed', { pollId: previous.id });
      }

      const poll = await Poll.create({
        room: targetRoom,
        question: pollQuestion,
        options: pollOptions.map((text) => ({ text, votes: 0 })),
        active: true
      });

      io.to(targetRoom).emit('poll created', serializePoll(poll));
    } catch (err) {
      console.error('Ошибка создания опроса:', err.message);
    }
  });

  socket.on('vote', async ({ pollId, optionIndex, voterKey, user } = {}) => {
    try {
      const poll = await Poll.findByPk(Number(pollId));
      if (!poll || !poll.active) return;
      if (!Number.isInteger(optionIndex) || optionIndex < 0 || optionIndex >= poll.options.length) return;

      if (!pollVoters.has(String(poll.id))) {
        pollVoters.set(String(poll.id), new Set());
      }
      const voters = pollVoters.get(String(poll.id));
      const voter = normalizeSupportKey(voterKey) ||
        (typeof user === 'string' && user.trim()) ||
        socket.id;

      if (voters.has(voter)) {
        socket.emit('poll error', { message: 'Вы уже голосовали в этом опросе' });
        return;
      }

      voters.add(voter);

      const options = poll.options.map((option, index) => (
        index === optionIndex ? { ...option, votes: option.votes + 1 } : option
      ));

      await poll.update({ options });
      io.to(poll.room).emit('poll updated', serializePoll(poll));
    } catch (err) {
      console.error('Ошибка голосования:', err.message);
    }
  });

  socket.on('close poll', async ({ pollId } = {}) => {
    try {
      const poll = await Poll.findByPk(Number(pollId));
      if (!poll) return;

      await poll.update({ active: false });
      pollVoters.delete(String(poll.id));
      io.to(poll.room).emit('poll closed', { pollId: poll.id });
    } catch (err) {
      console.error('Ошибка закрытия опроса:', err.message);
    }
  });

  socket.on('disconnect', () => {
    if (socket.chatRoom && socket.user) {
      io.to(socket.chatRoom).emit('user left', {
        user: socket.user,
        room: socket.chatRoom,
        socketId: socket.id
      });
    }
    if (socket.supportKey) {
      updateSupportPresence(socket.supportKey, null, -1);
    }
  });
});

async function ensureDatabaseSchema() {
  await sequelize.authenticate();
  await sequelize.sync();

  const queryInterface = sequelize.getQueryInterface();
  const messagesTable = await queryInterface.describeTable('Messages');
  if (!messagesTable.supportKey) {
    await queryInterface.addColumn('Messages', 'supportKey', {
      type: DataTypes.STRING(190),
      allowNull: true
    });
  }
}

async function startServer() {
  try {
    await ensureDatabaseSchema();
  } catch (err) {
    console.error('Ошибка инициализации базы данных:', err);
    process.exit(1);
  }

  server.listen(PORT, () => {
    console.log(`Сервер запущен: http://localhost:${PORT}`);
  });
}

startServer();
