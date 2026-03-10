'use strict';

/* ========================= */
/* STATE VARIABLES */
/* ========================= */
// Holds all task objects
let tasks = [];
// Tracks which task is pending delete
let deleteTargetId = null;

/* ========================= */
/* CONSTANTS / DATA */
/* ========================= */
const TASK_COLORS = [
  { bar: '#1a73e8', badge_bg: '#e8f0fe', badge_text: '#1a56b0' },
  { bar: '#28a745', badge_bg: '#e8f5e9', badge_text: '#155724' },
  { bar: '#e67e00', badge_bg: '#fff3cd', badge_text: '#7d4e00' },
  { bar: '#8e44ad', badge_bg: '#f3e8ff', badge_text: '#5b2d8e' },
  { bar: '#dc3545', badge_bg: '#fde8ea', badge_text: '#8b1a24' },
  { bar: '#17a2b8', badge_bg: '#e0f7fa', badge_text: '#0e6070' },
];

const QUOTES = [
  "The secret of getting ahead is getting started.",
  "It always seems impossible until it's done.",
  "Push yourself, because no one else is going to do it for you.",
  "Great things never come from comfort zones.",
  "Dream it. Wish it. Do it.",
  "Little progress each day adds up to big results.",
  "Don't stop when you're tired. Stop when you're done.",
  "Wake up with determination. Go to bed with satisfaction.",
  "Hard work beats talent when talent doesn't work hard.",
  "Believe you can and you're halfway there.",
];

/* ========================= */
/* UTILITY FUNCTIONS */
/* ========================= */
// Shorthand querySelector
const $ = (sel, ctx = document) => ctx.querySelector(sel);
const $$ = (sel, ctx = document) => [...ctx.querySelectorAll(sel)];

// Unique ID generator
const uid = () => Math.random().toString(36).slice(2, 10);

// Current date YYYY-MM-DD
const today = () => new Date().toISOString().split('T')[0];

