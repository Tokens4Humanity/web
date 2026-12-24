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
