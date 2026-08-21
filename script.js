/* ============================================================
   DAVOMAT — Elektron yo'qlama tizimi
   Ma'lumotlar brauzerning localStorage'ida saqlanadi.
   ============================================================ */

const LS_STUDENTS   = 'davomat_students';
const LS_ATTENDANCE = 'davomat_attendance';  // { "YYYY-MM-DD": { studentId: "present"|"absent" } }
const LS_NEXT_ID    = 'davomat_next_id';
const LS_WEEKOFF    = 'davomat_weekoff';     // array of weekday numbers (0=Yak..6=Shan) that are always off
const LS_HOLIDAYS   = 'davomat_holidays';    // [{id,start,end,name}]

const WEEKDAY_NAMES = ['Yak','Dush','Sesh','Chor','Pay','Jum','Shan'];
const WEEKDAY_SHORT = ['Я','Д','С','Ч','П','Ж','Ш'];

/* ---------------- STORAGE HELPERS ---------------- */
function loadStudents(){ try{ return JSON.parse(localStorage.getItem(LS_STUDENTS)) || []; } catch(e){ return []; } }
function saveStudents(list){ localStorage.setItem(LS_STUDENTS, JSON.stringify(list)); }
function loadAttendance(){ try{ return JSON.parse(localStorage.getItem(LS_ATTENDANCE)) || {}; } catch(e){ return {}; } }
function saveAttendanceAll(obj){ localStorage.setItem(LS_ATTENDANCE, JSON.stringify(obj)); }
function nextId(){ let n = parseInt(localStorage.getItem(LS_NEXT_ID) || '1', 10); localStorage.setItem(LS_NEXT_ID, String(n+1)); return 's' + n; }
function loadWeekOff(){ try{ const v = JSON.parse(localStorage.getItem(LS_WEEKOFF)); return Array.isArray(v) ? v : [0]; } catch(e){ return [0]; } }
function saveWeekOff(arr){ localStorage.setItem(LS_WEEKOFF, JSON.stringify(arr)); }
function loadHolidays(){ try{ return JSON.parse(localStorage.getItem(LS_HOLIDAYS)) || []; } catch(e){ return []; } }
function saveHolidays(list){ localStorage.setItem(LS_HOLIDAYS, JSON.stringify(list)); }

let students   = loadStudents();
let attendance = loadAttendance();
let weekOff    = loadWeekOff();
let holidays   = loadHolidays();

/* ---------------- CALENDAR LOGIC ---------------- */
function isWeeklyOff(dateStr){
  const d = new Date(dateStr + 'T00:00:00');
  return weekOff.includes(d.getDay());
}
function holidayName(dateStr){
  const h = holidays.find(h => dateStr >= h.start && dateStr <= h.end);
  return h ? h.name : null;
}
function isWorkingDay(dateStr){
  if(isWeeklyOff(dateStr)) return false;
  if(holidayName(dateStr)) return false;
  return true;
}
function nonWorkingReason(dateStr){
  const hn = holidayName(dateStr);
  if(hn) return `Bayram/kanikul: ${hn}`;
  if(isWeeklyOff(dateStr)){
    const d = new Date(dateStr + 'T00:00:00');
    return `Haftalik dam kuni (${WEEKDAY_NAMES[d.getDay()]})`;
  }
  return null;
}

