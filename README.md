# Smart AI Educational Platform

Production-oriented starter implementing:
- Express.js backend with JWT auth/access+refresh tokens
- PostgreSQL structured data (users, schedules, quizzes, XP, achievements)
- MongoDB AI logs and analytics collections
- Operational AI modules (onboarding analysis, adaptive scheduling, learning recommendations, quiz generation/evaluation, motivation, emotional load, parent insights)
- Frontend connected to backend exclusively via `fetch()` and bearer token auth in memory.

## Run

1. Copy env:
   ```bash
   cp backend/.env.example backend/.env
   ```
2. Start PostgreSQL and MongoDB locally.
3. Install and run:
   ```bash
   cd backend
   npm install
   npm run start
   ```
4. Open `http://localhost:4000`.

## Key Endpoints
- `POST /auth/register`
- `POST /auth/login`
- `POST /auth/logout`
- `GET /auth/me`
- `POST /api/ai/onboarding/analyze`
- `POST /api/ai/schedule/generate`
- `GET /api/ai/learning/recommendations`
- `POST /api/ai/quiz/generate`
- `POST /api/ai/quiz/submit`
- `GET /api/ai/parent/insights`

## Notes
- OpenAI integration is optional and used securely from backend only when `OPENAI_API_KEY` is provided.
- The adaptive feedback loop is implemented through quiz submission -> XP/streak updates -> emotional metrics -> recommendations/scheduling recalculation.
