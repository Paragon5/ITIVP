const express = require('express');
const bcrypt = require('bcrypt');
const jwt = require('jsonwebtoken');
const { User } = require('../models');

const router = express.Router();

const MAX_ATTEMPTS = 5;
const LOCK_MINUTES = 5;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function normalizeEmail(value) {
  return typeof value === 'string' ? value.trim().toLowerCase() : '';
}

// Регистрация пользователя с проверкой email и хешированием пароля
router.post('/register', async (req, res) => {
  const body = req.body ? req.body : {};
  const email = normalizeEmail(body.email);
  const password = body.password;

  if (!email || typeof password !== 'string') {
    return res.status(400).json({ error: "Поля 'email' и 'password' обязательны" });
  }
  if (!EMAIL_RE.test(email)) {
    return res.status(400).json({ error: 'Введите корректный email' });
  }
  if (password.length < 4) {
    return res.status(400).json({ error: 'Пароль должен содержать минимум 4 символа' });
  }

  const existing = await User.findOne({ where: { email } });
  if (existing) {
    return res.status(409).json({ error: 'Пользователь с таким email уже существует' });
  }

  const passwordHash = await bcrypt.hash(password, 10);
  const user = await User.create({
    email,
    passwordHash,
    failedLoginAttempts: 0,
    lockUntil: null
  });

  return res.status(201).json({ id: user.id, email: user.email, role: user.role });
});

// Вход с защитой от перебора пароля и выдачей JWT
router.post('/login', async (req, res) => {
  const body = req.body ? req.body : {};
  const email = normalizeEmail(body.email);
  const password = body.password;

  if (!email || typeof password !== 'string') {
    return res.status(400).json({ error: "Поля 'email' и 'password' обязательны" });
  }

  const user = await User.findOne({ where: { email } });
  if (!user) {
    return res.status(401).json({ error: 'Неверный email или пароль' });
  }

  if (user.lockUntil && user.lockUntil > new Date()) {
    const minutes = Math.ceil((user.lockUntil - new Date()) / 60000);
    return res.status(423).json({
      error: `Учётная запись заблокирована после ${MAX_ATTEMPTS} неудачных попыток. Осталось ${minutes} мин.`
    });
  }

  const match = await bcrypt.compare(password, user.passwordHash);

  if (!match) {
    const attempts = user.failedLoginAttempts + 1;

    if (attempts >= MAX_ATTEMPTS) {
      await user.update({
        failedLoginAttempts: 0,
        lockUntil: new Date(Date.now() + LOCK_MINUTES * 60000)
      });
      return res.status(423).json({
        error: `Превышено количество попыток. Учётная запись заблокирована на ${LOCK_MINUTES} мин.`
      });
    }

    await user.update({ failedLoginAttempts: attempts });
    return res.status(401).json({
      error: 'Неверный email или пароль',
      remainingAttempts: MAX_ATTEMPTS - attempts
    });
  }

  if (user.failedLoginAttempts !== 0 || user.lockUntil) {
    await user.update({ failedLoginAttempts: 0, lockUntil: null });
  }

  const token = jwt.sign(
    { id: user.id, email: user.email, role: user.role },
    process.env.JWT_SECRET,
    { expiresIn: '1h' }
  );

  return res.status(200).json({
    token,
    tokenType: 'Bearer',
    expiresIn: '1h',
    role: user.role
  });
});

module.exports = router;
