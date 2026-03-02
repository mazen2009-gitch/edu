let accessToken = '';
let refreshToken = '';
let latestQuizId = null;

const out = (v) => document.getElementById('out').textContent = JSON.stringify(v, null, 2);

async function api(path, options = {}) {
  const headers = { 'Content-Type': 'application/json', ...(options.headers || {}) };
  if (accessToken) headers.Authorization = `Bearer ${accessToken}`;
  const res = await fetch(path, { ...options, headers });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || 'Request failed');
  return data;
}

window.register = async () => {
  try {
    const body = {
      email: email.value,
      password: password.value,
      role: role.value,
      displayName: displayName.value
    };
    out(await api('/auth/register', { method: 'POST', body: JSON.stringify(body) }));
  } catch (e) { out(e.message); }
};

window.login = async () => {
  try {
    const data = await api('/auth/login', { method: 'POST', body: JSON.stringify({ email: email.value, password: password.value }) });
    accessToken = data.accessToken;
    refreshToken = data.refreshToken;
    out(data);
  } catch (e) { out(e.message); }
};

window.generateSchedule = async () => {
  try {
    const data = await api('/api/ai/schedule/generate', {
      method: 'POST',
      body: JSON.stringify({ subjects: JSON.parse(subjects.value), availableStudyHours: Number(hours.value), startDate: startDate.value })
    });
    out(data);
  } catch (e) { out(e.message); }
};

window.recommend = async () => {
  try { out(await api('/api/ai/learning/recommendations')); } catch (e) { out(e.message); }
};

window.createQuiz = async () => {
  try {
    const data = await api('/api/ai/quiz/generate', {
      method: 'POST',
      body: JSON.stringify({ topicId: topic.value, difficulty: Number(difficulty.value), numberOfQuestions: Number(count.value) })
    });
    latestQuizId = data.quizId;
    out(data);
  } catch (e) { out(e.message); }
};

window.submitQuiz = async () => {
  try {
    if (!latestQuizId) throw new Error('Generate quiz first');
    const data = await api('/api/ai/quiz/submit', { method: 'POST', body: JSON.stringify({ quizId: latestQuizId, answers: JSON.parse(document.getElementById('answers').value) }) });
    out(data);
  } catch (e) { out(e.message); }
};
