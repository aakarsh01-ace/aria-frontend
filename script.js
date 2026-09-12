const BACKEND_URL = 'https://aria-backend-6tm3.onrender.com';

let chatHistory = [];
let isThinking = false;
let calYear, calMonth;
let settings = {
  business: 'Your Business',
  services: 'General Consultation, Meetings, Appointments',
  hours: 'Monday to Saturday, 9 AM - 6 PM',
  location: 'Contact us for location details',
  startTime: '09:00',
  endTime: '18:00',
  slotDuration: 60,
  workingDays: '1,2,3,4,5,6'
};

window.addEventListener('DOMContentLoaded', async () => {
  setLoading(20, 'Waking up server...');
  try {
    await pingBackend();
    setLoading(55, 'Loading public info...');
    await fetchSettings();
    setLoading(100, 'Ready!');

    const now = new Date();
    calYear = now.getFullYear();
    calMonth = now.getMonth();

    setTimeout(() => {
      document.getElementById('loading-screen').style.display = 'none';
      document.getElementById('app').style.display = 'block';
      renderBusinessInfo();
      renderCalendar();
      addAgentMsg(`Hello! I'm Aria, the AI receptionist for **${settings.business}**. I can help you book an appointment, check available slots, or send the business a reschedule/cancellation request.\n\nHow can I help you today?`);

      handleAutoCheckIn();
    }, 300);
  } catch(e) {
    document.getElementById('loading-screen').style.display = 'none';
    document.getElementById('error-screen').style.display = 'flex';
    document.getElementById('error-msg').textContent = e.message || 'Could not connect to the Aria server. Please try again.';
  }
});

function setLoading(pct, msg) {
  document.getElementById('loading-fill').style.width = pct + '%';
  document.getElementById('loading-status').textContent = msg;
}

async function pingBackend() {
  const res = await fetch(`${BACKEND_URL}/ping`);
  if (!res.ok) throw new Error('Server is unreachable. Please try again in a moment.');
}

async function fetchSettings() {
  const res = await fetch(`${BACKEND_URL}/settings`);
  if (!res.ok) return;
  const data = await res.json();
  if (!data) return;
  settings.business = data.business_name || settings.business;
  settings.services = data.services || settings.services;
  settings.hours = data.hours || settings.hours;
  settings.location = data.location || settings.location;
  settings.startTime = data.start_time || settings.startTime;
  settings.endTime = data.end_time || settings.endTime;
  settings.slotDuration = data.slot_duration || settings.slotDuration;
  settings.workingDays = data.working_days || settings.workingDays;
}

async function fetchMonthlyBookings(year, month) {
  const res = await fetch(`${BACKEND_URL}/monthly-bookings?year=${year}&month=${month + 1}`);
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.error || 'Could not load monthly bookings');
  }
  return await res.json();
}

async function fetchAvailability(date) {
  const res = await fetch(`${BACKEND_URL}/availability?date=${encodeURIComponent(date)}`);
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.error || 'Could not load availability');
  }
  return await res.json();
}

async function callChat(userMessage) {
  const res = await fetch(`${BACKEND_URL}/chat`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ message: userMessage, history: chatHistory })
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.error || 'Server error. Please try again.');
  }
  return await res.json();
}

async function apiCreateAppointment(appt) {
  const res = await fetch(`${BACKEND_URL}/appointments`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(appt)
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.error || 'Failed to create appointment');
  }
  return await res.json();
}

async function apiSendAppointmentRequest(request) {
  const res = await fetch(`${BACKEND_URL}/appointment-requests`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(request)
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.error || 'Failed to send request');
  }
  return await res.json();
}

async function apiRescheduleAppointment(data) {
  const res = await fetch(`${BACKEND_URL}/appointments/reschedule`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data)
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.error || 'Failed to reschedule appointment');
  }
  return await res.json();
}

async function apiCancelAppointment(data) {
  const res = await fetch(`${BACKEND_URL}/appointments/cancel`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data)
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.error || 'Failed to cancel appointment');
  }
  return await res.json();
}

// ── CHECK-IN FUNCTIONS ──
let checkInState = { pending: false, id: null, email: null };

