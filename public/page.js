const links = [...document.querySelectorAll('.contents a')];
const sections = links.map(a => document.querySelector(a.hash));
function highlight() {
  const atEnd = window.scrollY + window.innerHeight >= document.documentElement.scrollHeight - 3;
  const active = atEnd ? sections.length - 1 : Math.max(0, sections.findLastIndex(section => section.getBoundingClientRect().top <= 115));
  links.forEach((link, index) => {
    if (index === active) link.setAttribute('aria-current', 'location');
    else link.removeAttribute('aria-current');
  });
}
addEventListener('scroll', highlight, {passive: true});
addEventListener('resize', highlight);
addEventListener('load', highlight);
highlight();

function watchContributors() {
  const box = document.querySelector('#people');
  const faces = document.querySelector('.github-faces');
  const feed = location.protocol === 'https:' ? '/api/contributors' : 'https://tokens4humanity.com/api/contributors';
  const fallback = document.querySelector('.credit-fallback');
  let loading = false;
  let previous;
  const controls = document.querySelector('.credit-controls');
  const [back, next] = controls.querySelectorAll('button');
  const status = controls.querySelector('[role=status]');
  const size = 4;
  const ranking = document.querySelector('#leaderboard');
  const toggle = document.querySelector('[aria-controls="leaderboard"]');
  toggle.addEventListener('click', () => {
    ranking.hidden = !ranking.hidden;
    toggle.setAttribute('aria-expanded', String(!ranking.hidden));
  });
  let index = 0;

  function select(current) {
    index = current;
    back.setAttribute('aria-disabled', String(index === 0));
    next.setAttribute('aria-disabled', String(index === box.childElementCount - 1));
    for (const list of box.children) list.inert = list !== box.children[index];
    status.textContent = box.children[index].getAttribute('aria-label');
  }
  function move(delta) {
    const target = box.children[index + delta];
    if (target) box.scrollTo({left:target.offsetLeft - box.firstElementChild.offsetLeft});
  }
  back.addEventListener('click', () => move(-1));
  next.addEventListener('click', () => move(1));
  document.querySelector('#contributors').addEventListener('keydown', event => {
    if (event.altKey || event.ctrlKey || event.metaKey || !['ArrowRight','ArrowLeft'].includes(event.key)) return;
    if (faces.contains(event.target)) {
      event.preventDefault();
      const neighbor = event.key === 'ArrowRight' ? event.target.nextElementSibling : event.target.previousElementSibling;
      neighbor?.focus();
      return;
    }
    event.preventDefault();
    if (box.contains(document.activeElement)) box.focus({preventScroll:true});
    move(event.key === 'ArrowRight' ? 1 : -1);
  });
  // Keep the controls and accessible list in sync with native swipes.
  box.addEventListener('scroll', () => {
    if (box.childElementCount < 2) return;
    const step = box.children[1].offsetLeft - box.children[0].offsetLeft;
    const current = Math.round(box.scrollLeft / step);
    if (current !== index && box.children[current]) select(current);
  }, {passive:true});

  async function refresh() {
    if (document.hidden || loading) return;
    loading = true;
    try {
      const response = await fetch(feed, {credentials: 'omit', signal: AbortSignal.timeout(8000)});
      if (!response.ok) return;
      const {contributors, avatars = []} = await response.json();
      if (!Array.isArray(contributors) || !Array.isArray(avatars)) return;
      const signature = JSON.stringify([contributors, avatars]);
      if (signature === previous) return;
      const rows = renderRows(contributors);
      if (contributors.length && !rows.length) return;
      previous = signature;
      const focused = faces.contains(document.activeElement) && document.activeElement.href;
      faces.replaceChildren(...renderFaces(avatars));
      faces.hidden = !faces.childElementCount;
      if (focused) [...faces.children].find(a => a.href === focused)?.focus();
      if (box.contains(document.activeElement)) box.focus({preventScroll:true});
      box.replaceChildren();
      fallback.hidden = rows.length > 0;
      toggle.hidden = !rows.length;
      ranking.querySelector('tbody').replaceChildren(...renderRanking(rows));
      if (!rows.length) {
        ranking.hidden = true;
        toggle.setAttribute('aria-expanded','false');
      }
      // Never displace an active pin, even in a week with five or more.
      const firstSize = Math.max(size, rows.filter(row => row.pinned).length);
      controls.hidden = rows.length <= firstSize;
      box.tabIndex = rows.length > firstSize ? 0 : -1;
      if (!rows.length) {
        index = 0;
        status.textContent = '';
        return;
      }
      for (let start = 0; start < rows.length;) {
        const end = Math.min(rows.length, start + (start ? size : firstSize));
        const list = document.createElement('ul');
        list.setAttribute('aria-label', 'Contributors ' + (start + 1) + ' to ' + end + ' of ' + rows.length);
        list.append(...rows.slice(start, end).map(row => row.element));
        start = end;
        box.append(list);
      }
      select(Math.min(index, box.childElementCount - 1));
      box.scrollTo({left:box.children[index].offsetLeft - box.firstElementChild.offsetLeft, behavior:'instant'});
      highlight();
    } catch { /* Keep the last good list or repository links. */ }
    finally { loading = false; }
  }
  refresh();
  setInterval(refresh, 60000);
  document.addEventListener('visibilitychange', refresh);
}

