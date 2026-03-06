import pdf from 'pdf-parse';
import { OpenAI } from 'openai';
import { env } from '../config/env.js';
import { mongo } from '../db/mongo.js';
import { pgPool } from '../db/postgres.js';

const openai = env.openAiApiKey ? new OpenAI({ apiKey: env.openAiApiKey }) : null;

const avg = (arr) => (arr.length ? arr.reduce((a, b) => a + b, 0) / arr.length : 0);

function stressFromInputs(workload, studyHours, recentScores) {
  const scorePenalty = Math.max(0, 0.7 - avg(recentScores)) * 100;
  const overload = Math.max(0, workload - studyHours * 1.2);
  return Math.min(1, (overload + scorePenalty / 10) / 20);
}

export async function onboardingAnalyze({ studentId, subjects, studyHours, files = [] }) {
  const fileSignals = [];
  for (const file of files) {
    if (file.mimetype === 'application/pdf') {
      const parsed = await pdf(file.buffer);
      fileSignals.push(parsed.text.length / 1800);
    } else if (file.mimetype.startsWith('image/')) {
      fileSignals.push(1.5);
    }
  }

  const subjectDifficulty = subjects.map((s) => {
    const base = s.baselineDifficulty ?? 0.5;
    const richness = s.topics?.length ? Math.min(0.4, s.topics.length * 0.04) : 0.1;
    return Math.min(1, base + richness);
  });

  const difficultyLevel = avg(subjectDifficulty) + avg(fileSignals) * 0.03;
  const estimatedWorkload = Math.ceil((subjects.length * 4 + fileSignals.reduce((a, b) => a + b, 0) * 2) * (0.8 + difficultyLevel));
  const suggestedPacing = estimatedWorkload > studyHours * 7 ? 'lighter-and-longer' : 'balanced';

  const payload = {
    studentId,
    subjects,
    studyHours,
    fileCount: files.length,
    difficultyLevel: Number(difficultyLevel.toFixed(2)),
    estimatedWorkload,
    suggestedPacing,
    createdAt: new Date()
  };

  await mongo().collection('learning_analysis').insertOne(payload);
  await mongo().collection('ai_logs').insertOne({ type: 'onboarding', ...payload });
  return payload;
}

export function generateWeeklySchedule({ subjects, studyHours, startDate, performanceTrend = 0.7, stress = 0.2 }) {
  const days = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
  const sessionsPerDay = Math.max(1, Math.floor(studyHours / 1.5));
  const adjustedLoad = Math.max(0.5, 1 - stress * 0.35 - (0.7 - performanceTrend) * 0.25);
  const plan = [];

  let subjectCursor = 0;
  for (const day of days) {
    if (day === 'Sun' || stress > 0.7) {
      plan.push({ day, sessions: [{ type: 'break', durationMin: 45 }] });
      continue;
    }

    const sessions = [];
    for (let i = 0; i < sessionsPerDay; i++) {
      const s = subjects[subjectCursor % subjects.length];
      const durationMin = Math.round(50 * adjustedLoad + 20 * s.difficulty);
      sessions.push({
        subject: s.name,
        durationMin,
        breakMin: 10,
        targetDifficulty: Number((s.difficulty * (performanceTrend < 0.6 ? 0.9 : 1.05)).toFixed(2))
      });
      subjectCursor += 1;
    }
    plan.push({ day, sessions });
  }

  return { weekStart: startDate, plan, stress, adjustedLoad: Number(adjustedLoad.toFixed(2)) };
}

export async function learningRecommendations(studentId) {
  const perf = await pgPool.query(
    `SELECT score, created_at FROM quiz_results WHERE student_id=$1 ORDER BY created_at DESC LIMIT 10`,
    [studentId]
  );
  const scores = perf.rows.map((r) => Number(r.score) / Number(r.total));
  const trend = avg(scores);

  const levelShift = trend > 0.8 ? 'increase' : trend < 0.55 ? 'decrease' : 'maintain';
  const rec = {
    studentId,
    trend: Number(trend.toFixed(2)),
    nextLessonDifficulty: levelShift === 'increase' ? 0.8 : levelShift === 'decrease' ? 0.45 : 0.6,
    focus: trend < 0.6 ? 'revision-and-concepts' : 'practice-and-advanced',
    createdAt: new Date()
  };

  if (openai) {
    const completion = await openai.chat.completions.create({
      model: 'gpt-4o-mini',
      messages: [{ role: 'user', content: `Give one concise tutoring explanation for a student with performance trend ${rec.trend}.` }]
    });
    rec.explanation = completion.choices[0]?.message?.content || 'Keep practicing consistently.';
  } else {
    rec.explanation = rec.focus === 'revision-and-concepts'
      ? 'Focus on fundamentals and short daily retrieval sessions.'
      : 'Move to mixed-difficulty practice with spaced repetition.';
  }

  await mongo().collection('recommendation_history').insertOne(rec);
  await mongo().collection('ai_logs').insertOne({ type: 'learning_recommendation', ...rec });
  return rec;
}

const questionBank = {
  algebra: [
    { q: 'Solve: 2x + 3 = 11', options: ['x=2', 'x=4', 'x=5', 'x=6'], answer: 1, explain: '2x=8 => x=4' },
    { q: 'Factor: x² - 9', options: ['(x-3)(x-3)', '(x+9)(x-1)', '(x-3)(x+3)', 'Prime'], answer: 2, explain: 'Difference of squares.' }
  ],
  biology: [
    { q: 'Organelle for ATP production?', options: ['Nucleus', 'Ribosome', 'Mitochondrion', 'Golgi'], answer: 2, explain: 'Mitochondria produce ATP.' },
    { q: 'DNA stands for?', options: ['Deoxyribonucleic acid', 'Dynamic nucleic acid', 'Dual nitrate acid', 'None'], answer: 0, explain: 'Standard expansion.' }
  ]
};