async function handleAutoCheckIn() {
  const params = new URLSearchParams(window.location.search);
  const checkIn = params.get('checkin');
  const id = decodeURIComponent(params.get('id') || '');
  const email = decodeURIComponent(params.get('email') || '');

  console.log('[CHECK-IN] URL params:', { checkIn, id, email });

  if (checkIn === 'true' && id && email) {
    checkInState = { pending: true, id, email };
    showCheckInPrompt(id, email);
  }
}

function showCheckInPrompt(id, email) {
  const box = document.getElementById('messages');
  const row = document.createElement('div');
  row.className = 'msg-row agent';
  row.id = 'checkin-prompt';
  row.innerHTML = `
    <div class="msg-av"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="14" height="14"><circle cx="12" cy="8" r="4"/><path d="M6 20v-2a6 6 0 0 1 12 0v2"/></svg></div>
    <div class="msg-body">
      <div class="msg-meta"><span>Aria</span><span>${getTime()}</span></div>
      <div class="bubble">
        <div style="margin-bottom:10px">👋 Welcome! I see you have an appointment.</div>
        <div style="margin-bottom:14px">Click below to check in and let the receptionist know you've arrived:</div>
        <button onclick="performCheckIn('${escapeHtml(id)}', '${escapeHtml(email)}')" style="padding:10px 20px;background:var(--accent);color:#fff;border:none;border-radius:8px;font-family:var(--font);font-size:13px;font-weight:600;cursor:pointer;width:100%">✅ Check In Now</button>
      </div>
    </div>
  `;
  box.appendChild(row);
  box.scrollTop = box.scrollHeight;
}

async function performCheckIn(id, email) {
  const prompt = document.getElementById('checkin-prompt');
  if (prompt) prompt.remove();

  showTyping();

  console.log('[CHECK-IN] Sending request:', { id, email });

  try {
    const res = await fetch(`${BACKEND_URL}/check-in`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id, email })
    });

    const data = await res.json();
    removeTyping();

    console.log('[CHECK-IN] Response:', res.status, data);

    if (!res.ok) {
      addAgentMsg('❌ Check-in failed: ' + (data.error || 'Please try again.') + ' (Status: ' + res.status + ')');
      return;
    }

    const appt = data.appointment;
    addAgentMsg('✅ **Checked in successfully!**\n\nWelcome, **' + appt.name + '**. The receptionist has been notified of your arrival for your **' + appt.service + '** appointment at **' + appt.time + '** on **' + appt.date + '**.\n\nReference: ' + appt.id);
    checkInState = { pending: false, id: null, email: null };

    if (window.history.replaceState) {
      window.history.replaceState({}, document.title, window.location.pathname);
    }
  } catch(e) {
    removeTyping();
    addAgentMsg('❌ Check-in failed: ' + e.message + '. Please try again or let the receptionist know manually.');
  }
}

// ── EXISTING FUNCTIONS ──
function formatDateKey(y, m, d) {
  return `${y}-${String(m + 1).padStart(2,'0')}-${String(d).padStart(2,'0')}`;
}

// ── NEW: Check if a date is a working day ──
function isWorkingDay(dateStr) {
  const dayOfWeek = new Date(dateStr + 'T00:00:00').getDay();
  const workingDays = String(settings.workingDays || '1,2,3,4,5,6')
    .split(',')
    .map(s => parseInt(s.trim(), 10))
    .filter(n => !isNaN(n));
  return workingDays.includes(dayOfWeek);
}