const projectNames = new Map(Array.from(document.querySelectorAll('#projects h3 a'),
  link => [link.href, link.textContent]));

function renderFaces(avatars) {
  const links = [];
  for (const {id, login} of avatars) {
    if (!Number.isSafeInteger(id) || id < 1 || !/^[a-z0-9-]+$/i.test(login)) continue;
    const link = document.createElement('a');
    link.href = 'https://github.com/' + login;
    link.title = '@' + login + ' on GitHub';
    const image = document.createElement('img');
    image.alt = link.title;
    image.referrerPolicy = 'no-referrer';
    image.src = 'https://avatars.githubusercontent.com/u/' + id + '?s=96';
    image.addEventListener('error', () => link.remove());
    link.append(image);
    links.push(link);
  }
  return links;
}

function renderRanking(rows) {
  let rank;
  return [...rows].sort((a,b) => b.merged - a.merged).map(({profile,merged},index,sorted) => {
    if (!index || merged !== sorted[index - 1].merged) rank = index + 1;
    const row = document.createElement('tr');
    row.insertCell().textContent = rank;
    row.insertCell().append(profile.cloneNode(true));
    row.insertCell().textContent = merged;
    return row;
  });
}

function renderRows(contributors) {
  const rows = [];
  for (const person of contributors) {
    const {id, login, name, repo, pr, date, summary} = person;
    if (!Number.isSafeInteger(id) || !/^[a-z0-9-]+$/i.test(login) ||
        !/^[a-z0-9_.-]+$/i.test(repo) || !Number.isSafeInteger(pr) || pr < 1) continue;
    const row = document.createElement('li');
    const avatar = document.createElement('img');
    avatar.alt = '';
    avatar.referrerPolicy = 'no-referrer';
    avatar.loading = 'lazy';
    avatar.src = 'https://avatars.githubusercontent.com/u/' + id + '?s=96';
    avatar.addEventListener('error', () => avatar.hidden = true);
    const details = document.createElement('div');
    const profile = document.createElement('a');
    profile.href = 'https://github.com/' + login;
    profile.className = 'person';
    profile.title = '@' + login + ' on GitHub';
    profile.textContent = name || '@' + login;
    const mergedCount = Number.isSafeInteger(person.merged) ? person.merged : 1;
    if (mergedCount >= 10) {
      const badge = document.createElement('span');
      badge.className = 'pr-badge';
      badge.setAttribute('role','img');
      badge.setAttribute('aria-label','10 merged pull requests milestone');
      badge.title = '10 merged pull requests milestone';
      badge.textContent = '★ 10';
      profile.append(badge);
    }
    const link = document.createElement('a');
    const projectUrl = 'https://github.com/Tokens4Humanity/' + repo;
    link.href = projectUrl + '/pull/' + pr;
    link.textContent = projectNames.get(projectUrl) || repo;
    const merged = new Date(date).toLocaleDateString('en', {dateStyle:'medium',timeZone:'UTC'});
    link.title = 'Pull request #' + pr + ' by @' + login + ', merged ' + merged;
    link.setAttribute('aria-label',link.textContent + ' ' + link.title);
    link.className = 'credit-project';
    const note = document.createElement('p');
    note.textContent = summary;
    details.append(profile, ' · ', link, note);
    row.append(avatar, details);
    rows.push({element:row, profile, merged:mergedCount, pinned:person.pinned === true});
  }
  return rows;
}
watchContributors();

