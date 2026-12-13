/* Standalone, local content editor. No server, account, or external dependencies. */
(() => {
  'use strict';
  const $ = selector => document.querySelector(selector);
  const escape = value => String(value ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const clone = object => JSON.parse(JSON.stringify(object));
  const draftKey = 'xiaotong-content-editor-v1';
  const choices = {
    category: [['journal','期刊论文'],['proceeding','会议论文'],['chapter','书籍章节']],
    type: [['invited','受邀报告'],['oral','口头报告'],['poster','海报展示']],
    group: [['ma-linguistics','外国语言学及应用语言学硕士'],['ma-translation','翻译硕士'],['ba','英语语言文学本科']],
    status: [['ongoing','进行中'],['completed','已完成']],
    institution: [['sdufe','山东财经大学'],['upf','庞培法布拉大学']],
    level: [['postgraduate','研究生'],['undergraduate','本科生']],
    defaultLanguage: [['en','英文']]
  };
  // [field, label, input type, help] — add a field here to extend the editor.
  const schema = {
    settings: {label:'网站设置',single:true,fields:[['name','英文姓名'],['chineseName','中文姓名'],['lastUpdated','页面显示的更新日期','text','保留原网站的日期；确认后可修改为真实更新日期。'],['defaultLanguage','默认语言','select'],['accentColor','强调色','color'],['slideshowSeconds','照片切换间隔（秒）','number'],['cv','简历 PDF 路径','text','例如 files/CV-XiaotongXi.pdf。替换同名 PDF 后，无需修改链接。'],['email','联系邮箱']]},
    updates: {label:'最新消息',fields:[['date','消息发布日','text','格式 YYYY-MM-DD，例如 2026-12-13。表示消息发布日期，不是论文的出版日期；按日期倒序显示最新三条。'],['text','消息正文（英文）','textarea'],['url','链接（可选）','text','填写 https:// 开头的网址；留空则不显示链接。'],['linkLabel','链接文字（可选）','text','例如 Read article；留空默认 Read more。']]},
    profile: {label:'简介与教学理念',single:true,fields:[['biography','英文简介','paragraphs','不同段落之间空一行。'],['biographyZh','中文简介','paragraphs'],['teachingStatement','英文教学理念','textarea'],['teachingStatementZh','中文教学理念','textarea']]},
    education: {label:'教育经历',fields:[['years','年份'],['degree','英文学位'],['institution','英文学校名称'],['degreeZh','中文学位'],['institutionZh','中文学校名称']]},
    photos: {label:'照片轮播',fields:[['image','照片路径或内嵌图片','image','可填 assets/images/文件名.webp，或直接选择下面的图片文件。'],['caption','照片说明','textarea'],['alt','无障碍图片说明'],['position','照片取景位置','text','例如 50% 50% 为居中；30% 0% 为偏左、顶部。完整照片可在网站点击查看。']]},
    publications: {label:'发表',fields:[['category','发表类型','select'],['year','年份 / Online first'],['title','题目（用于编辑列表及搜索）','textarea'],['citation','完整英文引文','textarea','姓名、作者顺序、卷期页码等全部写在这里。Xi, X. 会自动加粗。'],['summary','研究要点','textarea','留空则不显示研究要点。'],['cover','期刊封面','image'],['url','论文链接','text','填写完整 https:// 地址。留空则不显示无效按钮。']]},
    conferences: {label:'会议交流',fields:[['type','报告类型','select'],['year','年份'],['title','报告题目','textarea'],['citation','完整报告记录','textarea','保留报告人星号、地点、日期和奖项信息。'],['event','会议名称'],['url','会议网站']]},
    supervision: {label:'论文指导',fields:[['group','培养项目','select'],['student','学生姓名'],['status','论文状态','select'],['year','完成 / 预计答辩年份'],['citation','完整论文记录','textarea','例如 Wang, M. (in prep.). ... Expected thesis defense: May, 2027.']]},
    courses: {label:'教授课程',fields:[['institution','学校','select'],['level','课程层次','select'],['programme','培养项目'],['years','学年','text','格式 2026-2027；同一课程的不同学年分别填写。'],['title','英文课程名称'],['titleZh','中文课程名称（可选）']]},
    links: {label:'学术主页链接',fields:[['label','链接名称'],['url','完整链接','text','Google Scholar 等链接请使用你确认过的个人主页地址。']]}
  };
  let content = clone(window.SITE_DATA), section = 'settings', index = 0;
  content.updates ||= [];
  let dirty = false, history = [], previewTimer, draftTimer, deleteArmed = false;
  let draft = null;
  try { draft = JSON.parse(localStorage.getItem(draftKey)); } catch (_) {}
  const current = () => schema[section].single ? content[section] : content[section][index];
  const rows = () => schema[section].single ? [content[section]] : content[section];
  const label = record => record.text || record.title || record.student || record.caption || record.degree || record.label || schema[section].label;
  const status = text => { $('#save-status').textContent = text; };

  function remember() {
    history.push(JSON.stringify(content));
    if (history.length > 30) history.shift();
    $('#undo').disabled = false;
  }
  function changed() {
    dirty = true; status('有未导出的修改。');
    clearTimeout(draftTimer);
    draftTimer = setTimeout(() => {
      try { localStorage.setItem(draftKey,JSON.stringify({savedAt:new Date().toISOString(),content})); }
      catch (_) { status('有未导出的修改；图片较大，无法保存临时草稿，请及时导出。'); }
    },400);
    clearTimeout(previewTimer);
    previewTimer = setTimeout(sendPreview,180);
    renderWarnings();
  }
  function renderList() {
    const query = $('#record-search').value.toLowerCase();
    $('#record-list').innerHTML = rows().map((record,i) => ({record,i})).filter(({record}) => JSON.stringify(record).toLowerCase().includes(query)).map(({record,i}) => `<button class="${i === index ? 'active' : ''}" data-record="${i}">${escape(label(record))}<small>${escape(record.year || record.years || record.category || record.type || '')}</small></button>`).join('') || '<p class="small">没有匹配条目。</p>';
    $('#record-list').querySelectorAll('[data-record]').forEach(button => button.addEventListener('click',() => { index = Number(button.dataset.record); renderForm(); renderList(); }));
  }
  function fieldHTML(record, field) {
    const [key,title,type='text',help=''] = field;
    const value = type === 'paragraphs' ? (record[key] || []).join('\n\n') : (record[key] ?? '');
    const id = 'field-' + key;
    let input;
    if (type === 'select') input = `<select id="${id}" data-key="${key}">${choices[key].map(([v,l]) => `<option value="${v}" ${value === v ? 'selected' : ''}>${l}</option>`).join('')}</select>`;
    else if (type === 'textarea' || type === 'paragraphs') input = `<textarea id="${id}" data-key="${key}" rows="${key.includes('biography') ? 7 : 4}">${escape(value)}</textarea>`;
    else if (type === 'image') {
      const isEmbedded = String(value).startsWith('data:image/');
      const path = !value || /^(?:https?:\/\/|data:image\/(?:png|jpeg|webp|gif);base64,|assets\/images\/)/.test(value) ? value : '';
      input = `<input id="${id}" data-key="${key}" value="${isEmbedded ? '' : escape(value)}" placeholder="${isEmbedded ? '已选择内嵌图片；填写新路径可替换' : 'assets/images/…'}">${path ? `<img class="image-preview" src="${escape(path)}" alt="当前图片预览">` : ''}<input class="image-upload" data-image-key="${key}" type="file" accept="image/jpeg,image/png,image/webp,image/gif" aria-label="选择${title}">`;
    } else input = `<input id="${id}" data-key="${key}" type="${type}" value="${escape(value)}" ${type === 'number' ? 'min="2" max="30"' : ''}>`;
    return `<div class="field"><label class="field-label" for="${id}">${escape(title)}</label>${input}${help ? `<span class="field-help">${escape(help)}</span>` : ''}</div>`;
  }
  function renderForm() {
    deleteArmed = false; $('#remove').textContent = '删除';
    $('#section-label').textContent = schema[section].label;
    const record = current();
    $('#record-heading').textContent = record ? label(record) : '暂无条目';
    $('#record-actions').hidden = schema[section].single || !record;
    $('#add').hidden = schema[section].single;
    $('#move-up').disabled = index <= 0;
    $('#move-down').disabled = index >= rows().length - 1;
    $('#fields').innerHTML = record ? schema[section].fields.map(field => fieldHTML(record,field)).join('') : '<p>点击“新增”添加第一条记录。</p>';
    $('#fields').querySelectorAll('[data-key]').forEach(input => {
      input.addEventListener('focus',remember,{once:true});
      input.addEventListener('input',() => {
        const field = schema[section].fields.find(f => f[0] === input.dataset.key);
        record[input.dataset.key] = field[2] === 'paragraphs' ? input.value.split(/\n\s*\n/).map(x => x.trim()).filter(Boolean) : field[2] === 'number' ? Number(input.value) : input.value;
        changed();
      });
      input.addEventListener('change',() => { renderList(); $('#record-heading').textContent = label(record); });
    });
    $('#fields').querySelectorAll('[data-image-key]').forEach(input => input.addEventListener('change',async () => {
      if (!input.files[0]) return;
      try {
        const file = input.files[0];
        if (file.size > 15 * 1024 * 1024) throw new Error('请选择小于15 MB的图片。');
        const encoded = await encodeImage(file);
        remember(); record[input.dataset.imageKey] = encoded;
        changed(); renderForm(); renderList();
      } catch (error) { status('图片未更改：' + error.message); }
    }));
    renderWarnings();
  }
  async function encodeImage(file) {
    if (!/^image\/(jpeg|png|webp|gif)$/.test(file.type)) throw new Error('仅支持 JPEG、PNG、WebP 和 GIF 图片。');
    const encoded = await new Promise((resolve,reject) => { const reader = new FileReader(); reader.onload = () => resolve(reader.result); reader.onerror = () => reject(new Error('无法读取图片。')); reader.readAsDataURL(file); });
    const image = await new Promise((resolve,reject) => { const image = new Image(); image.onload = () => resolve(image); image.onerror = () => reject(new Error('图片无法解码。')); image.src = encoded; });
    const factor = Math.min(1,1600 / Math.max(image.width,image.height));
    const canvas = document.createElement('canvas'); canvas.width = Math.round(image.width * factor); canvas.height = Math.round(image.height * factor);
    canvas.getContext('2d').drawImage(image,0,0,canvas.width,canvas.height);
    return canvas.toDataURL('image/webp',0.88);
  }
  function validate(candidate) {
    if (!candidate || typeof candidate !== 'object' || !candidate.settings || !candidate.profile) throw new Error('文件缺少网站设置或简介。');
    candidate.updates ??= [];
    for (const key of Object.keys(schema)) {
      if (schema[key].single) { if (!candidate[key] || typeof candidate[key] !== 'object' || Array.isArray(candidate[key])) throw new Error('无效内容：' + key); }
      else if (!Array.isArray(candidate[key]) || candidate[key].some(x => !x || typeof x !== 'object' || Array.isArray(x))) throw new Error('无效条目列表：' + key);
    }
    if (!Array.isArray(candidate.profile.biography)) throw new Error('简介需要使用段落数组。');
    if (candidate.updates.some(r => r.date && !/^\d{4}-\d{2}-\d{2}$/.test(r.date))) throw new Error('消息日期请使用 YYYY-MM-DD 格式。');
    if (!candidate.settings.name) throw new Error('姓名不能为空。');
    for (const key of Object.keys(schema)) for (const row of schema[key].single ? [candidate[key]] : candidate[key]) {
      for (const [field,,type] of schema[key].fields) {
        if (row[field] == null) continue;
        if (type === 'paragraphs' && (!Array.isArray(row[field]) || row[field].some(s => typeof s !== 'string'))) throw new Error('无效段落：' + field);
        if (type !== 'paragraphs' && !['string','number'].includes(typeof row[field])) throw new Error('无效字段：' + field);
        if (type === 'select' && !choices[field].some(([v]) => v === row[field])) throw new Error('未知分类：' + field);
      }
    }
    return candidate;
  }
  function renderWarnings() {
    const warnings = [];
    if (content.publications.some(r => !r.url)) warnings.push('有发表记录未填写论文链接；网站会隐藏对应按钮。');
    const date = Date.parse(content.settings.lastUpdated);
    if (!Number.isNaN(date) && date > Date.now() + 86400000) warnings.push('页面显示的更新日期晚于今天，请确认。');
    const r = current();
    if (r?.citation && /Feng,Q|Li, P, Baills|articulatoy|percieved/.test(r.citation)) warnings.push('这条原始记录可能含有拼写或标点问题，已保留原文供你确认。');
    if (section === 'profile' && /meaninful/.test(content.profile.teachingStatement)) warnings.push('英文教学理念中的 meaninful 可能应为 meaningful；确认后可在上方自行修改。');
    $('#warnings').innerHTML = warnings.length ? '<strong>待确认项目</strong><ul>' + warnings.map(w => '<li>' + escape(w) + '</li>').join('') + '</ul>' : '此处只编辑网站文件。不会自动发布到线上，也不会修改原始 Nicepage 工程。';
  }
  function download(name, text, type) {
    const url = URL.createObjectURL(new Blob([text],{type}));
    const anchor = document.createElement('a'); anchor.href = url; anchor.download = name;
    document.body.append(anchor); anchor.click(); anchor.remove();
    setTimeout(() => URL.revokeObjectURL(url),10000);
  }
  function previewRoute() {
    return {publications:'Publications.html',conferences:'Communications.html',supervision:'Supervision.html',courses:'Teaching.html'}[section] || 'index.html';
  }
  function sendPreview() {
    if (!$('#preview-dialog').open) return;
    $('#preview-frame').contentWindow.postMessage({type:'xiaotong-preview',content}, location.origin === 'null' ? '*' : location.origin);
  }
  $('#section').innerHTML = Object.entries(schema).map(([key,value]) => `<option value="${key}">${value.label}</option>`).join('');
  $('#section').addEventListener('change',() => { section = $('#section').value; index = 0; $('#record-search').value = ''; renderList(); renderForm(); });
  $('#record-search').addEventListener('input',renderList);
  $('#fields').addEventListener('submit',event => event.preventDefault());
  $('#add').addEventListener('click',() => {
    remember(); const record = {id:section + '-' + Date.now()};
    for (const [key,,type] of schema[section].fields) record[key] = type === 'select' ? choices[key][0][0] : '';
    if (section === 'updates') { const now = new Date(); record.date = [now.getFullYear(),String(now.getMonth()+1).padStart(2,'0'),String(now.getDate()).padStart(2,'0')].join('-'); record.linkLabel = 'Read more'; }
    if (section === 'photos') { record.position = '50% 50%'; record.caption = '新照片'; }
    content[section].unshift(record); index = 0; $('#record-search').value = ''; changed(); renderList(); renderForm();
  });
  function move(delta) {
    const next = index + delta;
    if (next < 0 || next >= rows().length) return;
    remember(); [content[section][index],content[section][next]] = [content[section][next],content[section][index]];
    index = next; changed(); renderList(); renderForm();
  }
  $('#move-up').addEventListener('click',() => move(-1));
  $('#move-down').addEventListener('click',() => move(1));
  $('#remove').addEventListener('click',() => {
    if (!deleteArmed) { deleteArmed = true; $('#remove').textContent = '确认删除'; return; }
    remember(); content[section].splice(index,1); index = Math.max(0,index - 1); changed(); renderList(); renderForm();
  });
  $('#undo').addEventListener('click',() => {
    if (!history.length) return;
    content = JSON.parse(history.pop()); index = Math.min(index,Math.max(0,rows().length - 1));
    changed(); renderList(); renderForm(); $('#undo').disabled = !history.length;
  });
  $('#export').addEventListener('click',() => {
    try {
      validate(content);
      download('data.js','// 网站内容：由本地编辑页导出。\nwindow.SITE_DATA = ' + JSON.stringify(content,null,2) + ';\n','text/javascript;charset=utf-8');
      dirty = false; status('已导出。请用下载的文件替换 assets/data.js，再刷新网站。');
      try { localStorage.removeItem(draftKey); } catch (_) {}
    } catch (error) { status('无法导出：' + error.message); }
  });
  $('#backup').addEventListener('click',() => {
    download('website-content-' + new Date().toISOString().slice(0,10) + '.json',JSON.stringify(content,null,2),'application/json;charset=utf-8');
    status('备份已导出。网站文件尚未更改。');
  });
  $('#import').addEventListener('click',() => $('#import-file').click());
  $('#import-file').addEventListener('change',async event => {
    const file = event.target.files[0]; if (!file) return;
    try {
      if (file.size > 60 * 1024 * 1024) throw new Error('文件大于60 MB，请检查是否选择了正确文件。');
      let source = (await file.text()).trim();
      if (!source.startsWith('{')) source = source.replace(/^\s*(?:\/\/[^\n]*\n\s*)*window\.SITE_DATA\s*=\s*/, '').replace(/;\s*$/,'');
      const candidate = validate(JSON.parse(source));
      remember(); content = clone(candidate); index = 0; changed(); renderList(); renderForm(); status('内容已导入。下载 data.js 后再替换网站文件。');
    } catch (error) { status('导入失败，原有内容未变：' + error.message); }
    event.target.value = '';
  });
  $('#preview').addEventListener('click',() => {
    $('#preview-dialog').showModal();
    $('#preview-frame').src = previewRoute();
  });
  $('#preview-frame').addEventListener('load',sendPreview);
  $('#preview-close').addEventListener('click',() => $('#preview-dialog').close());
  if (draft?.content) $('#draft-banner').hidden = false;
  $('#restore-draft').addEventListener('click',() => {
    try { const candidate = validate(draft.content); remember(); content = clone(candidate); index = 0; changed(); renderList(); renderForm(); $('#draft-banner').hidden = true; status('草稿已恢复，请及时导出。'); }
    catch (_) { status('草稿格式无效，未恢复。'); }
  });
  $('#dismiss-draft').addEventListener('click',() => { $('#draft-banner').hidden = true; });
  window.addEventListener('beforeunload',event => { if (dirty) { event.preventDefault(); event.returnValue = ''; } });
  renderList(); renderForm();
})();