function renderCalendar() {
  const names = ['January','February','March','April','May','June','July','August','September','October','November','December'];
  document.getElementById('cal-title').textContent = `${names[calMonth]} ${calYear}`;

  const grid = document.getElementById('cal-grid');
  const labels = Array.from(grid.querySelectorAll('.cal-day-label'));
  grid.innerHTML = '';
  labels.forEach(l => grid.appendChild(l));

  const firstDay = new Date(calYear, calMonth, 1).getDay();
  const daysInMonth = new Date(calYear, calMonth + 1, 0).getDate();
  const daysInPrev = new Date(calYear, calMonth, 0).getDate();
  const today = new Date();

  // Previous month padding
  for (let i = firstDay - 1; i >= 0; i--) {
    addCalendarCell(daysInPrev - i, 'cal-cell other-month');
  }

  // Current month days - render immediately, don't wait for bookings
  for (let d = 1; d <= daysInMonth; d++) {
    const dateKey = formatDateKey(calYear, calMonth, d);
    const isToday = today.getFullYear() === calYear && today.getMonth() === calMonth && today.getDate() === d;
    const isWorkDay = isWorkingDay(dateKey);

    let className = `cal-cell${isToday ? ' today' : ''}`;
    if (!isWorkDay) className += ' non-working';

    const cell = addCalendarCell(d, className);
    cell.dataset.date = dateKey; // Store date for async update
    if (isWorkDay) {
      cell.addEventListener('click', () => selectDay(dateKey, d, cell));
    }
  }

  // Next month padding
  const total = firstDay + daysInMonth;
  const remaining = total % 7 === 0 ? 0 : 7 - (total % 7);
  for (let d = 1; d <= remaining; d++) {
    addCalendarCell(d, 'cal-cell other-month');
  }

  // Fetch monthly bookings in background and update indicators
  updateCalendarIndicators();
}

async function updateCalendarIndicators() {
  try {
    const mb = await fetchMonthlyBookings(calYear, calMonth);
    const monthlyBookings = mb.bookings || {};
    const totalSlotsPerDay = getSlots(settings).length;

    document.querySelectorAll('.cal-cell[data-date]').forEach(cell => {
      const dateKey = cell.dataset.date;
      if (!dateKey) return;

      const bookingCount = monthlyBookings[dateKey] || 0;
      const isFull = bookingCount >= totalSlotsPerDay;

      // Remove old indicator classes
      cell.classList.remove('has-appts', 'full');

      if (isFull && !cell.classList.contains('non-working')) {
        cell.classList.add('full');
        // Remove click handler for full days
        const newCell = cell.cloneNode(true);
        cell.parentNode.replaceChild(newCell, cell);
      } else if (bookingCount > 0 && !cell.classList.contains('non-working')) {
        cell.classList.add('has-appts');
      }
    });
  } catch(e) {
    console.error('Failed to update calendar indicators:', e.message);
  }
}

function addCalendarCell(text, className) {
  const cell = document.createElement('div');
  cell.className = className;
  cell.textContent = text;
  document.getElementById('cal-grid').appendChild(cell);
  return cell;
}

async function selectDay(dateKey, day, cell) {
  // ── NEW: Handle non-working days ──
  if (!isWorkingDay(dateKey)) {
    document.querySelectorAll('.cal-cell').forEach(c => c.classList.remove('selected'));
    cell.classList.add('selected');
    const names = ['January','February','March','April','May','June','July','August','September','October','November','December'];
    document.getElementById('day-detail-title').textContent = `${day} ${names[calMonth]} ${calYear}`;
    document.getElementById('slots-grid').innerHTML = '<div style="font-size:13px;color:var(--red)">Closed on this day</div>';
    return;
  }

  console.log('DEBUG: Date clicked:', dateKey, day);
  document.querySelectorAll('.cal-cell').forEach(c => c.classList.remove('selected'));
  cell.classList.add('selected');
  const names = ['January','February','March','April','May','June','July','August','September','October','November','December'];
  document.getElementById('day-detail-title').textContent = `${day} ${names[calMonth]} ${calYear}`;
  const grid = document.getElementById('slots-grid');
  grid.innerHTML = '<div style="font-size:13px;color:var(--text3)">Loading availability...</div>';

  try {
    console.log('DEBUG: Fetching availability for:', dateKey);
    const availability = await fetchAvailability(dateKey);
    console.log('DEBUG: Availability received:', availability);
    grid.innerHTML = '';
    if (!availability.slots || availability.slots.length === 0) {
      grid.innerHTML = '<div style="font-size:13px;color:var(--text3)">No slots configured</div>';
      return;
    }

    console.log('DEBUG: Slots count:', availability.slots.length);
    availability.slots.forEach(slot => {
      const div = document.createElement('div');
      div.className = `slot ${slot.available ? 'free' : 'booked'}`;
      div.innerHTML = slot.available ? slot.time : `<div>${slot.time}</div><div class="slot-name">Unavailable</div>`;
      if (slot.available) {
        div.addEventListener('click', () => {
          console.log('DEBUG: Slot clicked:', slot.time);
          switchTab('chat', document.querySelectorAll('.tab')[0]);
          qs(`I'd like to book the ${slot.time} slot on ${day} ${names[calMonth]} ${calYear}`);
        });
      }
      grid.appendChild(div);
    });
  } catch(e) {
    console.error('DEBUG: Error loading availability:', e.message);
    grid.innerHTML = `<div style="font-size:13px;color:var(--red)">${escapeHtml(e.message)}</div>`;
  }
}

