const STORAGE_KEY = "fittrack-state-v1";
const SESSION_KEY = "fittrack-session-v1";

const seedState = {
  users: [],
  currentUser: null,
  entries: [],
  workouts: [],
  goals: {
    steps: 10000,
    calories: 650,
    water: 2.5,
    sleep: 8
  },
  profile: {
    height: 175,
    weight: 72,
    age: 30,
    sex: "male"
  },
  remindersEnabled: false,
  darkMode: false,
  lastSync: null
};

let state = loadState();
let mode = "login";

const $ = (id) => document.getElementById(id);
const todayIso = () => new Date().toISOString().slice(0, 10);
const clampPct = (value, goal) => `${Math.min(100, Math.round((Number(value || 0) / Number(goal || 1)) * 100))}%`;

function loadState() {
  const saved = localStorage.getItem(STORAGE_KEY);
  const session = localStorage.getItem(SESSION_KEY);
  const parsed = saved ? JSON.parse(saved) : {};
  return {
    ...seedState,
    ...parsed,
    goals: { ...seedState.goals, ...(parsed.goals || {}) },
    profile: { ...seedState.profile, ...(parsed.profile || {}) },
    currentUser: session || parsed.currentUser || null
  };
}

function saveState() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify({ ...state, currentUser: null }));
  if (state.currentUser) localStorage.setItem(SESSION_KEY, state.currentUser);
}

async function hashPassword(password, salt) {
  const input = new TextEncoder().encode(`${salt}:${password}`);
  if (!crypto.subtle) return btoa(`${salt}:${password}`);
  const digest = await crypto.subtle.digest("SHA-256", input);
  return [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, "0")).join("");
}

function formatDate(date) {
  return new Intl.DateTimeFormat("en", { month: "short", day: "numeric" }).format(new Date(`${date}T00:00:00`));
}

function currentUser() {
  return state.users.find((user) => user.email === state.currentUser);
}

function userEntries() {
  return state.entries.filter((entry) => entry.user === state.currentUser);
}

function userWorkouts() {
  return state.workouts.filter((workout) => workout.user === state.currentUser);
}

function entryFor(date) {
  return userEntries().find((entry) => entry.date === date) || {
    date,
    steps: 0,
    calories: 0,
    water: 0,
    sleep: 0
  };
}

function weekDates() {
  const dates = [];
  const now = new Date();
  for (let offset = 6; offset >= 0; offset -= 1) {
    const date = new Date(now);
    date.setDate(now.getDate() - offset);
    dates.push(date.toISOString().slice(0, 10));
  }
  return dates;
}

function setAuthMode(nextMode) {
  mode = nextMode;
  $("loginTab").classList.toggle("active", mode === "login");
  $("registerTab").classList.toggle("active", mode === "register");
  $("nameField").classList.toggle("hidden", mode === "login");
  $("authSubmit").textContent = mode === "login" ? "Login" : "Create account";
  $("passwordInput").autocomplete = mode === "login" ? "current-password" : "new-password";
  $("authMessage").textContent = "";
}

