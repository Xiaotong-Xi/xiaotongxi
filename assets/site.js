/* Shared site renderer. Content lives in data.js; appearance lives in site.css. */
(() => {
  'use strict';
  let data = window.SITE_DATA;
  const page = document.body.dataset.page;
  const $ = selector => document.querySelector(selector);
  const $$ = selector => [...document.querySelectorAll(selector)];
  const escape = value => String(value ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const safeURL = value => {
    const url = String(value || '').trim();
    return /^(https?:\/\/|mailto:|data:image\/(?:png|jpeg|webp|gif);base64,)/i.test(url) || /^(?![a-z]+:|\/\/|#)[a-z0-9_.\/-]+$/i.test(url) ? url : '';
  };
  const translations = {
    en: {home:'Home', publications:'Publications', communications:'Communications', supervision:'Supervision', teaching:'Teaching', menu:'Menu', skip:'Skip to content', education:'Education background', cv:'Check my full CV', contact:'Email', previous:'Previous', next:'Next', pause:'Pause', play:'Play', close:'Close', all:'All', journal:'Journal articles', proceeding:'Conference proceedings', chapter:'Book chapters', search:'Search title, author, or keyword', allYears:'All years', year:'Filter by year', online:'Online first', learn:'Learn more', event:'Conference website', noResults:'No matching records. Try a different keyword or filter.', forthcoming:'Forthcoming', tba:'TBA', invited:'Invited talks', oral:'Oral presentations', poster:'Poster presentations', presenter:'The asterisk denotes the presenting author.', ongoing:'In preparation', completed:'Completed', 'ma-linguistics':'MA Thesis in Foreign Languages and Applied Linguistics', 'ma-translation':'MA Thesis in Translation and Interpreting', ba:'BA Thesis in English Language and Literature', sdufe:'Teaching at SDUFE', upf:'Teaching at UPF', updated:'Last update on', records:'records', record:'record', languages:'Language', group:'Filter by category', viewPhoto:'View full photograph'},
  };
  // English-only for now; ignore language preferences saved by previous versions.
  const lang = 'en';
  const t = key => translations[lang]?.[key] || translations.en[key] || key;
  const state = {filter:'all', query:'', year:'all'};
  const routes = {home:'index.html', publications:'Publications.html', communications:'Communications.html', supervision:'Supervision.html', teaching:'Teaching.html'};
  const citation = value => escape(value).replace(/Xi, X\./g, '<strong>Xi, X.</strong>');
  const link = (url, label, cls = '') => safeURL(url) ? `<a class="${cls}" href="${escape(safeURL(url))}" target="_blank" rel="noopener noreferrer">${escape(label)}</a>` : '';
  let timer, photoIndex = 0;
  let paused = matchMedia('(prefers-reduced-motion: reduce)').matches;
  let hovering = false;
  let visiblePhotoIndex = -1, photoChanging = false, carouselEpoch = 0;
  const decodedPhotos = new Map();

  function renderChrome() {
    document.documentElement.lang = lang === 'zh' ? 'zh-CN' : lang;
    if (/^#[0-9a-f]{6}$/i.test(data.settings.accentColor)) document.documentElement.style.setProperty('--accent', data.settings.accentColor);
    document.title = `${t(page)} · ${data.settings.name}`;
    $('#site-header').innerHTML = `<div class="container header-inner"><button class="menu-button" aria-expanded="false" aria-controls="site-nav">${t('menu')}</button><nav class="site-nav" id="site-nav" aria-label="${t('menu')}">${Object.entries(routes).map(([key,url]) => `<a href="${url}" ${key === page ? 'aria-current="page"' : ''}>${t(key)}</a>`).join('')}</nav></div>`;
    $('#nameplate').innerHTML = `<a href="index.html" aria-label="${escape(data.settings.name)} home">${escape(data.settings.name)}</a>`;
    $('#nameplate').innerHTML = '<h1>' + $('#nameplate').innerHTML + '</h1>';
    $('#site-footer').innerHTML = `<div class="container footer-inner"><span>© ${new Date().getFullYear()} ${escape(data.settings.name)}</span><div class="footer-links">${data.links.map(x => link(x.url, x.label)).join('')}</div><span>${escape(data.settings.chineseName)}</span></div>`;
    $('.skip-link').textContent = t('skip');
    $('.menu-button').addEventListener('click', e => {
      const opened = $('#site-nav').classList.toggle('open');
      e.currentTarget.setAttribute('aria-expanded', opened);
    });

  }

  function renderHome() {
    carouselEpoch++;
    visiblePhotoIndex = -1;
    photoChanging = false;
    const bio = lang === 'zh' && data.profile.biographyZh?.length ? data.profile.biographyZh : data.profile.biography;
    $('#content').innerHTML = `<div class="home-grid"><section class="home-carousel" aria-label="${lang === 'zh' ? '个人照片轮播' : 'Photograph carousel'}"><div class="portrait-frame"><img class="portrait" id="portrait" alt="" width="640" height="800" tabindex="0" role="button" aria-label="${t('viewPhoto')}"><img class="portrait portrait-outgoing" id="portrait-outgoing" alt="" aria-hidden="true"></div><div class="photo-controls"><button data-photo="previous">${t('previous')}</button><span class="photo-number" aria-live="off"></span><button data-photo="pause"></button><button data-photo="next">${t('next')}</button></div><p class="photo-caption"></p></section><div><div class="biography">${bio.map(p => `<p>${escape(p)}</p>`).join('')}</div><section class="education"><h2>${t('education')}</h2>${data.education.map(e => `<article class="education-entry"><time>${escape(e.years)}</time><div><h3>${escape(lang === 'zh' && e.degreeZh ? e.degreeZh : e.degree)}</h3><p>${escape(lang === 'zh' && e.institutionZh ? e.institutionZh : e.institution)}</p></div></article>`).join('')}</section><div class="home-links">${link(data.settings.cv,t('cv'))}${data.settings.email ? link('mailto:' + data.settings.email,t('contact')) : ''}</div>${data.settings.lastUpdated ? `<p class="updated">${t('updated')} ${escape(data.settings.lastUpdated)}</p>` : ''}</div></div><dialog class="photo-dialog"><button class="dialog-close">${t('close')}</button><img alt=""><p class="dialog-caption"></p></dialog>`;
    updatePhoto();
    $$('[data-photo]').forEach(button => button.addEventListener('click', () => {
      if (button.dataset.photo === 'pause') paused = !paused;
      else photoIndex = (photoIndex + (button.dataset.photo === 'next' ? 1 : -1) + data.photos.length) % data.photos.length;
      updatePhoto(); restartCarousel();
    }));
    const frame = $('.home-carousel');
    frame.addEventListener('mouseenter', () => { hovering = true; restartCarousel(); });
    frame.addEventListener('mouseleave', () => { hovering = false; restartCarousel(); });
    frame.addEventListener('focusin', () => { hovering = true; restartCarousel(); });
    frame.addEventListener('focusout', () => { hovering = false; restartCarousel(); });
    const openPhoto = () => {
      if (!data.photos.length) return;
      const photo = data.photos[Math.max(0, visiblePhotoIndex)], dialog = $('.photo-dialog');
      dialog.querySelector('img').src = safeURL(photo.image);
      dialog.querySelector('img').alt = photo.alt || photo.caption;
      dialog.querySelector('p').textContent = photo.caption;
      clearInterval(timer);
      dialog.showModal();
    };
    $('#portrait').addEventListener('click', openPhoto);
    $('#portrait').addEventListener('keydown', event => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); openPhoto(); } });
    $('.dialog-close').addEventListener('click', () => $('.photo-dialog').close());
    $('.photo-dialog').addEventListener('close', restartCarousel);
  }

  // Decode off-screen before revealing a photo; rejected images never replace the visible one.
  function preparePhoto(photo) {
    const url = safeURL(photo.image);
    if (!decodedPhotos.has(url)) {
      const promise = new Promise((resolve, reject) => {
        const image = new Image();
        image.decoding = 'async';
        image.onload = async () => {
          if (image.decode) await image.decode().catch(() => {});
          resolve(image);
        };
        image.onerror = () => reject(new Error('Photo could not be loaded'));
        image.src = url;
      }).catch(error => { decodedPhotos.delete(url); throw error; });
      decodedPhotos.set(url, promise);
    }
    return decodedPhotos.get(url);
  }

  async function updatePhoto() {
    if (page !== 'home' || !$('#portrait')) return;
    if (!data.photos.length) { $('.home-carousel').hidden = true; return; }
    photoIndex = (photoIndex + data.photos.length) % data.photos.length;
    $('[data-photo="pause"]').textContent = t(paused ? 'play' : 'pause');
    $('.photo-controls').hidden = data.photos.length < 2;
    if (photoChanging || visiblePhotoIndex === photoIndex) return;

    // Serialize transitions and coalesce rapid clicks instead of flashing intermediate photos.
    photoChanging = true;
    const target = photoIndex, epoch = carouselEpoch;
    const image = $('#portrait'), outgoing = $('#portrait-outgoing');
    const previousSource = image.getAttribute('src');
    try {
      const photo = data.photos[target];
      const ready = await preparePhoto(photo);
      if (epoch !== carouselEpoch) return;
      if (visiblePhotoIndex >= 0) {
        outgoing.style.transition = 'none';
        outgoing.src = image.currentSrc || image.src;
        outgoing.style.objectPosition = image.style.objectPosition;
        outgoing.style.opacity = '1';
      }
      image.src = ready.src;
      image.style.objectPosition = /^[\d.%\s]+$/.test(photo.position) ? photo.position : '50% 50%';
      if (image.decode) await image.decode().catch(() => {});
      if (epoch !== carouselEpoch) return;
      image.alt = photo.alt || photo.caption;
      $('.photo-caption').textContent = photo.caption;
      $('.photo-number').textContent = `${target + 1} / ${data.photos.length}`;
      const needsFade = visiblePhotoIndex >= 0 && !matchMedia('(prefers-reduced-motion: reduce)').matches;
      visiblePhotoIndex = target;
      // Preload neighboring photos in both directions without downloading the entire gallery.
      for (const step of [-1, 1]) {
        const neighbor = data.photos[(target + step + data.photos.length) % data.photos.length];
        preparePhoto(neighbor).catch(() => {});
      }
      if (needsFade) {
        // Keep the old image fully opaque until both layers have decoded, then crossfade.
        void outgoing.offsetWidth;
        outgoing.style.transition = '';
        await new Promise(resolve => {
          let fallback;
          const finish = () => {
            clearTimeout(fallback);
            outgoing.removeEventListener('transitionend', finish);
            resolve();
          };
          outgoing.addEventListener('transitionend', finish);
          fallback = setTimeout(finish, 1050);
          requestAnimationFrame(() => { outgoing.style.opacity = '0'; });
        });
      } else outgoing.style.opacity = '0';
    } catch (_) {
      // Retain the last good image if a new file is missing or still unavailable.
      if (previousSource) image.src = previousSource;
      outgoing.style.opacity = '0';
    } finally {
      if (epoch === carouselEpoch) {
        photoChanging = false;
        if (photoIndex !== target) updatePhoto();
      }
    }
  }

  function restartCarousel() {
    clearInterval(timer);
    if (page !== 'home' || data.photos.length < 2 || paused || hovering || document.hidden || $('.photo-dialog')?.open) return;
    const seconds = Math.max(2, Math.min(30, Number(data.settings.slideshowSeconds) || 5));
    timer = setInterval(() => { photoIndex = (photoIndex + 1) % data.photos.length; updatePhoto(); }, seconds * 1000);
  }

  function toolbar(categories, records, includeYear = true) {
    const years = [...new Set(records.map(r => r.year).filter(Boolean))].sort((a,b) => a === 'Online first' ? -1 : b === 'Online first' ? 1 : Number(b) - Number(a));
    return `<div class="filters"><div class="filter-buttons" role="group" aria-label="${t('group')}">${['all',...categories].map(k => `<button data-filter="${k}" aria-pressed="${state.filter === k}">${t(k)}</button>`).join('')}</div><div class="search-tools"><input type="search" id="search" placeholder="${t('search')}" aria-label="${t('search')}" value="${escape(state.query)}">${includeYear ? `<select id="year" aria-label="${t('year')}"><option value="all">${t('allYears')}</option>${years.map(y => `<option value="${escape(y)}" ${state.year === y ? 'selected' : ''}>${y === 'Online first' ? t('online') : escape(y)}</option>`).join('')}</select>` : ''}</div></div><p class="results-count" role="status" aria-live="polite"></p><div id="records"></div>`;
  }
  function bindFilters(renderRecords) {
    $$('[data-filter]').forEach(button => button.addEventListener('click', () => {
      state.filter = button.dataset.filter;
      $$('[data-filter]').forEach(b => b.setAttribute('aria-pressed', b === button));
      renderRecords();
    }));
    $('#search').addEventListener('input', e => { state.query = e.target.value; renderRecords(); });
    $('#year')?.addEventListener('change', e => { state.year = e.target.value; renderRecords(); });
    renderRecords();
  }
  function matches(record, type) {
    return (state.filter === 'all' || record[type] === state.filter) && (state.year === 'all' || record.year === state.year) && JSON.stringify(record).toLowerCase().includes(state.query.trim().toLowerCase());
  }
  function setCount(count) { $('.results-count').textContent = `${count} ${t(count === 1 ? 'record' : 'records')}`; }

  function renderPublications() {
    const categories = ['journal','proceeding','chapter'];
    $('#content').innerHTML = toolbar(categories,data.publications);
    bindFilters(() => {
      const records = data.publications.filter(r => matches(r,'category'));
      setCount(records.length);
      $('#records').innerHTML = categories.map(category => {
        const items = records.filter(r => r.category === category);
        if (!items.length) return '';
        return `<section class="publication-section"><h2>${t(category)}</h2>${items.map(r => `<article class="publication ${r.cover ? '' : 'no-cover'}" id="${escape(r.id)}">${r.cover ? `<img class="cover" src="${escape(safeURL(r.cover))}" alt="${escape(r.title)} — journal cover" loading="lazy" width="135" height="190">` : ''}<div>${r.summary ? `<blockquote class="publication-summary">${escape(r.summary)}</blockquote>` : ''}<p class="citation" lang="en">${citation(r.citation)}</p><div class="publication-meta">${link(r.url,t('learn'),'record-link')}</div></div></article>`).join('')}</section>`;
      }).join('') || `<p class="empty">${t('noResults')}</p>`;
    });
  }

  function renderCommunications() {
    const types = ['invited','oral','poster'];
    $('#content').innerHTML = `<div class="page-heading"><p class="page-note">${t('presenter')}</p></div><p class="forthcoming"><strong>${t('forthcoming')}</strong>${t('tba')}</p>${toolbar(types,data.conferences)}`;
    bindFilters(() => {
      const records = data.conferences.filter(r => matches(r,'type'));
      setCount(records.length);
      $('#records').innerHTML = types.map(type => {
        const items = records.filter(r => r.type === type);
        return items.length ? `<section class="record-section"><h2>${t(type)}</h2>${items.map(r => `<article class="text-record"><time>${escape(r.year)}</time><div><p class="citation" lang="en">${citation(r.citation)}</p>${link(r.url,t('event'),'record-link')}</div></article>`).join('')}</section>` : '';
      }).join('') || `<p class="empty">${t('noResults')}</p>`;
    });
  }

  function renderSupervision() {
    const groups = ['ma-linguistics','ma-translation','ba'];
    $('#content').innerHTML = toolbar(['ongoing','completed'],data.supervision);
    bindFilters(() => {
      const records = data.supervision.filter(r => matches(r,'status'));
      setCount(records.length);
      $('#records').innerHTML = groups.map(group => {
        const items = records.filter(r => r.group === group);
        return items.length ? `<section class="record-section"><h2>${t(group)}</h2>${items.map(r => `<article class="text-record">${r.status === 'ongoing' || /\(in prep\.\)/i.test(r.citation) ? '<span class="record-status">in prep.</span>' : `<time>${escape(r.year)}</time>`}<div><p class="citation" lang="en">${citation(r.citation)}</p></div></article>`).join('')}</section>` : '';
      }).join('') || `<p class="empty">${t('noResults')}</p>`;
    });
  }

  function renderTeaching() {
    $('#content').innerHTML = `${['sdufe','upf'].map(institution => {
      const courses = data.courses.filter(c => c.institution === institution);
      if (!courses.length) return '';
      const programmes = [...new Set(courses.map(c => c.programme))];
      return `<section class="teaching-group"><h2>${t(institution)}</h2>${programmes.map(programme => {
        const group = courses.filter(c => c.programme === programme), years = [...new Set(group.map(c => c.years))].sort().reverse();
        return `<section class="programme"><h3>${escape(programme)}</h3>${years.map(year => `<div class="course-year"><time>${escape(year)}</time><ul>${group.filter(c => c.years === year).map(c => `<li>${escape(lang === 'zh' && c.titleZh ? c.titleZh : c.title)}</li>`).join('')}</ul></div>`).join('')}</section>`;
      }).join('')}</section>`;
    }).join('')}`;
  }

  let updatesCleanup = () => {};
  function renderLatestUpdates() {
    updatesCleanup();
    if (page !== 'home') return;
    const records = (data.updates || []).filter(r => typeof r.text === 'string' && r.text.trim())
      .map((record, index) => ({record, index}))
      .sort((a,b) => String(b.record.date || '').localeCompare(String(a.record.date || '')) || a.index - b.index)
      .slice(0,3).map(item => item.record);
    if (!records.length) return;
    const dateLabel = value => {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(value || '')) return escape(value || '');
      const parsed = new Date(value + 'T12:00:00');
      return Number.isNaN(parsed.getTime()) ? escape(value) : parsed.toLocaleDateString('en-US', {year:'numeric',month:'short',day:'numeric'});
    };
    const host = document.createElement('aside');
    host.className = 'floating-updates'; host.setAttribute('aria-label','Latest updates');
    host.innerHTML = `<section class="updates-panel" id="updates-panel" aria-labelledby="updates-title" hidden><div class="updates-panel-heading"><h2 id="updates-title">Latest updates</h2><button class="updates-close" aria-label="Close latest updates">Close</button></div><div class="updates-list">${records.map(r => `<article class="update-entry">${r.date ? `<time>${dateLabel(r.date)}</time>` : ''}<p>${escape(r.text)}</p>${link(r.url,r.linkLabel || 'Read more','update-link')}</article>`).join('')}</div></section><div class="updates-teaser" aria-hidden="true" hidden>${escape(records[0].text)}</div><button class="updates-trigger" aria-expanded="false" aria-controls="updates-panel"><span>Latest updates</span><span class="update-count">${records.length}</span></button>`;
    document.body.append(host);
    const button = host.querySelector('.updates-trigger'), panel = host.querySelector('.updates-panel');
    const teaser = host.querySelector('.updates-teaser');
    const hover = matchMedia('(hover:hover) and (pointer:fine)');
    const motion = matchMedia('(prefers-reduced-motion:reduce)');
    let pinned = false, autoTimer, teaserTimer;
    const clearAuto = () => { clearTimeout(autoTimer); clearTimeout(teaserTimer); teaser.hidden = true; };
    const setOpen = open => { panel.hidden = !open; button.setAttribute('aria-expanded',String(open)); };
    const close = () => { clearAuto(); pinned = false; button.focus({preventScroll:true}); setOpen(false); };
    host.addEventListener('pointerenter', e => { if (hover.matches && e.pointerType !== 'touch') { clearAuto(); setOpen(true); } });
    host.addEventListener('pointerleave', () => { if (!pinned && !host.contains(document.activeElement)) setOpen(false); });
    button.addEventListener('click', () => { clearAuto(); pinned = !pinned; setOpen(pinned); });
    host.addEventListener('focusin', () => { clearAuto(); setOpen(true); });
    host.addEventListener('focusout', e => { if (!host.contains(e.relatedTarget) && !pinned) setOpen(false); });
    host.querySelector('.updates-close').addEventListener('click',close);
    host.addEventListener('keydown',e => { if (e.key === 'Escape') { close(); e.stopPropagation(); } });
    const outside = e => { if (!host.contains(e.target)) { clearAuto(); pinned = false; setOpen(false); } };
    document.addEventListener('pointerdown',outside);
    let firstVisit = true;
    try { firstVisit = !sessionStorage.getItem('xiaotong-updates-intro'); sessionStorage.setItem('xiaotong-updates-intro','seen'); } catch (_) {}
    if (firstVisit && !window.frameElement) {
      setOpen(true);
      // Stop timed dismissal as soon as the visitor interacts with the module.
      if (!motion.matches) autoTimer = setTimeout(() => {
        setOpen(false); teaser.hidden = false;
        teaserTimer = setTimeout(() => { teaser.hidden = true; },3000);
      },6000);
    }
    updatesCleanup = () => { clearAuto(); document.removeEventListener('pointerdown',outside); host.remove(); };
  }

  function render() {
    clearInterval(timer);
    renderChrome();
    const renderers = {home:renderHome, publications:renderPublications, communications:renderCommunications, supervision:renderSupervision, teaching:renderTeaching};
    (renderers[page] || renderHome)();
    restartCarousel();
    renderLatestUpdates();
  }
  document.addEventListener('visibilitychange', restartCarousel);
  // The local editor can preview an unsaved document inside its own same-origin iframe.
  window.addEventListener('message', event => {
    if (window.parent === window || event.source !== window.parent || event.origin !== location.origin || event.data?.type !== 'xiaotong-preview') return;
    const incoming = event.data.content;
    if (!incoming?.settings || !Array.isArray(incoming.publications) || !Array.isArray(incoming.photos)) return;
    data = incoming; photoIndex = 0; render();
  });
  render();
})();
