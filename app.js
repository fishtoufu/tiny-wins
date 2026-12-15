/* Tiny Wins · 微光花园 — browser UI and local-first persistence. */
(function () {
  'use strict';

  const core = window.TinyWins;
  const art = window.GardenArt;
  if (!core || !art) return;

  const SVG_NS = 'http://www.w3.org/2000/svg';
  const WEEKDAYS = ['星期日', '星期一', '星期二', '星期三', '星期四', '星期五', '星期六'];
  const state = { entries: [], demo: false };
  let storageAvailable = true;
  let lastDeleted = null;
  let toastAction = null;
  let toastTimer = null;
  let toastCleanupTimer = null;
  let activeTooltipId = null;

  const $ = function (id) {
    return document.getElementById(id);
  };

  function el(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text != null) node.textContent = text;
    return node;
  }

  function pad(value) {
    return String(value).padStart(2, '0');
  }

  function localDateFromKey(key) {
    const pieces = key.split('-').map(Number);
    return new Date(pieces[0], pieces[1] - 1, pieces[2]);
  }

  function timeOfDay(iso) {
    const date = new Date(iso);
    return pad(date.getHours()) + ':' + pad(date.getMinutes());
  }

  function shortDate(iso) {
    const date = new Date(iso);
    return date.getMonth() + 1 + '月' + date.getDate() + '日';
  }

  function describeDay(key, now) {
    const date = localDateFromKey(key);
    const todayKey = core.dateKey(now);
    const yesterday = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1);
    const yesterdayKey = core.dateKey(yesterday);
    const full = date.getMonth() + 1 + '月' + date.getDate() + '日 · ' + WEEKDAYS[date.getDay()];
    if (key === todayKey) return { primary: '今天', secondary: full };
    if (key === yesterdayKey) return { primary: '昨天', secondary: full };
    if (date.getFullYear() === now.getFullYear()) {
      return { primary: date.getMonth() + 1 + '月' + date.getDate() + '日', secondary: WEEKDAYS[date.getDay()] };
    }
    return {
      primary: date.getFullYear() + '年' + (date.getMonth() + 1) + '月' + date.getDate() + '日',
      secondary: WEEKDAYS[date.getDay()],
    };
  }

  function updateTodayLabel(now) {
    $('today-label').textContent =
      now.getMonth() + 1 + '月' + now.getDate() + '日 · ' + WEEKDAYS[now.getDay()];
  }

  function detectStorage() {
    try {
      const probe = '__tiny_wins_probe__';
      window.localStorage.setItem(probe, '1');
      window.localStorage.removeItem(probe);
      storageAvailable = true;
    } catch (_) {
      storageAvailable = false;
    }
  }

  function loadEntries() {
    try {
      const raw = window.localStorage.getItem(core.STORAGE_KEY);
      if (!raw) return [];
      return core.parseImport(raw).entries;
    } catch (_) {
      return [];
    }
  }

  function saveEntries(entries) {
    if (state.demo) return false;
    try {
      window.localStorage.setItem(
        core.STORAGE_KEY,
        JSON.stringify({ version: core.DATA_VERSION, entries: entries })
      );
      return true;
    } catch (_) {
      return false;
    }
  }

  // ------------------------------------------------------------------ toast
  function hideToast() {
    const toast = $('toast');
    toast.classList.remove('is-visible');
    toastAction = null;
    if (toastTimer) {
      clearTimeout(toastTimer);
      toastTimer = null;
    }
    if (toastCleanupTimer) clearTimeout(toastCleanupTimer);
    toastCleanupTimer = setTimeout(function () {
      toast.hidden = true;
    }, 260);
  }

  function showToast(message, options) {
    const opts = options || {};
    if (toastTimer) clearTimeout(toastTimer);
    if (toastCleanupTimer) clearTimeout(toastCleanupTimer);
    const toast = $('toast');
    $('toast-message').textContent = message;
    const action = $('toast-action');
    toastAction = typeof opts.onAction === 'function' ? opts.onAction : null;
    action.hidden = !toastAction;
    action.textContent = opts.actionLabel || '';
    toast.hidden = false;
    // Two frames let the element leave display:none before the transition starts.
    window.requestAnimationFrame(function () {
      window.requestAnimationFrame(function () {
        toast.classList.add('is-visible');
      });
    });
    const duration = opts.duration || 4200;
    toastTimer = setTimeout(hideToast, duration);
  }

  // ------------------------------------------------------------------ stats
  function renderStats(stats) {
    $('stat-total').textContent = String(stats.total);
    $('stat-streak').textContent = String(stats.streak);
    $('stat-week').textContent = String(stats.weekCount);
  }

  // ----------------------------------------------------------------- garden
  function renderGarden(now) {
    const layer = $('flower-layer');
    if (!state.entries.length) {
      layer.innerHTML = '';
      $('garden-empty').hidden = false;
      $('garden-count').textContent = '等待第一颗种子';
      return;
    }

    $('garden-empty').hidden = true;
    $('flower-layer').innerHTML = art.buildFlowers(state.entries, core.MAX_DISPLAY_FLOWERS);
    const visible = core.getFlowerEntries(state.entries, core.MAX_DISPLAY_FLOWERS);
    for (const entry of visible) {
      const node = layer.querySelector('[data-id="' + entry.id + '"]');
      if (!node) continue;
      const category = core.CATEGORIES[entry.category] || core.CATEGORIES.life;
      const dateLabel = entryDateIsToday(entry.createdAt, now)
        ? '今天 ' + timeOfDay(entry.createdAt)
        : shortDate(entry.createdAt) + ' ' + timeOfDay(entry.createdAt);
      node.setAttribute(
        'aria-label',
        category.label + '，' + dateLabel + '：' + entry.text + '。按回车查看这一天。'
      );
      const title = document.createElementNS(SVG_NS, 'title');
      title.textContent = entry.text + ' · ' + dateLabel;
      node.appendChild(title);
    }
    const count = state.entries.length;
    $('garden-count').textContent =
      count > core.MAX_DISPLAY_FLOWERS
        ? '最近 ' + core.MAX_DISPLAY_FLOWERS + ' 朵 · 共 ' + count + ' 朵'
        : count + ' 朵正在盛开';
  }

  function entryDateIsToday(iso, now) {
    return core.dateKey(iso) === core.dateKey(now);
  }

  function entryById(id) {
    for (const entry of state.entries) {
      if (entry.id === id) return entry;
    }
    return null;
  }

  function fillTooltip(entry, now) {
    const category = core.CATEGORIES[entry.category] || core.CATEGORIES.life;
    const tag = $('tooltip-tag');
    tag.textContent = category.label;
    tag.style.setProperty('--tag-color', category.color);
    tag.style.setProperty('--tag-soft', category.soft);
    $('tooltip-text').textContent = entry.text;
    const date = new Date(entry.createdAt);
    $('tooltip-time').textContent =
      entryDateIsToday(entry.createdAt, now)
        ? '今天 · ' + timeOfDay(entry.createdAt)
        : date.getMonth() + 1 + '月' + date.getDate() + '日 · ' + timeOfDay(entry.createdAt);
  }

  function showTooltip(flower, now, clientX, clientY) {
    const entry = entryById(flower.getAttribute('data-id'));
    if (!entry) return;
    fillTooltip(entry, now);
    activeTooltipId = entry.id;
    const tooltip = $('garden-tooltip');
    if (typeof clientX !== 'number' || typeof clientY !== 'number') {
      const box = flower.getBoundingClientRect();
      clientX = box.left + box.width / 2;
      clientY = box.top + Math.min(box.height * 0.36, 110);
    }
    tooltip.hidden = false;
    tooltip.setAttribute('aria-hidden', 'false');
    const canvas = $('garden-canvas').getBoundingClientRect();
    const halfWidth = tooltip.offsetWidth / 2;
    const minX = halfWidth + 10;
    const maxX = Math.max(minX, canvas.width - halfWidth - 10);
    const x = Math.max(minX, Math.min(maxX, clientX - canvas.left));
    const minY = tooltip.offsetHeight + 10;
    const maxY = Math.max(minY, canvas.height - 10);
    const y = Math.max(minY, Math.min(maxY, clientY - canvas.top - 10));
    tooltip.style.left = x + 'px';
    tooltip.style.top = y + 'px';
  }

  function hideTooltip() {
    activeTooltipId = null;
    const tooltip = $('garden-tooltip');
    tooltip.hidden = true;
    tooltip.setAttribute('aria-hidden', 'true');
  }

  function highlightEntry(id) {
    const target = document.querySelector('.day-entry[data-entry-id="' + id + '"]');
    if (!target) return;
    const reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    target.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'center' });
    target.classList.remove('is-highlight');
    void target.offsetWidth;
    target.classList.add('is-highlight');
    window.setTimeout(function () {
      target.classList.remove('is-highlight');
    }, 2200);
  }

  // ---------------------------------------------------------------- journal
  function removeIcon() {
    return (
      '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">' +
      '<path d="M6 6l12 12M18 6L6 18" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/>' +
      '</svg>'
    );
  }

  function renderJournal(now) {
    const list = $('journal-list');
    list.innerHTML = '';
    const empty = $('journal-empty');
    if (!state.entries.length) {
      empty.hidden = false;
      $('journal-count').textContent = '等待第一个故事';
      return;
    }
    empty.hidden = true;
    const stats = core.calculateStats(state.entries, now);
    $('journal-count').textContent =
      stats.total + ' 件小事 · 点亮了 ' + stats.dayCount + ' 天';

    const groups = core.groupEntriesByDay(state.entries);
    for (const group of groups) {
      const groupEl = el('section', 'day-group');
      const label = el('div', 'day-label');
      const parts = describeDay(group.date, now);
      label.appendChild(el('p', 'day-primary', parts.primary));
      label.appendChild(el('p', 'day-secondary', parts.secondary));
      groupEl.appendChild(label);

      const entriesEl = el('div', 'day-entries');
      for (const entry of group.entries) {
        const category = core.CATEGORIES[entry.category] || core.CATEGORIES.life;
        const article = el('article', 'day-entry');
        article.dataset.entryId = entry.id;

        const mark = el('div', 'entry-mark');
        mark.style.setProperty('--mark-soft', category.soft);
        mark.innerHTML = art.miniFlower(entry.category);
        article.appendChild(mark);

        const body = el('div', 'entry-body');
        const meta = el('div', 'entry-meta');
        const tag = el('span', 'entry-tag', category.label);
        tag.style.setProperty('--tag-color', category.color);
        tag.style.setProperty('--tag-soft', category.soft);
        const time = document.createElement('time');
        time.dateTime = entry.createdAt;
        time.textContent = timeOfDay(entry.createdAt);
        meta.appendChild(tag);
        meta.appendChild(time);
        body.appendChild(meta);
        body.appendChild(el('p', 'entry-text', entry.text));
        article.appendChild(body);

        if (!state.demo) {
          const remove = el('button', 'entry-remove');
          remove.type = 'button';
          remove.dataset.action = 'delete';
          remove.dataset.id = entry.id;
          remove.setAttribute('aria-label', '摘下这朵花：' + entry.text);
          remove.innerHTML = removeIcon() + '<span>摘下</span>';
          article.appendChild(remove);
        }
        entriesEl.appendChild(article);
      }
      groupEl.appendChild(entriesEl);
      list.appendChild(groupEl);
    }
  }

  function renderAll(now) {
    const current = now || new Date();
    const stats = core.calculateStats(state.entries, current);
    renderStats(stats);
    renderGarden(current);
    renderJournal(current);
  }

  // ------------------------------------------------------------------ edits
  function setFormMessage(message, type) {
    const node = $('form-message');
    node.textContent = message || '';
    node.dataset.type = type || '';
  }

  function updateCounter() {
    const input = $('win-input');
    const length = input.value.length;
    const counter = $('char-count');
    counter.textContent = String(length);
    counter.parentElement.classList.toggle('is-near', length >= core.MAX_TEXT_LENGTH - 15);
    counter.parentElement.classList.toggle('is-full', length >= core.MAX_TEXT_LENGTH);
  }

  function updatePickedAccent() {
    const checked = document.querySelector('input[name="category"]:checked');
    const category = checked ? core.CATEGORIES[checked.value] : core.CATEGORIES.life;
    $('win-form').style.setProperty('--picked', category ? category.color : '#7b9bd0');
  }

  function handleSubmit(event) {
    event.preventDefault();
    const input = $('win-input');
    const text = core.normalizeText(input.value);
    if (!text) {
      setFormMessage('哪怕很小的事，也值得写下来。', 'error');
      input.focus();
      return;
    }
    if (text.length > core.MAX_TEXT_LENGTH) {
      setFormMessage('这段话有点长，试着把它写成一句话吧。', 'error');
      return;
    }
    if (state.demo) {
      setFormMessage('这是示例花园，不会保存记录。点击上方「开始我的花园」，再种下属于你的第一朵花。', 'info');
      return;
    }
    const checked = document.querySelector('input[name="category"]:checked');
    const category = checked ? checked.value : 'life';
    let entry;
    try {
      entry = core.createEntry(text, category, new Date());
    } catch (_) {
      setFormMessage('这条小事暂时没能写成，再试一次吧。', 'error');
      return;
    }
    const next = state.entries.concat([entry]);
    if (!saveEntries(next)) {
      setFormMessage('没能保存。请检查浏览器是否允许本地存储，然后再试一次。', 'error');
      return;
    }
    state.entries = next;
    input.value = '';
    updateCounter();
    renderAll();
    setFormMessage('种下啦。今天的花园又亮了一点。', 'success');
    const flower = document.querySelector('.garden-flower[data-id="' + entry.id + '"]');
    if (flower) {
      flower.classList.add('is-new');
      window.setTimeout(function () {
        flower.classList.remove('is-new');
      }, 1800);
    }
  }

  function undoDelete() {
    if (!lastDeleted) return;
    const restoring = lastDeleted;
    lastDeleted = null;
    if (state.entries.some(function (entry) { return entry.id === restoring.entry.id; })) return;
    const next = state.entries.slice();
    next.splice(Math.min(restoring.index, next.length), 0, restoring.entry);
    if (saveEntries(next)) {
      state.entries = next;
      renderAll();
      showToast('它又回到花园里了。');
    } else {
      showToast('没能恢复这朵花，请再试一次。');
    }
  }

  function deleteEntry(id) {
    if (state.demo) return;
    const index = state.entries.findIndex(function (entry) { return entry.id === id; });
    if (index < 0) return;
    const removed = state.entries[index];
    const next = state.entries.slice(0, index).concat(state.entries.slice(index + 1));
    if (!saveEntries(next)) {
      showToast('没能保存删除结果，请稍后再试。');
      return;
    }
    state.entries = next;
    lastDeleted = { entry: removed, index: index };
    hideTooltip();
    renderAll();
    showToast('已摘下这朵花', { actionLabel: '撤销', onAction: undoDelete, duration: 6500 });
  }

  // ---------------------------------------------------------- export/import
  function exportGarden() {
    if (state.demo) return;
    try {
      const content = core.serializeBackup(state.entries);
      const blob = new Blob([content], { type: 'application/json;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.download = 'tiny-wins-' + core.dateKey(new Date()) + '.json';
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      window.setTimeout(function () {
        URL.revokeObjectURL(url);
      }, 1500);
      showToast(
        state.entries.length
          ? '已把花园备份为 ' + state.entries.length + ' 条记录。'
          : '已导出空白花园的备份文件。'
      );
    } catch (_) {
      showToast('导出没有成功，请稍后再试。');
    }
  }

  async function importGarden(file) {
    if (!file || state.demo) return;
    if (file.size > 2 * 1024 * 1024) {
      showToast('这个文件有点大，不像是微光花园的备份。', { duration: 5000 });
      return;
    }
    let parsed;
    try {
      const raw = await file.text();
      parsed = core.parseImport(raw);
    } catch (error) {
      if (error && error.code === 'INVALID_JSON') {
        showToast('导入失败：这个文件不是有效的 JSON 备份。', { duration: 5000 });
      } else if (error && error.code === 'TOO_MANY_ENTRIES') {
        showToast('导入失败：一次最多导入 5000 条记录。', { duration: 5000 });
      } else {
        showToast('导入失败：请选择微光花园导出的备份文件。', { duration: 5000 });
      }
      return;
    }
    if (parsed.total === 0) {
      showToast('这个备份文件里没有记录。');
      return;
    }
    const before = state.entries.length;
    const merged = core.mergeEntries(state.entries, parsed.entries);
    const added = merged.length - before;
    if (added === 0) {
      showToast('这些记录已经在花园里了，没有重复种下。', { duration: 5000 });
      return;
    }
    if (!saveEntries(merged)) {
      showToast('没能保存导入的记录，请检查浏览器的本地存储权限。', { duration: 5000 });
      return;
    }
    state.entries = merged;
    renderAll();
    let message = '已把 ' + added + ' 件小事种进花园。';
    const alreadyThere = parsed.entries.length - added;
    const ignored = parsed.skipped + alreadyThere;
    if (ignored) message += '跳过了 ' + ignored + ' 条无效或重复记录。';
    showToast(message, { duration: 6500 });
  }

  // --------------------------------------------------------------- bind all
  function bindEvents() {
    const form = $('win-form');
    const input = $('win-input');
    const layer = $('flower-layer');
    form.addEventListener('submit', handleSubmit);
    input.addEventListener('input', function () {
      updateCounter();
      if ($('form-message').dataset.type) setFormMessage('', '');
    });
    input.addEventListener('keydown', function (event) {
      if ((event.ctrlKey || event.metaKey) && event.key === 'Enter') {
        event.preventDefault();
        form.requestSubmit();
      }
    });
    const radios = form.querySelectorAll('input[name="category"]');
    for (const radio of radios) radio.addEventListener('change', updatePickedAccent);

    $('export-btn').addEventListener('click', exportGarden);
    $('import-btn').addEventListener('click', function () {
      $('import-file').click();
    });
    $('import-file').addEventListener('change', function (event) {
      const file = event.target.files && event.target.files[0];
      importGarden(file).then(function () {
        event.target.value = '';
      });
    });

    $('toast-action').addEventListener('click', function () {
      const action = toastAction;
      hideToast();
      if (action) action();
    });
    $('journal-list').addEventListener('click', function (event) {
      const button = event.target.closest('[data-action="delete"]');
      if (button) deleteEntry(button.dataset.id);
    });

    layer.addEventListener('pointermove', function (event) {
      if (event.pointerType === 'touch') return;
      const flower = event.target.closest('.garden-flower');
      if (flower) showTooltip(flower, new Date(), event.clientX, event.clientY);
      else if (activeTooltipId) hideTooltip();
    });
    layer.addEventListener('pointerleave', hideTooltip);
    layer.addEventListener('click', function (event) {
      const flower = event.target.closest('.garden-flower');
      if (!flower) return;
      const id = flower.getAttribute('data-id');
      hideTooltip();
      highlightEntry(id);
    });
    layer.addEventListener('focusin', function (event) {
      const flower = event.target.closest('.garden-flower');
      if (flower) showTooltip(flower, new Date());
    });
    layer.addEventListener('focusout', hideTooltip);
    layer.addEventListener('keydown', function (event) {
      if (event.key !== 'Enter' && event.key !== ' ') return;
      const flower = event.target.closest('.garden-flower');
      if (!flower) return;
      event.preventDefault();
      hideTooltip();
      highlightEntry(flower.getAttribute('data-id'));
    });
  }

  function init() {
    const now = new Date();
    const params = new URLSearchParams(window.location.search);
    state.demo = params.has('demo');
    detectStorage();
    if (state.demo) {
      state.entries = core.demoEntries(now);
      document.body.classList.add('demo-mode');
      $('demo-banner').hidden = false;
    } else {
      state.entries = loadEntries();
    }
    $('flower-defs').innerHTML = art.buildDefs();
    updateTodayLabel(now);
    updateCounter();
    updatePickedAccent();
    bindEvents();
    renderAll(now);
    if (!state.demo && !storageAvailable) {
      showToast('这个浏览器没有允许本地保存，新写的微光刷新后会消失。', { duration: 6500 });
    }
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
