require('dotenv').config();

const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const http = require('http');
const { Server } = require('socket.io');
const { User, Message, Poll } = require('./models');
const { Op } = require('sequelize');
const auth = require('./middleware/auth');

const app = express();
const PORT = Number(process.env.PORT) || 3000;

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
  const user = req.query.user;

  const where = { room };
  if (room === 'support' && user) {
    // For support room, get messages between admin and specific user
    // In a real app, you'd have a better schema. For now, filter by user field
    where[Op.or] = [
      { user },
      { user: 'Администратор' }
    ];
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
const io = new Server(server, { cors: { origin: process.env.CLIENT_URL || '*', credentials: true } });

// Track support users: Map<email, { name, socketId, online, unreadCount, lastMessageAt }>
const supportUsers = new Map();

// Get or create support user entry
function getSupportUser(email, name) {
  if (!supportUsers.has(email)) {
    supportUsers.set(email, { name, socketId: null, online: false, unreadCount: 0, lastMessageAt: null });
  }
  return supportUsers.get(email);
}

io.on('connection', (socket) => {
  socket.on('join room', async ({ room, user, supportUser } = {}) => {
    const targetRoom = room || 'general';
    const targetUser = user || 'Аноним';
    const isAdmin = targetUser === 'Администратор' || targetUser.includes('admin@test.ru');

    if (socket.room && socket.room !== targetRoom) {
      socket.leave(socket.room);
    }

    socket.user = targetUser;
    socket.room = targetRoom;
    socket.isAdmin = isAdmin;
    socket.join(targetRoom);

    // Support room logic
    if (targetRoom === 'support') {
      if (isAdmin) {
        // Admin joins specific user conversation or main support room
        if (supportUser) {
          socket.supportUser = supportUser;
          socket.join(`support:${supportUser}`);
          // Mark as read
          const su = getSupportUser(supportUser);
          su.unreadCount = 0;
          socket.emit('unread count', { user: supportUser, count: 0 });
        }
        // Send current support users list
        const usersList = Array.from(supportUsers.entries()).map(([email, data]) => ({
          email,
          name: data.name,
          online: data.online,
          unread: data.unreadCount,
          lastMessageAt: data.lastMessageAt
        }));
        socket.emit('support user list', usersList);
      } else {
        // Regular user joins support
        const su = getSupportUser(targetUser, targetUser);
        su.socketId = socket.id;
        su.online = true;
        su.name = targetUser;
        socket.join(`support:${targetUser}`);
        // Notify admin
        io.to('support').emit('support user joined', { user: { email: targetUser, name: targetUser } });
      }
    } else {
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

  socket.on('get support users', () => {
    if (!socket.isAdmin) return;
    const usersList = Array.from(supportUsers.entries()).map(([email, data]) => ({
      email,
      name: data.name,
      online: data.online,
      unread: data.unreadCount,
      lastMessageAt: data.lastMessageAt
    }));
    socket.emit('support user list', usersList);
  });

  socket.on('chat message', async ({ room, text, user, toUser, toAdmin } = {}) => {
    const targetRoom = room || 'general';
    const targetUser = user || 'Аноним';
    const messageText = typeof text === 'string' ? text.trim() : '';

    if (!messageText) return;

    let payload;
    let targetSocketRoom = targetRoom;

    // Support room: private messages between user and admin
    if (targetRoom === 'support') {
      if (socket.isAdmin && toUser) {
        // Admin replies to specific user
        targetSocketRoom = `support:${toUser}`;
        payload = { room: targetRoom, text: messageText, user: targetUser, toUser, fromAdmin: true };
      } else if (!socket.isAdmin && toAdmin) {
        // User messages admin
        targetSocketRoom = `support:${targetUser}`;
        payload = { room: targetRoom, text: messageText, user: targetUser, toAdmin: true };
      } else {
        // Fallback to general support room
        targetSocketRoom = targetRoom;
        payload = { room: targetRoom, text: messageText, user: targetUser };
      }
    } else {
      payload = { room: targetRoom, text: messageText, user: targetUser };
    }

    try {
      const message = await Message.create({
        room: targetRoom,
        text: messageText,
        user: targetUser
      });
      payload = {
        id: message.id,
        room: message.room,
        text: message.text,
        user: message.user,
        createdAt: message.createdAt,
        system: false,
        ...(targetRoom === 'support' && { toUser: payload.toUser, toAdmin: payload.toAdmin, fromAdmin: payload.fromAdmin })
      };
    } catch (err) {
      console.error('Ошибка сохранения сообщения:', err.message);
      payload = {
        id: `local-${Date.now()}`,
        room: targetRoom,
        text: messageText,
        user: targetUser,
        createdAt: new Date(),
        system: false,
        local: true,
        ...(targetRoom === 'support' && { toUser: payload.toUser, toAdmin: payload.toAdmin, fromAdmin: payload.fromAdmin })
      };
    }

    io.to(targetSocketRoom).emit('chat message', payload);

    // Track unread for admin
    if (targetRoom === 'support' && !socket.isAdmin) {
      const su = getSupportUser(targetUser, targetUser);
      su.unreadCount += 1;
      su.lastMessageAt = new Date();
      io.to('support').emit('unread count', { user: targetUser, count: su.unreadCount });
    }
  });

  socket.on('typing', ({ room, user } = {}) => {
    const targetRoom = room || 'general';
    if (targetRoom === 'support') {
      if (socket.isAdmin) {
        socket.to(`support:${user}`).emit('typing', { user: targetUser, room: targetRoom });
      } else {
        socket.to('support').emit('typing', { user: targetUser, room: targetRoom });
      }
    } else {
      socket.to(targetRoom).emit('typing', { user: user || 'Аноним', room: targetRoom });
    }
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

  socket.on('vote', async ({ pollId, optionIndex } = {}) => {
    try {
      const poll = await Poll.findByPk(Number(pollId));
      if (!poll || !poll.active) return;
      if (!Number.isInteger(optionIndex) || optionIndex < 0 || optionIndex >= poll.options.length) return;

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
      io.to(poll.room).emit('poll closed', { pollId: poll.id });
    } catch (err) {
      console.error('Ошибка закрытия опроса:', err.message);
    }
  });

  socket.on('disconnect', () => {
    if (socket.room && socket.user) {
      io.to(socket.room).emit('user left', {
        user: socket.user,
        room: socket.room,
        socketId: socket.id
      });
    }
  });
});

server.listen(PORT, () => {
  console.log(`Сервер запущен: http://localhost:${PORT}`);
});