// Escape HTML to prevent XSS
function escHtml(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

// Format date for display
function formatDate(dateStr) {
  const d = new Date(dateStr + 'T00:00:00');
  return d.toLocaleDateString('en-IN', { weekday:'short', day:'numeric', month:'short', year:'numeric' });
}

// Add N days to a date
function addDays(baseStr, n) {
  const d = new Date(baseStr + 'T00:00:00');
  d.setDate(d.getDate() + n);
  return d.toISOString().split('T')[0];
}

// Days between two dates
function daysBetween(from, to) {
  const a = new Date(from + 'T00:00:00');
  const b = new Date(to + 'T00:00:00');
  return Math.max(1, Math.round((b - a) / 86400000));
}

// Days left until deadline
const daysRemaining = (deadline) =>
  Math.round((new Date(deadline + 'T00:00:00') - new Date(today() + 'T00:00:00')) / 86400000);

// Parse syllabus string into topics array
function parseTopics(raw) {
  return raw.split(/[\n,]+/).map(t => t.trim()).filter(Boolean);
}

// Get task type icon
function getTaskIcon(type) {
  const t = type.toLowerCase();
  if (t.includes('exam'))    return '📝';
  if (t.includes('test'))    return '📋';
  if (t.includes('assign'))  return '📌';
  if (t.includes('quiz'))    return '❓';
  if (t.includes('project')) return '🛠️';
  if (t.includes('lab'))     return '🔬';
  return '📚';
}

/* ========================= */
/* TASK PLAN FUNCTIONS */
/* ========================= */
// Build day-wise plan from topics, start date, and deadline
function buildDayPlan(topics, startDate, deadline) {
  const totalDays = daysBetween(startDate, deadline);
  const plan = [];
  if (topics.length === 0) return plan;

  const perDay = Math.ceil(topics.length / totalDays);
  let topicIdx = 0;

  for (let d = 0; d < totalDays; d++) {
    const dayDate = addDays(startDate, d);
    const daySlice = topics.slice(topicIdx, topicIdx + perDay);
    topicIdx += perDay;
    if (daySlice.length > 0) plan.push({ date: dayDate, topics: daySlice });
  }

  return plan;
}

// Calculate task progress
function calcProgress(task) {
  let total = 0, done = 0;
  task.dayPlan.forEach(day => {
    day.topics.forEach((_, ti) => {
      total++;
      if (task.completed[`${day.date}-${ti}`]) done++;
    });
  });
  return { total, done, pct: total === 0 ? 0 : Math.round((done / total) * 100) };
}

/* ========================= */
/* DOM UPDATE FUNCTIONS */
/* ========================= */
// Update stats numbers on dashboard
function updateStats() {
  const total = tasks.length;
  const completed = tasks.filter(t => calcProgress(t).pct >= 100).length;
  const active = total - completed;

  $('#stat-total').textContent     = total;
  $('#stat-active').textContent    = active;
  $('#stat-completed').textContent = completed;
  $('#nav-task-count').textContent = total;
}

// Show toast notification
function showToast(msg, icon='✅') {
  const container = $('#toast-container');
  const el = document.createElement('div');
  el.className = 'toast';
  el.innerHTML = '<span class="toast-icon">' + icon + '</span><span>' + msg + '</span>';
  container.appendChild(el);
  setTimeout(() => { el.classList.add('removing'); setTimeout(() => el.remove(), 300); }, 3000);
}

// Build HTML for a single task card
function buildTaskCard(task) {
  const { total, done, pct } = calcProgress(task);
  const color = TASK_COLORS[task.colorIdx % TASK_COLORS.length];
  const todayStr = today();
  const remaining = daysRemaining(task.deadline);

  // Status label
  let statusTag = '';
  if (pct >= 100) statusTag = '<span class="tag-complete">🎉 Completed!</span>';
  else if (remaining < 0) statusTag = '<span class="tag-overdue">⚠️ Overdue by ' + Math.abs(remaining) + ' day(s)</span>';
  else if (remaining === 0) statusTag = '<span class="tag-today">🔥 Due Today</span>';
  else statusTag = '<span>📅 <strong>' + remaining + '</strong> day(s) left</span>';

  // Complete banner
  const banner = pct >= 100 ? '<div class="complete-banner">🎓 All topics done! Great job on <strong>' + escHtml(task.subject) + '</strong>!</div>' : '';

  // Day blocks HTML
  const daysHTML = task.dayPlan.map((day, di) => {
    const isToday = day.date === todayStr;
    const allDone = day.topics.every((_, ti) => task.completed[day.date + '-' + ti]);
    let blockClass = 'day-block';
    if (isToday) blockClass += ' today-block';
    if (allDone) blockClass += ' done-block';
    if (!isToday && di !== 0) blockClass += ' collapsed';

    const pills = (isToday ? '<span class="pill-today">Today</span>' : '') + (allDone ? '<span class="pill-done">✓ Done</span>' : '');
    const topicsHTML = day.topics.map((topic, ti) => {
      const key = day.date + '-' + ti;
      const checked = !!task.completed[key];
      return '<div class="topic-row' + (checked ? ' checked' : '') + '" data-task="' + task.id + '" data-key="' + key + '">' +
               '<div class="topic-checkbox">' + (checked ? '✓' : '') + '</div>' +
               '<span class="topic-text">' + escHtml(topic) + '</span>' +
               '<span class="topic-num">' + String(ti + 1).padStart(2, '0') + '</span>' +
             '</div>';
    }).join('');

    return '<div class="' + blockClass + '" data-di="' + di + '">' +
             '<div class="day-head">' +
               '<span class="day-badge">Day ' + (di + 1) + '</span>' +
               '<span class="day-date">' + formatDate(day.date) + '</span>' +
               '<div class="day-pills">' + pills + '</div>' +
               '<span class="day-chevron">▾</span>' +
             '</div>' +
             '<div class="day-topics">' + topicsHTML + '</div>' +
           '</div>';
  }).join('');

  const barWidth = pct + '%';

  return '<div class="task-card" id="card-' + task.id + '">' +
           '<div class="task-color-bar" style="background-color:' + color.bar + ';"></div>' +
           '<div class="task-card-header">' +
             '<div class="task-header-left">' +
               '<span class="task-type-badge" style="background-color:' + color.badge_bg + ';color:' + color.badge_text + ';">' +
                 getTaskIcon(task.type) + ' ' + escHtml(task.type) +
               '</span>' +
               (task.priority ? '<span class="priority-badge priority-' + task.priority + '">' + { high: '🔴 High', medium: '🟡 Medium', low: '🟢 Low' }[task.priority] + '</span>' : '') +
               '<div class="task-subject">' + escHtml(task.subject) + '</div>' +
               '<div class="task-meta">' +
                 '<span>📚 <strong>' + total + '</strong> topic(s)</span>' +
                 '<span>✅ <strong>' + done + '/' + total + '</strong> done</span>' +
                 statusTag +
               '</div>' +
             '</div>' +
             '<div class="progress-wrap">' +
               '<div class="progress-bar-outer"><div class="progress-bar-inner" style="width:' + barWidth + ';background-color:' + color.bar + ';"></div></div>' +
               '<div class="progress-pct" style="color:' + color.bar + ';">' + pct + '% done</div>' +
             '</div>' +
             '<div class="task-controls">' +
               '<button class="tc-btn" title="Toggle details" onclick="toggleTaskBody(\'' + task.id + '\')">▾ Details</button>' +
               '<button class="tc-btn delete" title="Delete" onclick="confirmDelete(\'' + task.id + '\')">🗑️ Delete</button>' +
             '</div>' +
           '</div>' +
           '<div class="task-card-body" id="body-' + task.id + '">' +
             banner +
             '<div class="day-plan-list">' + (daysHTML || '<p style="color:#999;font-size:13px;">No topics found.</p>') + '</div>' +
           '</div>' +
         '</div>';
}

/* ========================= */
/* RENDER FUNCTIONS */
/* ========================= */
function renderTasks() {
  const container = $('#tasks-container');
  if (tasks.length === 0) {
    container.innerHTML = '<div class="empty-state"><div class="empty-icon">📚</div><h3>No tasks yet</h3><p>Use the form above to add your first academic task and generate a day-wise study plan.</p></div>';
    updateStats();
    return;
  }
  const priorityOrder = { high: 0, medium: 1, low: 2 };
  const sorted = tasks.slice().sort((a, b) => (priorityOrder[a.priority] ?? 3) - (priorityOrder[b.priority] ?? 3));
  container.innerHTML = sorted.map(buildTaskCard).join('');
  bindTopicEvents();
  bindDayToggleEvents();
  updateStats();
}

function reRenderTask(taskId) {
  const task = tasks.find(t => t.id === taskId);
  if (!task) return;
  const existing = $('#card-' + taskId);
  if (!existing) { renderTasks(); return; }

  const temp = document.createElement('div');
  temp.innerHTML = buildTaskCard(task);
  existing.replaceWith(temp.firstElementChild);

  bindTopicEvents();
  bindDayToggleEvents();
  updateStats();
}

/* ========================= */
/* EVENT HANDLING FUNCTIONS */
/* ========================= */
function bindTopicEvents() {
  $$('.topic-row').forEach(row => {
    row.addEventListener('click', () => {
      const taskId = row.dataset.task;
      const key = row.dataset.key;
      const task = tasks.find(t => t.id === taskId);
      if (!task) return;
      task.completed[key] = !task.completed[key];
      saveState();
      reRenderTask(taskId);
      if (calcProgress(task).pct === 100) showToast(task.subject + ' is 100% complete!', '🎉');
    });
  });
}

function bindDayToggleEvents() {
  $$('.day-head').forEach(head => {
    head.addEventListener('click', () => {
      head.closest('.day-block').classList.toggle('collapsed');
    });
  });
}

function toggleTaskBody(taskId) {
  const body = $('#body-' + taskId);
  if (!body) return;
  body.style.display = body.style.display === 'none' ? '' : 'none';
}

/* ========================= */
/* FORM FUNCTIONS */
/* ========================= */
function initForm() {
  const form      = $('#task-form');
  const fType     = $('#f-type');
  const fSubject  = $('#f-subject');
  const fPriority = $('#f-priority');
  const fDeadline = $('#f-deadline');
  const fSyllabus = $('#f-syllabus');
  const btnSubmit = $('#btn-submit');
  const preview   = $('#deadline-preview');

  fDeadline.min = today();

  fDeadline.addEventListener('change', () => {
    const d = fDeadline.value;
    if (d && d >= today()) {
      preview.textContent = daysBetween(today(), d) + ' day(s) of study time until ' + formatDate(d);
      preview.classList.add('show');
    } else {
      preview.textContent = '';
      preview.classList.remove('show');
    }
  });

  [fType, fSubject, fPriority, fDeadline, fSyllabus].forEach(el => {
    el.addEventListener('input', () => {
      el.classList.remove('error');
      const errEl = $('#' + 'err-' + el.id.slice(2));
      if (errEl) errEl.classList.remove('show');
    });
  });

  form.addEventListener('submit', e => {
    e.preventDefault();
    if (!validateForm()) return;
    btnSubmit.disabled = true;
    btnSubmit.textContent = '⏳ Generating...';

    setTimeout(() => {
      const topics  = parseTopics(fSyllabus.value);
      const start   = today();
      const dayPlan = buildDayPlan(topics, start, fDeadline.value);

      const task = { id: uid(), type: fType.value.trim(), subject: fSubject.value.trim(), priority: fPriority.value, deadline: fDeadline.value, startDate: start, dayPlan, completed: {}, colorIdx: tasks.length };
      tasks.push(task);
      saveState();
      renderTasks();

      form.reset();
      preview.textContent = '';
      preview.classList.remove('show');
      btnSubmit.disabled = false;
      btnSubmit.textContent = '📅 Generate Study Plan';

      showToast('"' + task.type + ' — ' + task.subject + '" added! ' + dayPlan.length + ' day(s) planned.', '📅');

      setTimeout(() => {
        const card = $('#card-' + task.id);
        if (card) card.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }, 100);
    }, 500);
  });
}

function validateForm() {
  let valid = true;
  const rules = [
    { id: 'f-type', err: 'err-type', msg: 'Please enter a task type (e.g. Exam, Test).' },
    { id: 'f-subject', err: 'err-subject', msg: 'Please enter the subject name.' },
    { id: 'f-priority', err: 'err-priority', msg: 'Please select a priority level.' },
    { id: 'f-deadline', err: 'err-deadline', msg: 'Please pick a deadline (today or later).' },
    { id: 'f-syllabus', err: 'err-syllabus', msg: 'Please enter at least one topic.' },
  ];

  rules.forEach(rule => {
    const el = $('#' + rule.id);
    const err = $('#' + rule.err);
    const val = el.value.trim();
    let ok = true;
    if (!val) ok = false;
    else if (rule.id === 'f-deadline' && val < today()) ok = false;
    else if (rule.id === 'f-syllabus' && parseTopics(val).length === 0) ok = false;

    if (!ok) {
      el.classList.add('error');
      err.textContent = rule.msg;
      err.classList.add('show');
      valid = false;
    }
  });

  return valid;
}

/* ========================= */
/* DELETE MODAL FUNCTIONS */
/* ========================= */
function confirmDelete(taskId) {
  deleteTargetId = taskId;
  $('#modal-overlay').classList.add('open');
}

function initModal() {
  $('#btn-modal-cancel').addEventListener('click', () => {
    $('#modal-overlay').classList.remove('open');
    deleteTargetId = null;
  });

  $('#btn-modal-confirm').addEventListener('click', () => {
    if (!deleteTargetId) return;
    const task = tasks.find(t => t.id === deleteTargetId);
    tasks = tasks.filter(t => t.id !== deleteTargetId);
    tasks.forEach((t, i) => { t.colorIdx = i; });
    saveState();
    renderTasks();
    $('#modal-overlay').classList.remove('open');
    showToast('Task "' + (task ? task.subject : '') + '" deleted.', '🗑️');
    deleteTargetId = null;
  });

  $('#modal-overlay').addEventListener('click', e => {
    if (e.target === $('#modal-overlay')) {
      $('#modal-overlay').classList.remove('open');
      deleteTargetId = null;
    }
  });
}
/* ========================= */
/* LOCAL STORAGE FUNCTIONS */
/* ========================= */
function saveState() {
  localStorage.setItem('studyTasks', JSON.stringify(tasks));
}

function loadState() {
  const data = localStorage.getItem('studyTasks');
  if (data) {
    tasks = JSON.parse(data);
  }
}

/* ========================= */
/* INITIALIZATION FUNCTIONS */
/* ========================= */
function initApp() {
  loadState();
  renderTasks();
  initForm();
  initModal();
  showRandomQuote();
}

/* ========================= */
/* RANDOM QUOTE FUNCTION */
/* ========================= */
function showRandomQuote() {
  const quoteBox = $('#quote-box');
  if (!quoteBox) return;
  const idx = Math.floor(Math.random() * QUOTES.length);
  quoteBox.textContent = QUOTES[idx];
}

/* ========================= */
/* APP STARTUP */
/* ========================= */
document.addEventListener('DOMContentLoaded', () => {
  initApp();
});