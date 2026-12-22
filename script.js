const STORAGE_KEY = 'class-todo-items-v1';
const byId = id => document.getElementById(id);
const input = byId('todo-input');
const days = byId('days');
const list = byId('todo-list');
const archive = byId('archive');
archive.ontoggle = () => {
  if (archive.open) animateChange(byId('completed-list'), [
    { transform: 'translateY(-10px)', opacity: .4 }, { transform: 'none', opacity: 1 }
  ]);
};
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
  const changedMonth = date.getMonth() !== selected.getMonth() || date.getFullYear() !== selected.getFullYear();
  const direction = date < selected ? -1 : 1;
  selected = date;
  showAll = false;
  render();
  if (changedMonth) {
    animateChange(days, [
      { transform: 'translateX(' + direction * 22 + 'px)', opacity: .35 },
      { transform: 'none', opacity: 1 }
    ]);
  }
  pulse(days.children[selected.getDate() - 1]);
  revealTasks(direction);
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
  revealTasks();
};

let noticeTimer;
function notifyAdded() {
  const notice = byId('notice');
  clearTimeout(noticeTimer);
  notice.textContent = '✓ ' + (selected.getMonth() + 1) + '月' + selected.getDate() + '日に追加しました';
  notice.getAnimations().forEach(animation => {
    animation.currentTime = 0;
    animation.play();
  });
  noticeTimer = setTimeout(() => notice.textContent = '', 1500);
}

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
    if (matchMedia('(max-width: 820px)').matches) input.blur();
    else input.focus();
    notifyAdded();
    pulse(days.children[selected.getDate() - 1]);
    animateChange(list.lastElementChild, [
      { opacity: 0, transform: 'translateY(-14px)', backgroundColor: '#874411' },
      { opacity: 1, transform: 'none', backgroundColor: 'transparent' }
    ], 380);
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
    if (completed) {
      archive.open = false;
      const nextRow = list.children[index];
      const focus = nextRow?.querySelector('input') || byId('archive-title');
      focus.focus({ preventScroll: true });
      if (!reducedMotion.matches) {
        // 完了状態は保存済み。元の行だけを演出の間、同じ位置に残す。
        row.inert = true;
        row.classList.add('burning');
        list.insertBefore(row, nextRow || null);
        explode(row);
      }
    } else {
      const restored = Array.from(list.children).find(item => item.dataset.id === todo.id);
      restored.querySelector('input').focus({ preventScroll: true });
      animateChange(restored, [
        { transform: 'translateX(-10px)', opacity: .55 },
        { transform: 'none', opacity: 1 }
      ]);
    }
  };
  const remove = row.querySelector('.delete');
  remove.setAttribute('aria-label', todo.text + 'を削除');
  remove.onclick = () => {
    if (confirm('「' + todo.text + '」を削除しますか？')) {
      const box = row.getBoundingClientRect();
      if (!save(todos.filter(item => item !== todo))) return;
      if (!reducedMotion.matches) {
        // 削除処理は先に確定し、表示だけを短く残す。
        row.inert = true;
        Object.assign(row.style, {
          position: 'fixed', top: box.top + 'px', left: box.left + 'px',
          margin: 0, width: box.width + 'px', pointerEvents: 'none'
        });
        document.body.append(row);
        const exit = row.animate([
          { opacity: 1 }, { opacity: 0, transform: 'translateX(16px) scale(.92)' }
        ], 220);
        exit.onfinish = exit.oncancel = () => row.remove();
      }
      revealTasks();
    }
  };
  row.dataset.id = todo.id;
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
  const finished = visible.filter(todo => todo.completed);
  const pending = visible.filter(todo => !todo.completed);
  const complete = finished.length;
  byId('count').textContent = '残り ' + (visible.length - complete) + ' 件';
  byId('done').textContent = complete + ' / ' + visible.length + ' 完了';
  byId('meter').style.width = (visible.length ? complete / visible.length * 100 : 0) + '%';
  list.replaceChildren(...pending.map(taskRow));
  byId('completed-list').replaceChildren(...finished.map(taskRow));
  archive.hidden = complete === 0;
  if (archive.hidden) archive.open = false;
  byId('archive-title').textContent = '完了済み（' + complete + '件）';
  byId('empty-message').hidden = pending.length > 0;
  byId('empty-message').querySelector('p').textContent = complete ? 'すべての課題が完了しました！' : '課題はありません';
}