/* ---------------- UTIL ---------------- */
function todayStr(){
  const d = new Date();
  return d.getFullYear() + '-' + String(d.getMonth()+1).padStart(2,'0') + '-' + String(d.getDate()).padStart(2,'0');
}
function showToast(msg){
  const t = document.getElementById('toast');
  t.textContent = msg;
  t.classList.add('show');
  clearTimeout(showToast._tm);
  showToast._tm = setTimeout(()=>t.classList.remove('show'), 2400);
}
function uniqueClasses(){
  return [...new Set(students.map(s=>s.class).filter(Boolean))].sort((a,b)=>a.localeCompare(b,'uz'));
}
function refreshClassFilters(){
  const classes = uniqueClasses();
  [document.getElementById('attClassFilter'), document.getElementById('stuClassFilter')].forEach(sel=>{
    const cur = sel.value;
    sel.innerHTML = '<option value="">Barcha sinflar</option>' +
      classes.map(c=>`<option value="${escapeHtml(c)}">${escapeHtml(c)}</option>`).join('');
    sel.value = classes.includes(cur) ? cur : '';
  });
  const jSel = document.getElementById('journalClass');
  const jCur = jSel.value;
  jSel.innerHTML = '<option value="">Sinfni tanlang...</option>' +
    classes.map(c=>`<option value="${escapeHtml(c)}">${escapeHtml(c)}</option>`).join('');
  jSel.value = classes.includes(jCur) ? jCur : '';
}
function escapeHtml(str){
  return String(str ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
}
function updateSidebarCount(){
  document.getElementById('totalCount').textContent = students.length;
}

/* ---------------- NAVIGATION ---------------- */
document.querySelectorAll('.nav-item').forEach(btn=>{
  btn.addEventListener('click', ()=>{
    document.querySelectorAll('.nav-item').forEach(b=>b.classList.remove('active'));
    document.querySelectorAll('.page').forEach(p=>p.classList.remove('active'));
    btn.classList.add('active');
    document.getElementById('page-'+btn.dataset.page).classList.add('active');
    const page = btn.dataset.page;
    if(page === 'history') renderHistoryDateOptions();
    if(page === 'stats') renderStats();
    if(page === 'students') renderStudents();
    if(page === 'attendance') renderAttendance();
    if(page === 'journal') renderJournal();
    if(page === 'calendar') renderCalendarPage();
  });
});

/* ================================================================
   ATTENDANCE PAGE (kunlik)
   ================================================================ */
const attDateEl = document.getElementById('attDate');
attDateEl.value = todayStr();
let workingAttendance = {};
let forcedOpenDate = null;

function initWorkingAttendance(date){
  const saved = attendance[date];
  workingAttendance = {};
  students.forEach(s=>{
    workingAttendance[s.id] = saved && saved[s.id] ? saved[s.id] : 'present';
  });
}
initWorkingAttendance(attDateEl.value);

function renderAttendance(){
  const date = attDateEl.value || todayStr();

  const reason = nonWorkingReason(date);
  const banner = document.getElementById('dayoffBanner');
  const workArea = document.getElementById('attWorkArea');
  if(reason && forcedOpenDate !== date){
    banner.hidden = false;
    workArea.style.display = 'none';
    document.getElementById('dayoffText').textContent = `${date} — ${reason}. Yo'qlama olinmaydi va statistikaga qo'shilmaydi.`;
    return;
  }
  banner.hidden = true;
  workArea.style.display = '';

  if(!renderAttendance._lastDate || renderAttendance._lastDate !== date){
    initWorkingAttendance(date);
    renderAttendance._lastDate = date;
  }
  const classFilter = document.getElementById('attClassFilter').value;
  const q = document.getElementById('attSearch').value.trim().toLowerCase();

  const body = document.getElementById('attendanceBody');
  body.innerHTML = '';
  let shown = 0, presentCount = 0, absentCount = 0;

  students.forEach((s, idx)=>{
    if(workingAttendance[s.id] === 'present') presentCount++; else absentCount++;

    if(classFilter && s.class !== classFilter) return;
    if(q && !(s.name.toLowerCase().includes(q) || (s.class||'').toLowerCase().includes(q))) return;
    shown++;

    const tr = document.createElement('tr');
    const status = workingAttendance[s.id];
    tr.innerHTML = `
      <td class="row-index">${idx+1}</td>
      <td>${escapeHtml(s.name)}</td>
      <td>${escapeHtml(s.class||'—')}</td>
      <td>
        <div class="status-toggle" data-id="${s.id}">
          <button type="button" class="status-btn present ${status==='present'?'on':''}">Keldi</button>
          <button type="button" class="status-btn absent ${status==='absent'?'on':''}">Kelmadi</button>
        </div>
      </td>`;
    body.appendChild(tr);
  });

  document.getElementById('attEmpty').hidden = shown !== 0;
  document.getElementById('attSummary').textContent =
    `Kelgan: ${presentCount} · Kelmagan: ${absentCount} · Jami: ${students.length}`;
}

document.getElementById('attendanceBody').addEventListener('click', e=>{
  const btn = e.target.closest('.status-btn');
  if(!btn) return;
  const wrap = btn.closest('.status-toggle');
  const id = wrap.dataset.id;
  workingAttendance[id] = btn.classList.contains('present') ? 'present' : 'absent';
  renderAttendance();
});

attDateEl.addEventListener('change', ()=>{ forcedOpenDate = null; renderAttendance(); });
document.getElementById('attClassFilter').addEventListener('change', renderAttendance);
document.getElementById('attSearch').addEventListener('input', renderAttendance);
document.getElementById('forceOpenDay').addEventListener('click', ()=>{
  forcedOpenDate = attDateEl.value || todayStr();
  renderAttendance();
});

document.getElementById('markAllPresent').addEventListener('click', ()=> applyBulkStatus('present'));
document.getElementById('markAllAbsent').addEventListener('click', ()=> applyBulkStatus('absent'));
function applyBulkStatus(status){
  const classFilter = document.getElementById('attClassFilter').value;
  const q = document.getElementById('attSearch').value.trim().toLowerCase();
  students.forEach(s=>{
    if(classFilter && s.class !== classFilter) return;
    if(q && !(s.name.toLowerCase().includes(q) || (s.class||'').toLowerCase().includes(q))) return;
    workingAttendance[s.id] = status;
  });
  renderAttendance();
}

document.getElementById('saveAttendance').addEventListener('click', ()=>{
  const date = attDateEl.value || todayStr();
  attendance[date] = {...workingAttendance};
  saveAttendanceAll(attendance);
  showToast(`${date} kuni uchun yo'qlama saqlandi ✓`);
});

/* ================================================================
   MONTHLY JOURNAL PAGE (qog'ozdagi jurnal ko'rinishi)
   ================================================================ */
const journalMonthEl = document.getElementById('journalMonth');
(function(){
  const d = new Date();
  journalMonthEl.value = d.getFullYear() + '-' + String(d.getMonth()+1).padStart(2,'0');
})();

document.getElementById('journalClass').addEventListener('change', renderJournal);
journalMonthEl.addEventListener('change', renderJournal);

function daysInMonth(year, month){ return new Date(year, month, 0).getDate(); }

function renderJournal(){
  const klass = document.getElementById('journalClass').value;
  const [yearStr, monthStr] = (journalMonthEl.value || '').split('-');
  const table = document.getElementById('journalTable');
  const empty = document.getElementById('journalEmpty');

  if(!klass || !yearStr){
    table.innerHTML = '';
    empty.hidden = false;
    empty.textContent = 'Sinf va oyni tanlang.';
    return;
  }
  const list = students.filter(s => s.class === klass);
  if(list.length === 0){
    table.innerHTML = '';
    empty.hidden = false;
    empty.textContent = `${klass} sinfida o'quvchi topilmadi.`;
    return;
  }
  empty.hidden = true;

  const year = parseInt(yearStr,10), month = parseInt(monthStr,10);
  const totalDays = daysInMonth(year, month);
  const dayDates = [];
  for(let d=1; d<=totalDays; d++){
    dayDates.push(`${year}-${String(month).padStart(2,'0')}-${String(d).padStart(2,'0')}`);
  }

  let thead = '<thead><tr><th class="jr-idx">#</th><th class="jr-name-col">F.I.Sh</th>';
  dayDates.forEach(ds=>{
    const d = new Date(ds+'T00:00:00');
    const off = !isWorkingDay(ds);
    thead += `<th class="jr-day${off?' off':''}">${d.getDate()}<small>${WEEKDAY_SHORT[d.getDay()]}</small></th>`;
  });
  thead += '</tr></thead>';

  let tbody = '<tbody>';
  list.forEach((s, idx)=>{
    tbody += `<tr><td class="jr-idx">${idx+1}</td><td class="jr-name-col">${escapeHtml(s.name)}</td>`;
    dayDates.forEach(ds=>{
      if(!isWorkingDay(ds)){
        tbody += `<td class="jr-cell off" title="Dam kuni/bayram"></td>`;
      } else {
        const status = attendance[ds] && attendance[ds][s.id];
        let cls = '', mark = '';
        if(status === 'present'){ cls='present'; mark='+'; }
        else if(status === 'absent'){ cls='absent'; mark='–'; }
        tbody += `<td class="jr-cell ${cls}" data-sid="${s.id}" data-date="${ds}">${mark}</td>`;
      }
    });
    tbody += '</tr>';
  });
  tbody += '</tbody>';

  table.innerHTML = thead + tbody;
}

document.getElementById('journalTable').addEventListener('click', e=>{
  const cell = e.target.closest('.jr-cell');
  if(!cell || cell.classList.contains('off')) return;
  const sid = cell.dataset.sid, date = cell.dataset.date;
  if(!sid || !date) return;

  if(!attendance[date]) attendance[date] = {};
  const cur = attendance[date][sid];
  let next;
  if(cur === 'present') next = 'absent';
  else if(cur === 'absent'){ delete attendance[date][sid]; next = undefined; }
  else next = 'present';

  if(next) attendance[date][sid] = next;
  saveAttendanceAll(attendance);

  cell.classList.remove('present','absent');
  if(next === 'present'){ cell.classList.add('present'); cell.textContent = '+'; }
  else if(next === 'absent'){ cell.classList.add('absent'); cell.textContent = '–'; }
  else cell.textContent = '';
});

/* ================================================================
   STUDENTS PAGE
   ================================================================ */
function renderStudents(){
  const q = document.getElementById('stuSearch').value.trim().toLowerCase();
  const classFilter = document.getElementById('stuClassFilter').value;
  const body = document.getElementById('studentsBody');
  body.innerHTML = '';
  let shown = 0;

  students.forEach((s, idx)=>{
    if(classFilter && s.class !== classFilter) return;
    if(q && !(s.name.toLowerCase().includes(q) || (s.class||'').toLowerCase().includes(q))) return;
    shown++;
    const tr = document.createElement('tr');
    tr.innerHTML = `
      <td><input type="checkbox" class="row-chk" data-id="${s.id}"></td>
      <td class="row-index">${idx+1}</td>
      <td>${escapeHtml(s.name)}</td>
      <td>${escapeHtml(s.class||'—')}</td>
      <td>${escapeHtml(s.phone||'—')}</td>
      <td class="action-col"><button class="btn danger small del-stu" data-id="${s.id}">O'chirish</button></td>`;
    body.appendChild(tr);
  });

  document.getElementById('stuEmpty').hidden = shown !== 0;
  document.getElementById('selectAllStudents').checked = false;
  updateSidebarCount();
}

document.getElementById('stuSearch').addEventListener('input', renderStudents);
document.getElementById('stuClassFilter').addEventListener('change', renderStudents);
document.getElementById('selectAllStudents').addEventListener('change', e=>{
  document.querySelectorAll('.row-chk').forEach(chk => chk.checked = e.target.checked);
});

document.getElementById('studentsBody').addEventListener('click', e=>{
  const delBtn = e.target.closest('.del-stu');
  if(!delBtn) return;
  const id = delBtn.dataset.id;
  const s = students.find(x=>x.id===id);
  if(!s) return;
  if(!confirm(`${s.name} bazadan o'chirilsinmi?`)) return;
  students = students.filter(x=>x.id!==id);
  saveStudents(students);
  refreshClassFilters();
  renderStudents();
  showToast('O\'quvchi o\'chirildi');
});

document.getElementById('deleteSelected').addEventListener('click', ()=>{
  const ids = [...document.querySelectorAll('.row-chk:checked')].map(c=>c.dataset.id);
  if(ids.length === 0){ showToast('Hech kim belgilanmagan'); return; }
  if(!confirm(`${ids.length} ta o'quvchi bazadan o'chirilsinmi?`)) return;
  const idSet = new Set(ids);
  students = students.filter(s=>!idSet.has(s.id));
  saveStudents(students);
  refreshClassFilters();
  renderStudents();
  showToast(`${ids.length} ta o'quvchi o'chirildi`);
});

/* ---- Add single student modal ---- */
const addModal = document.getElementById('addModal');
document.getElementById('openAddStudent').addEventListener('click', ()=>{
  document.getElementById('newStuName').value = '';
  document.getElementById('newStuClass').value = '';
  document.getElementById('newStuPhone').value = '';
  addModal.classList.add('open');
  document.getElementById('newStuName').focus();
});
document.getElementById('cancelAdd').addEventListener('click', ()=> addModal.classList.remove('open'));
addModal.addEventListener('click', e=>{ if(e.target===addModal) addModal.classList.remove('open'); });

document.getElementById('confirmAdd').addEventListener('click', ()=>{
  const name = document.getElementById('newStuName').value.trim();
  const klass = document.getElementById('newStuClass').value.trim();
  const phone = document.getElementById('newStuPhone').value.trim();
  if(!name){ showToast('Ism-familiyani kiriting'); return; }
  students.push({ id: nextId(), name, class: klass, phone });
  saveStudents(students);
  refreshClassFilters();
  renderStudents();
  addModal.classList.remove('open');
  showToast('O\'quvchi qo\'shildi ✓');
});

/* ---- CSV paste import modal ---- */
const importModal = document.getElementById('importModal');
document.getElementById('openImport').addEventListener('click', ()=>{
  document.getElementById('csvInput').value = '';
  document.getElementById('importInfo').textContent = '';
  importModal.classList.add('open');
});
document.getElementById('cancelImport').addEventListener('click', ()=> importModal.classList.remove('open'));
importModal.addEventListener('click', e=>{ if(e.target===importModal) importModal.classList.remove('open'); });

document.getElementById('csvInput').addEventListener('input', e=>{
  const lines = e.target.value.split('\n').map(l=>l.trim()).filter(Boolean);
  document.getElementById('importInfo').textContent = lines.length ? `${lines.length} ta qator aniqlandi` : '';
});

document.getElementById('confirmImport').addEventListener('click', ()=>{
  const raw = document.getElementById('csvInput').value;
  const lines = raw.split('\n').map(l=>l.trim()).filter(Boolean);
  if(lines.length === 0){ showToast('Matn kiritilmagan'); return; }
  let added = 0;
  lines.forEach(line=>{
    const parts = line.split(',').map(p=>p.trim());
    const name = parts[0];
    if(!name) return;
    students.push({ id: nextId(), name, class: parts[1]||'', phone: parts[2]||'' });
    added++;
  });
  saveStudents(students);
  refreshClassFilters();
  renderStudents();
  importModal.classList.remove('open');
  showToast(`${added} ta o'quvchi bazaga qo'shildi ✓`);
});

/* ---- CSV export ---- */
document.getElementById('exportCsv').addEventListener('click', ()=>{
  if(students.length === 0){ showToast('Baza bo\'sh'); return; }
  const rows = students.map(s => [s.name, s.class||'', s.phone||''].map(v=>`"${String(v).replace(/"/g,'""')}"`).join(','));
  const csv = '\uFEFFFamiliya Ism,Sinf,Telefon\n' + rows.join('\n');
  const blob = new Blob([csv], {type:'text/csv;charset=utf-8;'});
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = `oquvchilar_${todayStr()}.csv`;
  document.body.appendChild(a); a.click(); a.remove();
  URL.revokeObjectURL(url);
});

/* ---- Excel (.xlsx) bulk import ---- */
const excelModal = document.getElementById('excelModal');
const excelFileInput = document.getElementById('excelFileInput');
let excelParsedRows = []; // array of arrays (raw sheet rows)
let excelHeaderGuess = { name:0, class:1, phone:2 };

document.getElementById('openExcelImport').addEventListener('click', ()=> excelFileInput.click());

excelFileInput.addEventListener('change', e=>{
  const file = e.target.files[0];
  if(!file) return;
  const reader = new FileReader();
  reader.onload = ev=>{
    try{
      const data = new Uint8Array(ev.target.result);
      const wb = XLSX.read(data, {type:'array'});
      const sheet = wb.Sheets[wb.SheetNames[0]];
      const rows = XLSX.utils.sheet_to_json(sheet, {header:1, defval:''});
      excelParsedRows = rows.filter(r => r.some(c => String(c).trim() !== ''));
      if(excelParsedRows.length === 0){ showToast('Faylda ma\'lumot topilmadi'); return; }
      guessColumns();
      openExcelModal(file.name);
    }catch(err){
      showToast('Faylni o\'qib bo\'lmadi. .xlsx yoki .xls formatida ekanini tekshiring.');
    }
    excelFileInput.value = '';
  };
  reader.readAsArrayBuffer(file);
});

function guessColumns(){
  const header = excelParsedRows[0].map(c=>String(c).toLowerCase());
  const findCol = (keywords) => header.findIndex(h => keywords.some(k=>h.includes(k)));
  const nameCol  = findCol(['fish','f.i.sh','ism','familiya','name']);
  const classCol = findCol(['sinf','klass','class']);
  const phoneCol = findCol(['tel','phone','raqam']);
  excelHeaderGuess = {
    name:  nameCol  >= 0 ? nameCol  : 0,
    class: classCol >= 0 ? classCol : 1,
    phone: phoneCol >= 0 ? phoneCol : 2,
    hasHeader: nameCol >= 0 || classCol >= 0 || phoneCol >= 0
  };
}

function openExcelModal(filename){
  document.getElementById('excelFileName').textContent = `Fayl: ${filename} — ${excelParsedRows.length} qator topildi`;
  const colCount = Math.max(...excelParsedRows.map(r=>r.length));
  const colOptions = (selected) => {
    let opts = '<option value="-1">— tanlanmagan —</option>';
    for(let i=0;i<colCount;i++){
      const sample = (excelParsedRows[0][i] ?? '');
      opts += `<option value="${i}" ${i===selected?'selected':''}>Ustun ${i+1} (masalan: "${escapeHtml(String(sample).slice(0,18))}")</option>`;
    }
    return opts;
  };
  document.getElementById('excelMap').innerHTML = `
    <div class="excel-map-row">
      <label>F.I.Sh (majburiy)</label>
      <select id="mapName">${colOptions(excelHeaderGuess.name)}</select>
    </div>
    <div class="excel-map-row">
      <label>Sinf</label>
      <select id="mapClass">${colOptions(excelHeaderGuess.class)}</select>
    </div>
    <div class="excel-map-row">
      <label>Telefon</label>
      <select id="mapPhone">${colOptions(excelHeaderGuess.phone)}</select>
    </div>
    <label style="display:flex;align-items:center;gap:8px;font-weight:600;font-size:13px;margin-top:4px;">
      <input type="checkbox" id="skipFirstRow" ${excelHeaderGuess.hasHeader?'checked':''}> Birinchi qator — sarlavha, uni o'tkazib yuborish
    </label>
  `;
  document.getElementById('excelInfo').textContent = '';
  excelModal.classList.add('open');
}
document.getElementById('cancelExcel').addEventListener('click', ()=> excelModal.classList.remove('open'));
excelModal.addEventListener('click', e=>{ if(e.target===excelModal) excelModal.classList.remove('open'); });

document.getElementById('confirmExcel').addEventListener('click', ()=>{
  const nameCol  = parseInt(document.getElementById('mapName').value,10);
  const classCol = parseInt(document.getElementById('mapClass').value,10);
  const phoneCol = parseInt(document.getElementById('mapPhone').value,10);
  const skipFirst = document.getElementById('skipFirstRow').checked;
  if(nameCol < 0){ showToast('F.I.Sh ustunini tanlang'); return; }

  let rows = excelParsedRows;
  if(skipFirst) rows = rows.slice(1);

  let added = 0;
  rows.forEach(r=>{
    const name = String(r[nameCol] ?? '').trim();
    if(!name) return;
    const klass = classCol >= 0 ? String(r[classCol] ?? '').trim() : '';
    const phone = phoneCol >= 0 ? String(r[phoneCol] ?? '').trim() : '';
    students.push({ id: nextId(), name, class: klass, phone });
    added++;
  });
  saveStudents(students);
  refreshClassFilters();
  renderStudents();
  excelModal.classList.remove('open');
  showToast(`${added} ta o'quvchi Excel fayldan bazaga qo'shildi ✓`);
});

/* ================================================================
   HISTORY PAGE
   ================================================================ */
function renderHistoryDateOptions(){
  const sel = document.getElementById('historyDateSelect');
  const dates = Object.keys(attendance).sort().reverse();
  sel.innerHTML = dates.length
    ? dates.map(d=>`<option value="${d}">${d}${nonWorkingReason(d)?' (dam kuni)':''}</option>`).join('')
    : '<option value="">Saqlangan kun yo\'q</option>';
  renderHistoryTable();
}
document.getElementById('historyDateSelect').addEventListener('change', renderHistoryTable);

function renderHistoryTable(){
  const date = document.getElementById('historyDateSelect').value;
  const body = document.getElementById('historyBody');
  body.innerHTML = '';
  const record = attendance[date];

  if(!date || !record){
    document.getElementById('historyEmpty').hidden = false;
    document.getElementById('historySummary').textContent = '';
    return;
  }
  document.getElementById('historyEmpty').hidden = true;

  let present=0, absent=0;
  students.forEach((s, idx)=>{
    const status = record[s.id];
    if(status === undefined) return;
    status === 'present' ? present++ : absent++;
    const tr = document.createElement('tr');
    tr.innerHTML = `
      <td class="row-index">${idx+1}</td>
      <td>${escapeHtml(s.name)}</td>
      <td>${escapeHtml(s.class||'—')}</td>
      <td><span class="badge ${status}">${status==='present'?'Keldi':'Kelmadi'}</span></td>`;
    body.appendChild(tr);
  });
  document.getElementById('historySummary').textContent = `Kelgan: ${present} · Kelmagan: ${absent} · Jami: ${present+absent}`;
}

document.getElementById('deleteHistoryDay').addEventListener('click', ()=>{
  const date = document.getElementById('historyDateSelect').value;
  if(!date){ showToast('Kun tanlanmagan'); return; }
  if(!confirm(`${date} kuni uchun yo'qlama o'chirilsinmi?`)) return;
  delete attendance[date];
  saveAttendanceAll(attendance);
  renderHistoryDateOptions();
  showToast('Yo\'qlama o\'chirildi');
});

/* ================================================================
   STATS PAGE — faqat ish kunlari (dam kun/bayramsiz) hisoblanadi
   ================================================================ */
function renderStats(){
  const dates = Object.keys(attendance).filter(isWorkingDay);
  const cardsWrap = document.getElementById('statCards');
  cardsWrap.innerHTML = `
    <div class="stat-card"><div class="num">${students.length}</div><div class="lbl">Jami o'quvchilar</div></div>
    <div class="stat-card"><div class="num">${dates.length}</div><div class="lbl">Qayd etilgan ish kunlari</div></div>
    <div class="stat-card"><div class="num">${holidays.length}</div><div class="lbl">Belgilangan bayram/kanikul</div></div>
  `;

  const body = document.getElementById('statsBody');
  body.innerHTML = '';
  students.forEach((s, idx)=>{
    let present=0, absent=0;
    dates.forEach(d=>{
      const st = attendance[d][s.id];
      if(st === 'present') present++;
      else if(st === 'absent') absent++;
    });
    const total = present+absent;
    const pct = total ? Math.round((present/total)*100) : 0;
    const tr = document.createElement('tr');
    tr.innerHTML = `
      <td class="row-index">${idx+1}</td>
      <td>${escapeHtml(s.name)}</td>
      <td>${escapeHtml(s.class||'—')}</td>
      <td>${present}</td>
      <td>${absent}</td>
      <td>${total ? pct+'%' : '—'}</td>`;
    body.appendChild(tr);
  });
}

/* ================================================================
   CALENDAR / SETTINGS PAGE
   ================================================================ */
function renderCalendarPage(){
  const picker = document.getElementById('weekdayPicker');
  picker.innerHTML = '';
  for(let i=0;i<7;i++){
    const off = weekOff.includes(i);
    const chip = document.createElement('label');
    chip.className = 'weekday-chip' + (off ? ' off' : '');
    chip.innerHTML = `<input type="checkbox" data-day="${i}" ${off?'checked':''}> ${WEEKDAY_NAMES[i]}`;
    picker.appendChild(chip);
  }
  renderHolidaysTable();
}

document.getElementById('weekdayPicker').addEventListener('change', e=>{
  const chk = e.target;
  if(chk.tagName !== 'INPUT') return;
  const day = parseInt(chk.dataset.day,10);
  if(chk.checked){ if(!weekOff.includes(day)) weekOff.push(day); }
  else { weekOff = weekOff.filter(d=>d!==day); }
  saveWeekOff(weekOff);
  renderCalendarPage();
  showToast('Haftalik dam kunlar yangilandi');
});

function renderHolidaysTable(){
  const body = document.getElementById('holidaysBody');
  body.innerHTML = '';
  const sorted = [...holidays].sort((a,b)=>a.start.localeCompare(b.start));
  sorted.forEach(h=>{
    const tr = document.createElement('tr');
    const rangeText = h.start === h.end ? h.start : `${h.start} — ${h.end}`;
    tr.innerHTML = `
      <td>${rangeText}</td>
      <td>${escapeHtml(h.name)}</td>
      <td class="action-col"><button class="btn danger small del-hol" data-id="${h.id}">O'chirish</button></td>`;
    body.appendChild(tr);
  });
  document.getElementById('holEmpty').hidden = sorted.length !== 0;
}

document.getElementById('addHoliday').addEventListener('click', ()=>{
  const start = document.getElementById('holStart').value;
  const end = document.getElementById('holEnd').value || start;
  const name = document.getElementById('holName').value.trim();
  if(!start){ showToast('Boshlanish sanasini tanlang'); return; }
  if(!name){ showToast('Nomini kiriting'); return; }
  if(end < start){ showToast('Tugash sanasi boshlanishdan oldin bo\'lishi mumkin emas'); return; }
  holidays.push({ id: 'h'+Date.now(), start, end, name });
  saveHolidays(holidays);
  document.getElementById('holStart').value = '';
  document.getElementById('holEnd').value = '';
  document.getElementById('holName').value = '';
  renderHolidaysTable();
  showToast('Bayram/kanikul qo\'shildi ✓');
});

document.getElementById('holidaysBody').addEventListener('click', e=>{
  const btn = e.target.closest('.del-hol');
  if(!btn) return;
  holidays = holidays.filter(h=>h.id !== btn.dataset.id);
  saveHolidays(holidays);
  renderHolidaysTable();
  showToast('O\'chirildi');
});

/* ================================================================
   INIT
   ================================================================ */
refreshClassFilters();
renderAttendance();
renderStudents();
updateSidebarCount();
