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

async function showContributors() {
  const box = document.querySelector('#people');
  const more = document.querySelector('.credits button');
  const feed = 'https://tokens4humanity.com/api/contributors';
  const response = await fetch(feed, {credentials: 'omit', signal: AbortSignal.timeout(8000)});
  if (!response.ok) return;
  const {contributors} = await response.json();
  if (!Array.isArray(contributors) || !contributors.length) return;
  const rows = [];
  for (const person of contributors) {
    const {id, login, name, repo, sha, summary} = person;
    if (!Number.isSafeInteger(id) || !/^[a-z0-9-]+$/i.test(login) ||
        !/^[a-z0-9_.-]+$/i.test(repo) || !/^[a-f0-9]{40}$/.test(sha)) continue;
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
    const link = document.createElement('a');
    link.href = 'https://github.com/Tokens4Humanity/' + repo + '/commit/' + sha;
    link.textContent = repo === 'project-giza' ? 'Project Giza' : repo === 'geowatch' ? 'Geowatch' : repo;
    link.title = 'View the commit by @' + login;
    link.setAttribute('aria-label',link.textContent + ' commit by @' + login);
    link.className = 'credit-project';
    const note = document.createElement('p');
    note.textContent = summary;
    details.append(profile, ' · ', link, note);
    row.append(avatar, details);
    row.hidden = rows.length >= 4;
    rows.push(row);
  }
  if (!rows.length) return;
  box.replaceChildren(...rows);
  document.querySelector('.credit-fallback').hidden = true;
  more.hidden = rows.length <= 4;
  more.addEventListener('click', () => {
    const expand = more.getAttribute('aria-expanded') === 'false';
    rows.slice(4).forEach(row => row.hidden = !expand);
    more.setAttribute('aria-expanded', String(expand));
    more.textContent = expand ? 'Show fewer contributors' : 'Show all contributors';
    if (!expand) document.getElementById('contributors').scrollIntoView();
    highlight();
  });
  highlight();
}
showContributors().catch(() => { /* Keep links to the repository credit files. */ });
