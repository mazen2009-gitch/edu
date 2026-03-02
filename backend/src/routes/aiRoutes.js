import { Router } from 'express';
import multer from 'multer';
import Joi from 'joi';
import { requireAuth, requireRole } from '../middleware/auth.js';
import { emotionalLoadAdjust, generateQuiz, generateWeeklySchedule, learningRecommendations, motivationPulse, onboardingAnalyze, parentInsights, submitQuiz } from '../services/aiService.js';
import { pgPool } from '../db/postgres.js';

const router = Router();
const upload = multer();

async function getStudentId(user) {
  if (user.role === 'student') {
    const row = await pgPool.query('SELECT id FROM students WHERE user_id=$1', [user.userId]);
    return row.rows[0]?.id;
  }
  return null;
}

router.post('/onboarding/analyze', requireAuth, requireRole('student'), upload.any(), async (req, res, next) => {
  try {
    const studentId = await getStudentId(req.user);
    const subjects = JSON.parse(req.body.subjects || '[]');
    const studyHours = Number(req.body.studyHours || 2);
    const result = await onboardingAnalyze({ studentId, subjects, studyHours, files: req.files || [] });
    res.json(result);
  } catch (err) { next(err); }
});

router.post('/schedule/generate', requireAuth, requireRole('student'), async (req, res, next) => {
  try {
    const v = await Joi.object({
      subjects: Joi.array().items(Joi.object({ name: Joi.string().required(), difficulty: Joi.number().min(0).max(1).required() })).min(1).required(),
      availableStudyHours: Joi.number().min(1).required(),
      startDate: Joi.string().required()
    }).validateAsync(req.body);

    const studentId = await getStudentId(req.user);
    const emotional = await emotionalLoadAdjust(studentId, v.subjects.length * 5, v.availableStudyHours);
    const schedule = generateWeeklySchedule({ subjects: v.subjects, studyHours: v.availableStudyHours, startDate: v.startDate, stress: emotional.stress, performanceTrend: emotional.trend || 0.7 });

    await pgPool.query('INSERT INTO schedules(student_id,week_start,payload,stress_level) VALUES ($1,$2,$3,$4)', [studentId, v.startDate, JSON.stringify(schedule), emotional.stress]);
    res.json({ ...schedule, emotional });
  } catch (err) { next(err); }
});

router.get('/learning/recommendations', requireAuth, requireRole('student'), async (req, res, next) => {
  try {
    const studentId = await getStudentId(req.user);
    const recommendation = await learningRecommendations(studentId);
    res.json(recommendation);
  } catch (err) { next(err); }
});

router.post('/quiz/generate', requireAuth, requireRole('student'), async (req, res, next) => {
  try {
    const studentId = await getStudentId(req.user);
    const v = await Joi.object({ topicId: Joi.string().required(), difficulty: Joi.number().min(0).max(1).required(), numberOfQuestions: Joi.number().integer().min(1).max(20).required() }).validateAsync(req.body);
    const quiz = await generateQuiz({ studentId, ...v });
    res.json(quiz);
  } catch (err) { next(err); }
});

router.post('/quiz/submit', requireAuth, requireRole('student'), async (req, res, next) => {
  try {
    const studentId = await getStudentId(req.user);
    const v = await Joi.object({ quizId: Joi.number().required(), answers: Joi.array().items(Joi.number().required()).required() }).validateAsync(req.body);
    const result = await submitQuiz({ studentId, ...v });
    const motivation = await motivationPulse(studentId);
    res.json({ ...result, motivation });
  } catch (err) { next(err); }
});

router.get('/parent/insights', requireAuth, requireRole('parent'), async (req, res, next) => {
  try {
    const data = await parentInsights(req.user.userId);
    res.json({ children: data });
  } catch (err) { next(err); }
});

export default router;
