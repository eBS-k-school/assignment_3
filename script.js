const STORAGE_KEY = 'class-todo-items-v1';
const byId = id => document.getElementById(id);
const input = byId('todo-input');
const days = byId('days');
const list = byId('todo-list');
const weekdays = '日月火水木金土';

let selected = new Date();
let todos = loadTodos();
// 旧版の課題は日付未設定。初回から見つけられるよう一覧を開く。
let showAll = todos.some(todo => !todo.date);
render();

function loadTodos() {
  try {
    const data = JSON.parse(localStorage.getItem(STORAGE_KEY) || '[]');
    if (!Array.isArray(data)) throw new Error();
    return data;
  } catch {
    warn('保存内容を読み込めません。再読み込みしてください。');
    return [];
  }
}

function warn(message) {
  byId('warning').hidden = false;
  byId('warning').textContent = message;
}

function save(next) {
  if (!byId('warning').hidden) return false;
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  } catch {
    warn('保存できません。ブラウザの保存設定と空き容量を確認し、再読み込みしてください。');
    return false;
  }
  todos = next;
  render();
  return true;
}

// UTCへの変換で日付がずれないよう、端末の年月日を使う。
function dateKey(date) {
  const two = n => String(n).padStart(2, '0');
  return [date.getFullYear(), two(date.getMonth() + 1), two(date.getDate())].join('-');
}

function selectDay(date) {
  selected = date;
  showAll = false;
  render();
}

function moveMonth(step) {
  const year = selected.getFullYear();
  const month = selected.getMonth() + step;
  const last = new Date(year, month + 1, 0).getDate();
  selectDay(new Date(year, month, Math.min(selected.getDate(), last)));
}

byId('prev').onclick = () => moveMonth(-1);
byId('next').onclick = () => moveMonth(1);
byId('today').onclick = () => selectDay(new Date());
byId('all').onclick = () => {
  showAll = !showAll;
  render();
};

input.oninput = () => input.setCustomValidity('');
byId('todo-form').onsubmit = event => {
  event.preventDefault();
  const text = input.value.trim();
  if (!text) {
    input.setCustomValidity('課題を入力してください。');
    input.reportValidity();
    return;
  }
  const todo = { id: crypto.randomUUID(), text, date: dateKey(selected), completed: false };
  if (save([...todos, todo])) {
    input.value = '';
    input.focus();
  }
};

function renderCalendar() {
  const year = selected.getFullYear();
  const month = selected.getMonth();
  const today = dateKey(new Date());
  const first = new Date(year, month, 1).getDay();
  const last = new Date(year, month + 1, 0).getDate();
  byId('month').textContent = year + '年 ' + (month + 1) + '月';
  days.replaceChildren();
  for (let n = 1; n <= last; n++) {
    const date = new Date(year, month, n);
    const key = dateKey(date);
    const tasks = todos.filter(todo => todo.date === key);
    const remaining = tasks.filter(todo => !todo.completed).length;
    const day = document.createElement('button');
    if (n === 1) day.style.gridColumnStart = first + 1;
    day.textContent = n;
    day.setAttribute('aria-pressed', n === selected.getDate());
    if (key === today) day.setAttribute('aria-current', 'date');
    if (tasks.length) day.className = remaining ? 'pending' : 'finished';
    day.setAttribute('aria-label', key + ' ' + weekdays[date.getDay()] + '曜日 課題' +
      tasks.length + '件 残り' + remaining + '件');
    day.onclick = () => {
      selectDay(date);
      days.children[n - 1].focus({ preventScroll: true });
    };
    days.append(day);
  }
}

function taskRow(todo, index) {
  const row = byId('row').content.firstElementChild.cloneNode(true);
  const check = row.querySelector('input');
  check.checked = todo.completed;
  row.querySelector('.text').textContent = todo.text;
  if (showAll) row.querySelector('.due').textContent = todo.date?.replaceAll('-', '/') || '日付未設定';
  check.onchange = () => {
    const completed = check.checked;
    const next = todos.map(item => item === todo ? { ...item, completed } : item);
    if (!save(next)) {
      check.checked = !completed;
      return;
    }
    const current = list.children[index];
    current.querySelector('input').focus({ preventScroll: true });
    if (completed) explode(current);
  };
  const remove = row.querySelector('.delete');
  remove.setAttribute('aria-label', todo.text + 'を削除');
  remove.onclick = () => {
    if (confirm('「' + todo.text + '」を削除しますか？')) {
      save(todos.filter(item => item !== todo));
    }
  };
  return row;
}

function render() {
  renderCalendar();
  const date = (selected.getMonth() + 1) + '月' + selected.getDate() + '日';
  byId('date-title').textContent = showAll ? 'すべての課題' : date + '（' + weekdays[selected.getDay()] + '）';
  byId('all').textContent = showAll ? '選択日に戻る' : 'すべて表示';
  byId('all').setAttribute('aria-pressed', showAll);
  input.placeholder = date + 'の課題を入力';
  input.setAttribute('aria-label', input.placeholder);

  const visible = showAll ? todos : todos.filter(todo => todo.date === dateKey(selected));
  const complete = visible.filter(todo => todo.completed).length;
  byId('count').textContent = '残り ' + (visible.length - complete) + ' 件';
  byId('done').textContent = complete + ' / ' + visible.length + ' 完了';
  byId('meter').style.width = (visible.length ? complete / visible.length * 100 : 0) + '%';
  list.replaceChildren(...visible.map(taskRow));
  byId('empty-message').hidden = visible.length > 0;
}

function explode(row) {
  const boom = byId('boom');
  const box = row.getBoundingClientRect();
  boom.style.left = box.left + box.width / 2 + 'px';
  boom.style.top = Math.max(75, Math.min(innerHeight - 75, box.top + box.height / 2)) + 'px';
  boom.getAnimations().forEach(animation => animation.cancel());
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  boom.animate([
    { transform: 'scale(.15) rotate(-18deg)', opacity: 0 },
    { transform: 'scale(1.1) rotate(-7deg)', opacity: 1, offset: .19 },
    { transform: 'scale(1) rotate(-9deg)', opacity: 1, offset: .63 },
    { transform: 'scale(1.18) rotate(-7deg)', opacity: 0 }
  ], { duration: 740, easing: 'ease-out' });
}