function setupProjects() {
  const section = document.querySelector('#projects');
  const list = section.querySelector('.projects-list');
  const cards = [...list.children];
  const controls = section.querySelector('.project-controls');
  const [back, next] = controls.querySelectorAll('button');
  const status = controls.querySelector('[role=status]');
  if (cards.length < 3) return;
  list.classList.add('carousel');
  section.setAttribute('aria-roledescription', 'carousel');

  // Native snapping keeps touch and trackpad gestures in sync with the arrows.
  const columns = cards.filter((_, i) => i % 2 === 0);
  let index = 0, visible = 0, step = 0;
  function select(column) {
    index = column;
    const shown = cards.slice(index * 2, (index + visible) * 2);
    back.setAttribute('aria-disabled', String(index === 0));
    next.setAttribute('aria-disabled', String(index + visible >= columns.length));
    for (const card of cards) card.inert = !shown.includes(card);
    status.textContent = 'Showing ' + shown.map(card => card.querySelector('h3').textContent).join(', ');
  }
  function move(delta) {
    const target = index + delta;
    if (target < 0 || target + visible > columns.length) return;
    if (list.contains(document.activeElement)) (delta > 0 ? next : back).focus({preventScroll:true});
    list.scrollTo({left:step * target});
  }
  function layout() {
    step = columns[1].offsetLeft - columns[0].offsetLeft;
    visible = columns.length - Math.round((list.scrollWidth - list.clientWidth) / step);
    controls.hidden = visible >= columns.length;
    list.classList.toggle('has-preview', !controls.hidden);
    select(Math.min(index, columns.length - visible));
    list.scrollTo({left:index * step, behavior:'instant'});
  }
  function revealHash() {
    const card = cards.findIndex(item => '#' + item.id === location.hash);
    if (card < 0) return;
    select(Math.min(Math.floor(card / 2), columns.length - visible));
    list.scrollTo({left:index * step, behavior:'instant'});
  }
  back.addEventListener('click', () => move(-1));
  next.addEventListener('click', () => move(1));
  list.addEventListener('click', event => {
    // The faded cards are inert until they slide into view.
    const preview = columns[index + visible];
    if (preview && event.target === list && event.clientX >= preview.getBoundingClientRect().left) move(1);
  });
  section.addEventListener('keydown', event => {
    if (event.altKey || event.ctrlKey || event.metaKey || !['ArrowRight','ArrowLeft'].includes(event.key)) return;
    event.preventDefault();
    move(event.key === 'ArrowRight' ? 1 : -1);
  });
  list.addEventListener('scroll', () => {
    const current = Math.max(0, Math.min(columns.length - visible, Math.round(list.scrollLeft / step)));
    if (current !== index) select(current);
  }, {passive:true});
  layout();
  revealHash();
  new ResizeObserver(layout).observe(list);
  addEventListener('hashchange', revealHash);
}
setupProjects();
