# Smart AI Educational Platform

منصة تعليمية ذكية (Backend + Frontend) مع:
- Express.js API
- PostgreSQL للبيانات الأساسية
- MongoDB لسجلات/تحليلات الذكاء الاصطناعي
- JWT Auth (access + refresh)
- AI modules تشغيلية (onboarding/schedule/recommendations/quiz/gamification/emotional/parent insights)

## 1) التشغيل السريع (جاهز للتجربة)

### المتطلبات
- Node.js 20+
- Docker + Docker Compose

### الخطوات
1. شغّل قواعد البيانات:
   ```bash
   docker compose up -d postgres mongo
   ```
2. أنشئ ملف البيئة:
   ```bash
   cp backend/.env.example backend/.env
   ```
3. ثبّت dependencies وشغّل السيرفر:
   ```bash
   cd backend
   npm install
   npm run start
   ```
4. افتح الواجهة:
   - `http://localhost:4000`

> الواجهة متصلة مباشرة بالـ backend عبر `fetch()` ولا تحفظ API keys في الـ frontend.

---

## 2) طريقة تجربة البرنامج (End-to-End)

### أ) تجربة من الواجهة
1. افتح `http://localhost:4000`
2. اعمل `Register` بحساب `student`.
3. اعمل `Login`.
4. جرّب:
   - Generate Schedule
   - Fetch Recommendation
   - Generate Quiz
   - Submit Quiz

### ب) تجربة عبر API (curl)

#### 1) Register
```bash
curl -s -X POST http://localhost:4000/auth/register \
  -H 'Content-Type: application/json' \
  -d '{
    "email":"student1@example.com",
    "password":"Pass12345",
    "role":"student",
    "displayName":"Student One"
  }'
```

#### 2) Login
```bash
LOGIN=$(curl -s -X POST http://localhost:4000/auth/login \
  -H 'Content-Type: application/json' \
  -d '{"email":"student1@example.com","password":"Pass12345"}')
TOKEN=$(echo "$LOGIN" | node -e "let d='';process.stdin.on('data',c=>d+=c).on('end',()=>console.log(JSON.parse(d).accessToken))")
echo "$TOKEN"
```

#### 3) Generate schedule
```bash
curl -s -X POST http://localhost:4000/api/ai/schedule/generate \
  -H "Authorization: Bearer $TOKEN" \
  -H 'Content-Type: application/json' \
  -d '{
    "subjects":[{"name":"Math","difficulty":0.7},{"name":"Biology","difficulty":0.5}],
    "availableStudyHours":3,
    "startDate":"2026-01-05"
  }'
```

#### 4) Generate quiz
```bash
QUIZ=$(curl -s -X POST http://localhost:4000/api/ai/quiz/generate \
  -H "Authorization: Bearer $TOKEN" \
  -H 'Content-Type: application/json' \
  -d '{"topicId":"algebra","difficulty":0.6,"numberOfQuestions":2}')
QID=$(echo "$QUIZ" | node -e "let d='';process.stdin.on('data',c=>d+=c).on('end',()=>console.log(JSON.parse(d).quizId))")
echo "$QID"
```

#### 5) Submit quiz
```bash
curl -s -X POST http://localhost:4000/api/ai/quiz/submit \
  -H "Authorization: Bearer $TOKEN" \
  -H 'Content-Type: application/json' \
  -d "{\"quizId\":$QID,\"answers\":[1,2]}"
```

#### 6) Learning recommendations
```bash
curl -s http://localhost:4000/api/ai/learning/recommendations \
  -H "Authorization: Bearer $TOKEN"
```

---

## 3) Environment variables
انسخي من `backend/.env.example` وعدّلي القيم حسب بيئتك:
- `POSTGRES_URL`
- `MONGODB_URL`
- `JWT_ACCESS_SECRET`
- `JWT_REFRESH_SECRET`
- `OPENAI_API_KEY` (اختياري)

## 4) ملاحظات نشر Production
- فعّلي HTTPS خلف reverse proxy (Nginx/Caddy).
- استخدمي managed Postgres/Mongo.
- أضيفي CI/CD + tests + rate limiting + monitoring قبل go-live.
