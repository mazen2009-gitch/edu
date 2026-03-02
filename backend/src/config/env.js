import dotenv from 'dotenv';

dotenv.config();

const required = ['JWT_ACCESS_SECRET', 'JWT_REFRESH_SECRET', 'POSTGRES_URL', 'MONGODB_URL', 'MONGODB_DB'];
for (const key of required) {
  if (!process.env[key]) {
    throw new Error(`Missing required environment variable: ${key}`);
  }
}

export const env = {
  port: Number(process.env.PORT || 4000),
  frontendOrigin: process.env.FRONTEND_ORIGIN || '*',
  accessSecret: process.env.JWT_ACCESS_SECRET,
  refreshSecret: process.env.JWT_REFRESH_SECRET,
  accessTtl: process.env.ACCESS_TOKEN_TTL || '15m',
  refreshTtl: process.env.REFRESH_TOKEN_TTL || '7d',
  postgresUrl: process.env.POSTGRES_URL,
  mongoUrl: process.env.MONGODB_URL,
  mongoDb: process.env.MONGODB_DB,
  openAiApiKey: process.env.OPENAI_API_KEY || ''
};