export async function generateQuiz({ studentId, topicId, difficulty, numberOfQuestions }) {
  const source = questionBank[topicId] || questionBank.algebra;
  const questions = Array.from({ length: numberOfQuestions }, (_, i) => {
    const base = source[i % source.length];
    return { ...base, difficulty: Number((difficulty + (i % 2) * 0.05).toFixed(2)) };
  });

  const insert = await pgPool.query(
    `INSERT INTO quizzes (student_id, topic_id, difficulty, questions) VALUES ($1,$2,$3,$4) RETURNING id`,
    [studentId, topicId, difficulty, JSON.stringify(questions)]
  );

  return { quizId: insert.rows[0].id, questions: questions.map(({ answer, ...rest }) => rest) };
}

export async function submitQuiz({ studentId, quizId, answers }) {
  const quiz = await pgPool.query('SELECT questions FROM quizzes WHERE id=$1 AND student_id=$2', [quizId, studentId]);
  if (!quiz.rowCount) throw new Error('Quiz not found');

  const questions = quiz.rows[0].questions;
  let score = 0;
  const feedback = questions.map((q, idx) => {
    const ok = Number(answers[idx]) === Number(q.answer);
    if (ok) score += 1;
    return { question: q.q, correct: ok, feedback: ok ? 'Great work' : q.explain };
  });

  await pgPool.query(
    `INSERT INTO quiz_results (quiz_id, student_id, score, total, answers) VALUES ($1,$2,$3,$4,$5)`,
    [quizId, studentId, score, questions.length, JSON.stringify(answers)]
  );

  const xp = score * 10;
  await pgPool.query('UPDATE students SET xp = xp + $1 WHERE id=$2', [xp, studentId]);
  await pgPool.query('INSERT INTO xp_logs (student_id, reason, delta) VALUES ($1,$2,$3)', [studentId, 'quiz', xp]);

  const ratio = score / questions.length;
  if (ratio > 0.85) {
    await pgPool.query(
      `INSERT INTO achievements (student_id, badge) VALUES ($1,'Quiz Master') ON CONFLICT DO NOTHING`,
      [studentId]
    );
  }

  await mongo().collection('ai_logs').insertOne({ type: 'quiz_result', studentId, quizId, score, total: questions.length, createdAt: new Date() });
  return { score, total: questions.length, feedback, nextDifficulty: Number((ratio > 0.8 ? 0.8 : ratio < 0.5 ? 0.45 : 0.6).toFixed(2)) };
}

export async function emotionalLoadAdjust(studentId, proposedWorkload, studyHours) {
  const results = await pgPool.query(
    `SELECT score, total FROM quiz_results WHERE student_id=$1 ORDER BY created_at DESC LIMIT 5`,
    [studentId]
  );
  const trend = avg(results.rows.map((r) => Number(r.score) / Number(r.total)));
  const stress = stressFromInputs(proposedWorkload, studyHours, results.rows.map((r) => Number(r.score) / Number(r.total)));
  const mode = stress > 0.7 || trend < 0.5 ? 'lighter' : 'standard';
  const adjustedWorkload = mode === 'lighter' ? Math.ceil(proposedWorkload * 0.75) : proposedWorkload;

  const metric = { studentId, stress: Number(stress.toFixed(2)), trend: Number(trend.toFixed(2)), adjustedWorkload, mode, createdAt: new Date() };
  await mongo().collection('emotional_metrics').insertOne(metric);
  await mongo().collection('ai_logs').insertOne({ type: 'emotional_load', ...metric });
  return metric;
}

export async function motivationPulse(studentId) {
  const student = await pgPool.query('SELECT xp, streak, last_activity FROM students WHERE id=$1', [studentId]);
  if (!student.rowCount) throw new Error('Student not found');
  const s = student.rows[0];
  const today = new Date();
  const last = s.last_activity ? new Date(s.last_activity) : null;
  const gapDays = last ? Math.floor((today - last) / (1000 * 60 * 60 * 24)) : 999;

  const newStreak = gapDays <= 1 ? s.streak + 1 : 1;
  await pgPool.query('UPDATE students SET streak=$1, last_activity=NOW() WHERE id=$2', [newStreak, studentId]);

  const level = Math.max(1, Math.floor((s.xp + 25) / 200) + 1);
  const message = newStreak >= 7
    ? 'Amazing consistency! You are building mastery habits.'
    : gapDays > 1
      ? 'Fresh restart today. Small wins build momentum.'
      : 'Nice progress today — keep the streak alive!';

  await pgPool.query('UPDATE students SET level=$1 WHERE id=$2', [level, studentId]);
  await pgPool.query('INSERT INTO xp_logs (student_id, reason, delta) VALUES ($1,$2,$3)', [studentId, 'daily_activity', 25]);
  await pgPool.query('UPDATE students SET xp = xp + 25 WHERE id=$1', [studentId]);

  return { xpAwarded: 25, streak: newStreak, level, message };
}

export async function parentInsights(parentUserId) {
  const rows = await pgPool.query(
    `SELECT s.id, s.display_name, s.xp, s.level, s.streak,
      COALESCE(AVG(qr.score::numeric / NULLIF(qr.total,0)),0) AS avg_score,
      COUNT(qr.id) AS quizzes
     FROM parents p
     JOIN parent_students ps ON ps.parent_id=p.id
     JOIN students s ON s.id=ps.student_id
     LEFT JOIN quiz_results qr ON qr.student_id=s.id
     WHERE p.user_id=$1
     GROUP BY s.id`,
    [parentUserId]
  );
  return rows.rows;
}