function prevMonth() { calMonth--; if (calMonth < 0) { calMonth = 11; calYear--; } renderCalendar(); }
function nextMonth() { calMonth++; if (calMonth > 11) { calMonth = 0; calYear++; } renderCalendar(); }

function renderBusinessInfo() {
  document.getElementById('business-name').textContent = settings.business;
  const html = `
    <div class="appt-row" style="cursor:default;grid-template-columns:1fr"><div><div class="appt-row-name">Services</div><div class="appt-row-det">${escapeHtml(settings.services)}</div></div></div>
    <div class="appt-row" style="cursor:default;grid-template-columns:1fr"><div><div class="appt-row-name">Hours</div><div class="appt-row-det">${escapeHtml(settings.hours)}</div></div></div>
    <div class="appt-row" style="cursor:default;grid-template-columns:1fr"><div><div class="appt-row-name">Location</div><div class="appt-row-det">${escapeHtml(settings.location)}</div></div></div>
  `;
  document.getElementById('public-info').innerHTML = html;
  document.getElementById('info-list').innerHTML = html;
}

function getTime() { return new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }); }
function escapeHtml(text) {
  return String(text || '').replace(/[&<>"]/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[ch]));
}
function fmt(text) {
  return escapeHtml(text).replace(/\*\*(.*?)\*\*/g, '<strong>$1</strong>').replace(/\*(.*?)\*/g, '<em>$1</em>').replace(/\n/g, '<br>');
}

function addAgentMsg(text) {
  document.getElementById('suggestions').style.display = 'none';
  const box = document.getElementById('messages');
  const row = document.createElement('div');
  row.className = 'msg-row agent';
  row.innerHTML = `<div class="msg-av"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="14" height="14"><circle cx="12" cy="8" r="4"/><path d="M6 20v-2a6 6 0 0 1 12 0v2"/></svg></div><div class="msg-body"><div class="msg-meta"><span>Aria</span><span>${getTime()}</span></div><div class="bubble">${fmt(text)}</div></div>`;
  box.appendChild(row);
  box.scrollTop = box.scrollHeight;
}

function addUserMsg(text) {
  const box = document.getElementById('messages');
  const row = document.createElement('div');
  row.className = 'msg-row user';
  row.innerHTML = `<div class="msg-av">You</div><div class="msg-body"><div class="msg-meta"><span>${getTime()}</span><span>You</span></div><div class="bubble">${fmt(text)}</div></div>`;
  box.appendChild(row);
  box.scrollTop = box.scrollHeight;
}

function showApptCard(a, label) {
  const box = document.getElementById('messages');
  const row = document.createElement('div');
  row.className = 'msg-row agent';
  row.innerHTML = `
    <div class="msg-av">
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="14" height="14">
        <circle cx="12" cy="8" r="4"/>
        <path d="M6 20v-2a6 6 0 0 1 12 0v2"/>
      </svg>
    </div>
    <div class="msg-body">
      <div class="appt-confirm">
        <div class="appt-confirm-badge">${escapeHtml(label)}</div>
        <div class="appt-confirm-grid">
          <span class="k">Reference</span>
          <span class="v" style="font-family:var(--mono);color:var(--accent2)">${escapeHtml(a.id)}</span>
          <span class="k">Name</span>
          <span class="v">${escapeHtml(a.name)}</span>
          <span class="k">Date</span>
          <span class="v">${escapeHtml(a.date)}</span>
          <span class="k">Time</span>
          <span class="v">${escapeHtml(a.time)}</span>
          <span class="k">Service</span>
          <span class="v">${escapeHtml(a.service)}</span>
          ${a.phone || a.email ? `<span class="k">Contact</span><span class="v">${escapeHtml(a.phone || a.email)}</span>` : ''}
        </div>
        <div style="margin-top:10px;padding-top:10px;border-top:1px solid var(--border);font-size:11px;color:var(--text3)">
          Save this reference ID for rescheduling or cancellation.
        </div>
      </div>
    </div>
  `;
  box.appendChild(row);
  box.scrollTop = box.scrollHeight;
}

function showTyping() {
  const box = document.getElementById('messages');
  const row = document.createElement('div');
  row.className = 'typing-row';
  row.id = 'typing';
  row.innerHTML = `<div class="msg-av" style="width:30px;height:30px;border-radius:9px;background:var(--accent-bg);border:1px solid var(--accent-border);display:flex;align-items:center;justify-content:center;flex-shrink:0;"><svg viewBox="0 0 24 24" fill="none" stroke="var(--accent2)" stroke-width="2" width="14" height="14"><circle cx="12" cy="8" r="4"/><path d="M6 20v-2a6 6 0 0 1 12 0v2"/></svg></div><div class="typing-bub"><span></span><span></span><span></span></div>`;
  box.appendChild(row);
  box.scrollTop = box.scrollHeight;
}
function removeTyping() { const t = document.getElementById('typing'); if (t) t.remove(); }

async function sendMsg() {
  if (isThinking) return;
  const inp = document.getElementById('msg-inp');
  const text = inp.value.trim();
  if (!text) return;
  inp.value = '';
  inp.style.height = 'auto';
  document.getElementById('send-btn').disabled = false;
  isThinking = false;
  addUserMsg(text);
  showTyping();

  try {
    const result = await callChat(text);
    chatHistory.push({ role: 'user', parts: [{ text }] });
    chatHistory.push({ role: 'model', parts: [{ text: result.reply }] });
    removeTyping();
    addAgentMsg(result.reply);

    if (result.action === 'book' && result.data) {
      try {
        const created = await apiCreateAppointment(result.data);
        showApptCard(created, 'Appointment booked');
      } catch(e) { addAgentMsg(`Booking failed: ${e.message}`); }
    }

    if (result.action === 'reschedule' && result.data) {
      try {
        const updated = await apiRescheduleAppointment(result.data);
        showApptCard(updated, 'Appointment rescheduled');
      } catch(e) { addAgentMsg(`Reschedule failed: ${e.message}`); }
    }

    if (result.action === 'cancel' && result.data) {
      try {
        const cancelled = await apiCancelAppointment(result.data);
        showApptCard(cancelled, 'Appointment cancelled');
      } catch(e) { addAgentMsg(`Cancellation failed: ${e.message}`); }
    }
  } catch(e) {
    removeTyping();
    addAgentMsg(e.message);
  }

  document.getElementById('send-btn').disabled = false;
  isThinking = false;
}

function qs(text) { document.getElementById('msg-inp').value = text; sendMsg(); }
function hk(e) { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); sendMsg(); } }
function ar(el) { 
  el.style.height = 'auto'; 
  const newHeight = Math.min(el.scrollHeight, 120);
  el.style.height = newHeight + 'px';
  el.style.overflowY = el.scrollHeight > 120 ? 'auto' : 'hidden';
}
function newChat() {
  chatHistory = [];
  document.getElementById('messages').innerHTML = '';
  document.getElementById('suggestions').style.display = 'flex';
  addAgentMsg("Hello again! I'm Aria. How can I help you today?");
}
function switchTab(name, btn) {
  document.querySelectorAll('.tab-content').forEach(t => t.classList.remove('active'));
  document.querySelectorAll('.tab').forEach(t => t.classList.remove('active'));
  document.getElementById(`tab-${name}`).classList.add('active');
  if (btn) btn.classList.add('active');
  if (name === 'availability') renderCalendar();
}