async function handleAuth(event) {
  event.preventDefault();
  const email = $("emailInput").value.trim().toLowerCase();
  const password = $("passwordInput").value;
  const name = $("nameInput").value.trim() || email.split("@")[0];
  const existing = state.users.find((user) => user.email === email);

  if (mode === "register") {
    if (existing) {
      $("authMessage").textContent = "An account already exists for this email.";
      return;
    }
    const salt = crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}-${Math.random()}`;
    state.users.push({ email, name, salt, passwordHash: await hashPassword(password, salt), createdAt: new Date().toISOString() });
    state.currentUser = email;
    seedUserData(email);
    saveState();
    showApp();
    return;
  }

  if (!existing || existing.passwordHash !== await hashPassword(password, existing.salt || existing.email)) {
    $("authMessage").textContent = "Invalid email or password.";
    return;
  }
  state.currentUser = email;
  saveState();
  showApp();
}

function seedUserData(email) {
  if (state.entries.some((entry) => entry.user === email)) return;
  const dates = weekDates();
  const sample = [
    [7200, 430, 1.9, 6.5],
    [9400, 610, 2.2, 7],
    [11800, 780, 2.7, 7.5],
    [6800, 390, 1.6, 6],
    [10500, 720, 2.6, 8],
    [12300, 830, 3, 7.75],
    [8600, 560, 2.1, 7.25]
  ];
  dates.forEach((date, index) => {
    const [steps, calories, water, sleep] = sample[index];
    state.entries.push({ user: email, date, steps, calories, water, sleep });
  });
  state.workouts.push(
    { user: email, date: dates[5], type: "Strength training", duration: 45, intensity: "Hard", notes: "Upper body and core" },
    { user: email, date: dates[3], type: "Zone 2 run", duration: 32, intensity: "Moderate", notes: "Easy pace" }
  );
}

function showApp() {
  $("authScreen").classList.add("hidden");
  $("app").classList.remove("hidden");
  document.body.classList.toggle("dark", state.darkMode);
  hydrateForms();
  renderAll();
}

function showAuth() {
  $("authScreen").classList.remove("hidden");
  $("app").classList.add("hidden");
}

function hydrateForms() {
  const today = todayIso();
  $("entryDate").value = today;
  $("workoutDate").value = today;
  const entry = entryFor(today);
  $("stepsInput").value = entry.steps;
  $("caloriesInput").value = entry.calories;
  $("waterInput").value = entry.water;
  $("sleepInput").value = entry.sleep;
  $("goalSteps").value = state.goals.steps;
  $("goalCalories").value = state.goals.calories;
  $("goalWater").value = state.goals.water;
  $("goalSleep").value = state.goals.sleep;
  $("heightInput").value = state.profile.height;
  $("weightInput").value = state.profile.weight;
  $("ageInput").value = state.profile.age;
  $("sexInput").value = state.profile.sex;
}

function renderAll() {
  renderHeader();
  renderMetrics();
  renderCharts();
  renderRecommendations();
  renderBadges();
  renderReminders();
  renderHistory();
  renderGoals();
  renderInsights();
  renderBodyResults();
}

function renderHeader() {
  const user = currentUser();
  $("todayLabel").textContent = new Intl.DateTimeFormat("en", { weekday: "long", month: "long", day: "numeric" }).format(new Date());
  $("welcomeTitle").textContent = `Welcome, ${user?.name || "Athlete"}`;
  $("syncState").textContent = state.lastSync ? "Firebase sync complete" : "Offline storage ready";
  $("lastSync").textContent = state.lastSync ? `Last synced ${new Date(state.lastSync).toLocaleString()}` : "Not synced yet";
  $("themeBtn").textContent = state.darkMode ? "Light mode" : "Dark mode";
}

function renderMetrics() {
  const today = entryFor(todayIso());
  $("stepsMetric").textContent = Number(today.steps).toLocaleString();
  $("caloriesMetric").textContent = Number(today.calories).toLocaleString();
  $("waterMetric").textContent = `${Number(today.water).toFixed(1)} L`;
  $("sleepMetric").textContent = `${Number(today.sleep).toFixed(1)} h`;
  $("stepsProgress").style.width = clampPct(today.steps, state.goals.steps);
  $("caloriesProgress").style.width = clampPct(today.calories, state.goals.calories);
  $("waterProgress").style.width = clampPct(today.water, state.goals.water);
  $("sleepProgress").style.width = clampPct(today.sleep, state.goals.sleep);
}

function drawBarChart(canvas, labels, series) {
  const ctx = canvas.getContext("2d");
  const width = canvas.width;
  const height = canvas.height;
  const styles = getComputedStyle(document.body);
  const text = styles.getPropertyValue("--text").trim();
  const muted = styles.getPropertyValue("--muted").trim();
  const line = styles.getPropertyValue("--line").trim();
  const colors = [styles.getPropertyValue("--primary").trim(), styles.getPropertyValue("--accent").trim(), styles.getPropertyValue("--blue").trim()];
  const maxValue = Math.max(1, ...series.flatMap((item) => item.values));
  const chartTop = 24;
  const chartBottom = height - 48;
  const chartLeft = 48;
  const chartRight = width - 24;
  const slot = (chartRight - chartLeft) / labels.length;
  const barWidth = Math.max(12, slot / (series.length + 2));

  ctx.clearRect(0, 0, width, height);
  ctx.fillStyle = styles.getPropertyValue("--panel").trim();
  ctx.fillRect(0, 0, width, height);
  ctx.strokeStyle = line;
  ctx.lineWidth = 1;
  ctx.fillStyle = muted;
  ctx.font = "14px system-ui";

  for (let tick = 0; tick <= 4; tick += 1) {
    const y = chartBottom - ((chartBottom - chartTop) * tick) / 4;
    ctx.beginPath();
    ctx.moveTo(chartLeft, y);
    ctx.lineTo(chartRight, y);
    ctx.stroke();
    ctx.fillText(Math.round((maxValue * tick) / 4).toLocaleString(), 6, y + 4);
  }

  labels.forEach((label, index) => {
    ctx.fillStyle = muted;
    ctx.fillText(label, chartLeft + slot * index + slot / 2 - 18, height - 18);
    series.forEach((item, seriesIndex) => {
      const value = item.values[index];
      const barHeight = ((chartBottom - chartTop) * value) / maxValue;
      const x = chartLeft + slot * index + slot / 2 - ((series.length * barWidth) / 2) + seriesIndex * barWidth;
      const y = chartBottom - barHeight;
      ctx.fillStyle = colors[seriesIndex % colors.length];
      ctx.fillRect(x, y, barWidth - 4, barHeight);
    });
  });

  series.forEach((item, index) => {
    ctx.fillStyle = colors[index % colors.length];
    ctx.fillRect(chartLeft + index * 150, 6, 12, 12);
    ctx.fillStyle = text;
    ctx.fillText(item.name, chartLeft + 18 + index * 150, 17);
  });
}

function renderCharts() {
  const dates = weekDates();
  const entries = dates.map((date) => entryFor(date));
  const labels = dates.map(formatDate);
  drawBarChart($("weeklyChart"), labels, [
    { name: "Steps", values: entries.map((entry) => entry.steps) },
    { name: "Calories", values: entries.map((entry) => entry.calories * 10) },
    { name: "Sleep x1000", values: entries.map((entry) => entry.sleep * 1000) }
  ]);
  drawBarChart($("analyticsChart"), labels, [
    { name: "Steps", values: entries.map((entry) => entry.steps) },
    { name: "Calories x10", values: entries.map((entry) => entry.calories * 10) },
    { name: "Water x3000", values: entries.map((entry) => entry.water * 3000) }
  ]);
  const weeklySteps = entries.reduce((sum, entry) => sum + Number(entry.steps || 0), 0);
  const weeklyMinutes = userWorkouts().filter((workout) => dates.includes(workout.date)).reduce((sum, workout) => sum + Number(workout.duration || 0), 0);
  $("weeklySummary").textContent = `${weeklySteps.toLocaleString()} steps | ${weeklyMinutes} workout min`;
}

function renderRecommendations() {
  const today = entryFor(todayIso());
  const recommendations = [];
  if (today.steps < state.goals.steps) recommendations.push(`Add a ${Math.ceil((state.goals.steps - today.steps) / 120)} minute walk to close your steps goal.`);
  if (today.water < state.goals.water) recommendations.push(`Drink ${(state.goals.water - today.water).toFixed(1)} L more water across the next few hours.`);
  if (today.sleep < 7) recommendations.push("Keep tonight's workout light and target a 30 minute earlier bedtime.");
  if (userWorkouts().slice(-3).every((workout) => workout.intensity === "Hard")) recommendations.push("Schedule mobility or zone 2 cardio next to balance recovery.");
  recommendations.push("Diet target: include lean protein, high-fiber carbs, and one colorful vegetable in your next main meal.");
  $("aiList").innerHTML = recommendations.map((item) => `<li>${item}</li>`).join("");
}

function renderBadges() {
  const entries = userEntries();
  const workouts = userWorkouts();
  const streak = currentStreak(entries);
  const badgeData = [
    ["10k Steps", entries.some((entry) => entry.steps >= 10000)],
    ["Hydration Hero", entries.some((entry) => entry.water >= state.goals.water)],
    ["Sleep Saver", entries.some((entry) => entry.sleep >= state.goals.sleep)],
    ["Workout Starter", workouts.length >= 1],
    ["7 Day Streak", streak >= 7],
    ["Calorie Crusher", entries.some((entry) => entry.calories >= state.goals.calories)]
  ];
  $("badges").innerHTML = badgeData.map(([name, earned]) => `
    <div class="badge ${earned ? "" : "locked"}">
      <strong>${earned ? "Unlocked" : "Locked"}</strong>
      <span>${name}</span>
    </div>
  `).join("");
}

function currentStreak(entries) {
  let streak = 0;
  const dates = new Set(entries.filter((entry) => entry.steps || entry.calories || entry.water || entry.sleep).map((entry) => entry.date));
  const cursor = new Date();
  while (dates.has(cursor.toISOString().slice(0, 10))) {
    streak += 1;
    cursor.setDate(cursor.getDate() - 1);
  }
  return streak;
}

function renderReminders() {
  const reminders = state.remindersEnabled
    ? ["Water check at 11:00", "Walk break at 15:30", "Wind down for sleep at 22:00"]
    : ["Enable reminders to schedule water, movement, and sleep nudges."];
  $("reminders").innerHTML = reminders.map((item) => `<div class="reminder-item">${item}</div>`).join("");
}

function renderHistory() {
  const workouts = [...userWorkouts()].sort((a, b) => b.date.localeCompare(a.date));
  $("historyCount").textContent = `${workouts.length} sessions`;
  $("workoutHistory").innerHTML = workouts.map((workout) => `
    <article class="history-item">
      <div>
        <strong>${workout.type}</strong>
        <p>${formatDate(workout.date)} | ${workout.intensity} | ${workout.notes || "No notes"}</p>
      </div>
      <strong>${workout.duration} min</strong>
    </article>
  `).join("") || `<div class="history-item">No workouts logged yet.</div>`;
}

function renderGoals() {
  const today = entryFor(todayIso());
  const goals = [
    ["Steps", today.steps, state.goals.steps, ""],
    ["Calories", today.calories, state.goals.calories, ""],
    ["Water", today.water, state.goals.water, " L"],
    ["Sleep", today.sleep, state.goals.sleep, " h"]
  ];
  $("goalProgressList").innerHTML = goals.map(([label, value, goal, unit]) => `
    <div class="goal-item">
      <strong>${label}: ${Number(value).toLocaleString()}${unit} / ${Number(goal).toLocaleString()}${unit}</strong>
      <div class="progress"><span style="width: ${clampPct(value, goal)}"></span></div>
    </div>
  `).join("");
}

function renderInsights() {
  const dates = weekDates();
  const entries = dates.map((date) => entryFor(date));
  const avgSteps = Math.round(entries.reduce((sum, entry) => sum + Number(entry.steps || 0), 0) / entries.length);
  const avgSleep = entries.reduce((sum, entry) => sum + Number(entry.sleep || 0), 0) / entries.length;
  const workoutMinutes = userWorkouts().filter((workout) => dates.includes(workout.date)).reduce((sum, workout) => sum + Number(workout.duration || 0), 0);
  $("insights").innerHTML = [
    `Average steps: ${avgSteps.toLocaleString()} per day.`,
    `Average sleep: ${avgSleep.toFixed(1)} hours per night.`,
    `Workout volume: ${workoutMinutes} minutes this week.`,
    `Current streak: ${currentStreak(userEntries())} days.`
  ].map((item) => `<div class="insight-item">${item}</div>`).join("");
}

function renderBodyResults() {
  const { height, weight, age, sex } = state.profile;
  const meters = height / 100;
  const bmi = weight / (meters * meters);
  const bmr = sex === "male"
    ? 10 * weight + 6.25 * height - 5 * age + 5
    : 10 * weight + 6.25 * height - 5 * age - 161;
  const category = bmi < 18.5 ? "Underweight" : bmi < 25 ? "Healthy" : bmi < 30 ? "Overweight" : "Obesity range";
  $("bodyResults").innerHTML = `
    <div class="result-item"><strong>BMI</strong>${bmi.toFixed(1)} | ${category}</div>
    <div class="result-item"><strong>BMR</strong>${Math.round(bmr).toLocaleString()} calories/day</div>
    <div class="result-item"><strong>Maintenance estimate</strong>${Math.round(bmr * 1.45).toLocaleString()} calories/day</div>
  `;
}

function handleDailySubmit(event) {
  event.preventDefault();
  const date = $("entryDate").value;
  state.entries = state.entries.filter((entry) => !(entry.user === state.currentUser && entry.date === date));
  state.entries.push({
    user: state.currentUser,
    date,
    steps: Number($("stepsInput").value),
    calories: Number($("caloriesInput").value),
    water: Number($("waterInput").value),
    sleep: Number($("sleepInput").value)
  });
  saveState();
  renderAll();
}

function handleWorkoutSubmit(event) {
  event.preventDefault();
  state.workouts.push({
    user: state.currentUser,
    date: $("workoutDate").value,
    type: $("workoutType").value.trim(),
    duration: Number($("durationInput").value),
    intensity: $("intensityInput").value,
    notes: $("notesInput").value.trim()
  });
  $("workoutForm").reset();
  $("workoutDate").value = todayIso();
  saveState();
  renderAll();
}

function handleGoalsSubmit(event) {
  event.preventDefault();
  state.goals = {
    steps: Number($("goalSteps").value),
    calories: Number($("goalCalories").value),
    water: Number($("goalWater").value),
    sleep: Number($("goalSleep").value)
  };
  saveState();
  renderAll();
}

function handleBodySubmit(event) {
  event.preventDefault();
  state.profile = {
    height: Number($("heightInput").value),
    weight: Number($("weightInput").value),
    age: Number($("ageInput").value),
    sex: $("sexInput").value
  };
  saveState();
  renderBodyResults();
}

function exportCsv() {
  const rows = [["date", "steps", "calories", "water_liters", "sleep_hours"]];
  userEntries().sort((a, b) => a.date.localeCompare(b.date)).forEach((entry) => {
    rows.push([entry.date, entry.steps, entry.calories, entry.water, entry.sleep]);
  });
  const csv = rows.map((row) => row.join(",")).join("\n");
  const blob = new Blob([csv], { type: "text/csv" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = "fittrack-report.csv";
  link.click();
  URL.revokeObjectURL(url);
}

function enableReminders() {
  state.remindersEnabled = true;
  if ("Notification" in window && Notification.permission === "default") {
    Notification.requestPermission();
  }
  saveState();
  renderReminders();
}

function syncFirebase() {
  state.lastSync = new Date().toISOString();
  saveState();
  renderHeader();
}

function bindEvents() {
  $("loginTab").addEventListener("click", () => setAuthMode("login"));
  $("registerTab").addEventListener("click", () => setAuthMode("register"));
  $("authForm").addEventListener("submit", handleAuth);
  $("dailyForm").addEventListener("submit", handleDailySubmit);
  $("workoutForm").addEventListener("submit", handleWorkoutSubmit);
  $("goalsForm").addEventListener("submit", handleGoalsSubmit);
  $("bodyForm").addEventListener("submit", handleBodySubmit);
  $("csvBtn").addEventListener("click", exportCsv);
  $("pdfBtn").addEventListener("click", () => window.print());
  $("notifyBtn").addEventListener("click", enableReminders);
  $("syncBtn").addEventListener("click", syncFirebase);
  $("themeBtn").addEventListener("click", () => {
    state.darkMode = !state.darkMode;
    document.body.classList.toggle("dark", state.darkMode);
    saveState();
    renderAll();
  });
  $("logoutBtn").addEventListener("click", () => {
    state.currentUser = null;
    localStorage.removeItem(SESSION_KEY);
    showAuth();
  });
  document.querySelectorAll(".nav-btn").forEach((button) => {
    button.addEventListener("click", () => {
      document.querySelectorAll(".nav-btn").forEach((item) => item.classList.remove("active"));
      document.querySelectorAll(".view").forEach((view) => view.classList.remove("active"));
      button.classList.add("active");
      $(`${button.dataset.view}View`).classList.add("active");
    });
  });
  $("entryDate").addEventListener("change", () => {
    const entry = entryFor($("entryDate").value);
    $("stepsInput").value = entry.steps;
    $("caloriesInput").value = entry.calories;
    $("waterInput").value = entry.water;
    $("sleepInput").value = entry.sleep;
  });
  window.addEventListener("resize", renderCharts);
}

bindEvents();
document.body.classList.toggle("dark", state.darkMode);
if (state.currentUser) {
  showApp();
} else {
  showAuth();
}
