import { Router } from 'express';
import Joi from 'joi';
import { pgPool } from '../db/postgres.js';
import { comparePassword, hashPassword, signAccessToken, signRefreshToken, verifyRefresh } from '../utils/auth.js';
import { requireAuth } from '../middleware/auth.js';

const router = Router();

router.post('/register', async (req, res, next) => {
  try {
    const schema = Joi.object({
      email: Joi.string().email().required(),
      password: Joi.string().min(8).required(),
      role: Joi.string().valid('student', 'parent').required(),
      displayName: Joi.string().min(2).required()
    });
    const v = await schema.validateAsync(req.body);

    const hash = await hashPassword(v.password);
    const created = await pgPool.query(
      'INSERT INTO users(email,password_hash,role) VALUES ($1,$2,$3) RETURNING id,email,role',
      [v.email, hash, v.role]
    );

    const user = created.rows[0];
    if (v.role === 'student') {
      await pgPool.query('INSERT INTO students(user_id,display_name) VALUES($1,$2)', [user.id, v.displayName]);
    } else {
      await pgPool.query('INSERT INTO parents(user_id,display_name) VALUES($1,$2)', [user.id, v.displayName]);
    }

    res.status(201).json({ user });
  } catch (err) { next(err); }
});

router.post('/login', async (req, res, next) => {
  try {
    const { email, password } = await Joi.object({ email: Joi.string().required(), password: Joi.string().required() }).validateAsync(req.body);
    const found = await pgPool.query('SELECT id,email,password_hash,role FROM users WHERE email=$1', [email]);
    if (!found.rowCount) return res.status(401).json({ error: 'Invalid credentials' });

    const user = found.rows[0];
    const ok = await comparePassword(password, user.password_hash);
    if (!ok) return res.status(401).json({ error: 'Invalid credentials' });

    const payload = { userId: user.id, role: user.role };
    const accessToken = signAccessToken(payload);
    const refreshToken = signRefreshToken(payload);
    await pgPool.query('INSERT INTO refresh_tokens(user_id, token, expires_at) VALUES ($1,$2,NOW()+INTERVAL \'7 days\')', [user.id, refreshToken]);
    res.json({ accessToken, refreshToken, user: { id: user.id, email: user.email, role: user.role } });
  } catch (err) { next(err); }
});

router.post('/logout', requireAuth, async (req, res, next) => {
  try {
    const token = req.body.refreshToken;
    if (token) await pgPool.query('DELETE FROM refresh_tokens WHERE token=$1', [token]);
    res.json({ ok: true });
  } catch (err) { next(err); }
});

router.post('/refresh', async (req, res, next) => {
  try {
    const { refreshToken } = req.body;
    const decoded = verifyRefresh(refreshToken);
    const exists = await pgPool.query('SELECT 1 FROM refresh_tokens WHERE token=$1', [refreshToken]);
    if (!exists.rowCount) return res.status(401).json({ error: 'Invalid refresh token' });
    const accessToken = signAccessToken({ userId: decoded.userId, role: decoded.role });
    res.json({ accessToken });
  } catch (err) { next(err); }
});

router.get('/me', requireAuth, async (req, res, next) => {
  try {
    const u = await pgPool.query('SELECT id,email,role,created_at FROM users WHERE id=$1', [req.user.userId]);
    res.json(u.rows[0]);
  } catch (err) { next(err); }
});

export default router;
