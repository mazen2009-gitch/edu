import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import path from 'path';
import { fileURLToPath } from 'url';
import { env } from './config/env.js';
import { initPostgres } from './db/postgres.js';
import { initMongo } from './db/mongo.js';
import authRoutes from './routes/authRoutes.js';
import aiRoutes from './routes/aiRoutes.js';

const app = express();
app.use(helmet());
app.use(cors({ origin: env.frontendOrigin === '*' ? true : env.frontendOrigin }));
app.use(express.json({ limit: '5mb' }));

app.get('/health', (_, res) => res.json({ status: 'ok' }));
app.use('/auth', authRoutes);
app.use('/api/ai', aiRoutes);

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
app.use(express.static(path.join(__dirname, '../../frontend/public')));

app.use((err, _req, res, _next) => {
  console.error(err);
  res.status(500).json({ error: err.message || 'Internal server error' });
});

async function start() {
  await initPostgres();
  await initMongo();
  app.listen(env.port, () => console.log(`Server running on ${env.port}`));
}

start();
