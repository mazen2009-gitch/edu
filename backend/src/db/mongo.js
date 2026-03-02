import { MongoClient } from 'mongodb';
import { env } from '../config/env.js';

const client = new MongoClient(env.mongoUrl);
let db;

export async function initMongo() {
  await client.connect();
  db = client.db(env.mongoDb);
  await Promise.all([
    db.collection('ai_logs').createIndex({ studentId: 1, createdAt: -1 }),
    db.collection('learning_analysis').createIndex({ studentId: 1, createdAt: -1 }),
    db.collection('emotional_metrics').createIndex({ studentId: 1, createdAt: -1 }),
    db.collection('recommendation_history').createIndex({ studentId: 1, createdAt: -1 })
  ]);
}

export const mongo = () => {
  if (!db) throw new Error('MongoDB not initialized');
  return db;
};
