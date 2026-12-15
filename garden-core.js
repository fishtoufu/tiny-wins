/* Tiny Wins · 微光花园 — pure data and garden-growth rules.
 * No DOM, no network, no storage. Everything here is deterministic except
 * newId(), so the rules can be tested independently and reused elsewhere.
 */
(function (root) {
  'use strict';

  const APP_NAME = 'tiny-wins';
  const DATA_VERSION = 1;
  const STORAGE_KEY = 'tiny-wins.garden.v1';
  const MAX_TEXT_LENGTH = 120;
  const MAX_IMPORT_ENTRIES = 5000;
  const MAX_DISPLAY_FLOWERS = 12;

  const CATEGORIES = Object.freeze({
    study: Object.freeze({
      label: '学习',
      color: '#e39152',
      light: '#ffd6a0',
      center: '#8f4c2c',
      soft: '#fae4d3',
    }),
    create: Object.freeze({
      label: '创造',
      color: '#dd6c65',
      light: '#ffb8aa',
      center: '#ffe08a',
      soft: '#f9dcd7',
    }),
    body: Object.freeze({
      label: '身体',
      color: '#d9a233',
      light: '#ffe28a',
      center: '#855a1d',
      soft: '#faebc8',
    }),
    kind: Object.freeze({
      label: '温柔',
      color: '#dc8da8',
      light: '#ffd0dc',
      center: '#f8cc68',
      soft: '#fae0e7',
    }),
    life: Object.freeze({
      label: '日常',
      color: '#7b9bd0',
      light: '#c8dbf5',
      center: '#f6cb6b',
      soft: '#e0eaf7',
    }),
  });

  const CATEGORY_ORDER = Object.freeze(['study', 'create', 'body', 'kind', 'life']);

  function newId() {
    if (root.crypto && typeof root.crypto.randomUUID === 'function') {
      return root.crypto.randomUUID();
    }
    return 'w-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 10);
  }

  /** Collapse whitespace so a win always fits comfortably in the garden. */
  function normalizeText(value) {
    if (typeof value !== 'string') return '';
    return value.replace(/\s+/g, ' ').trim();
  }

  function isKnownCategory(value) {
    return typeof value === 'string' && Object.prototype.hasOwnProperty.call(CATEGORIES, value);
  }

  function isSafeId(value) {
    return typeof value === 'string' && /^[A-Za-z0-9_-]{1,80}$/.test(value);
  }

  /**
   * Turn raw input from a person into a safe, storable entry.
   * Throws errors with stable codes for the UI to translate.
   */
  function createEntry(text, category, now, id) {
    const clean = normalizeText(text);
    if (!clean) {
      const empty = new Error('EMPTY_TEXT');
      empty.code = 'EMPTY_TEXT';
      throw empty;
    }
    if (clean.length > MAX_TEXT_LENGTH) {
      const long = new Error('TEXT_TOO_LONG');
      long.code = 'TEXT_TOO_LONG';
      throw long;
    }
    const date = now instanceof Date ? now : new Date(now == null ? Date.now() : now);
    if (Number.isNaN(date.getTime())) {
      const bad = new Error('INVALID_DATE');
      bad.code = 'INVALID_DATE';
      throw bad;
    }
    return {
      id: isSafeId(id) ? id : newId(),
      text: clean,
      category: isKnownCategory(category) ? category : 'life',
      createdAt: date.toISOString(),
    };
  }

  /** Validate one record from storage or from an imported backup. */
  function normalizeEntry(raw) {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
    let entry;
    try {
      entry = createEntry(raw.text, raw.category, raw.createdAt, raw.id);
    } catch (_) {
      return null;
    }
    return entry;
  }

  /**
   * Parse a Tiny Wins export. Accepts either the exported object or a plain
   * array of entries so backups are forgiving to read.
   * Returns { entries, skipped, total }. Throws Error.code=INVALID_JSON or
   * INVALID_FORMAT when the whole file is unusable.
   */
  function parseImport(rawText) {
    let parsed;
    try {
      parsed = JSON.parse(rawText);
    } catch (_) {
      const bad = new Error('INVALID_JSON');
      bad.code = 'INVALID_JSON';
      throw bad;
    }

    let source;
    if (Array.isArray(parsed)) {
      source = parsed;
    } else if (parsed && Array.isArray(parsed.entries)) {
      if (parsed.app && parsed.app !== APP_NAME) {
        const wrong = new Error('INVALID_FORMAT');
        wrong.code = 'INVALID_FORMAT';
        throw wrong;
      }
      source = parsed.entries;
    } else {
      const wrong = new Error('INVALID_FORMAT');
      wrong.code = 'INVALID_FORMAT';
      throw wrong;
    }

    if (source.length > MAX_IMPORT_ENTRIES) {
      const huge = new Error('TOO_MANY_ENTRIES');
      huge.code = 'TOO_MANY_ENTRIES';
      throw huge;
    }

    const entries = [];
    const seen = new Set();
    let skipped = 0;
    for (const raw of source) {
      const entry = normalizeEntry(raw);
      if (!entry || seen.has(entry.id)) {
        skipped += 1;
        continue;
      }
      seen.add(entry.id);
      entries.push(entry);
    }
    return { entries: entries, skipped: skipped, total: source.length };
  }

  /** Add only entries whose ids are not already in the garden. */
  function mergeEntries(existing, incoming) {
    const seen = new Set(existing.map((entry) => entry.id));
    const result = existing.slice();
    for (const entry of incoming) {
      if (!entry || !isSafeId(entry.id) || seen.has(entry.id)) continue;
      seen.add(entry.id);
      result.push(entry);
    }
    return result;
  }

  function serializeBackup(entries, now) {
    const date = now instanceof Date ? now : new Date(now || Date.now());
    const sorted = entries.slice().sort(function (a, b) {
      return new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime();
    });
    return JSON.stringify(
      {
        app: APP_NAME,
        version: DATA_VERSION,
        exportedAt: date.toISOString(),
        entries: sorted,
      },
      null,
      2
    );
  }

  function dateKey(value) {
    const date = value instanceof Date ? value : new Date(value);
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const day = String(date.getDate()).padStart(2, '0');
    return year + '-' + month + '-' + day;
  }

  /**
   * Streak counts today when there is a win today. If today is still empty,
   * a streak ending yesterday stays alive until the end of today.
   */
  function calculateStats(entries, now) {
    const current = now instanceof Date ? now : new Date(now || Date.now());
    const days = new Set();
    for (const entry of entries) {
      const time = new Date(entry.createdAt).getTime();
      if (!Number.isNaN(time)) days.add(dateKey(new Date(time)));
    }

    let streak = 0;
    const cursor = new Date(current.getFullYear(), current.getMonth(), current.getDate());
    if (!days.has(dateKey(cursor))) cursor.setDate(cursor.getDate() - 1);
    while (days.has(dateKey(cursor))) {
      streak += 1;
      cursor.setDate(cursor.getDate() - 1);
    }

    let weekCount = 0;
    for (let offset = 0; offset < 7; offset += 1) {
      const day = new Date(current.getFullYear(), current.getMonth(), current.getDate() - offset);
      const key = dateKey(day);
      for (const entry of entries) {
        if (dateKey(entry.createdAt) === key) weekCount += 1;
      }
    }

    return {
      total: entries.length,
      streak: streak,
      weekCount: weekCount,
      dayCount: days.size,
    };
  }

  /** Newest first, grouped by the writer's local calendar day. */
  function groupEntriesByDay(entries) {
    const sorted = entries.slice().sort(function (a, b) {
      const diff = new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
      return diff !== 0 ? diff : a.id.localeCompare(b.id);
    });
    const groups = [];
    const byDay = new Map();
    for (const entry of sorted) {
      const key = dateKey(entry.createdAt);
      if (!byDay.has(key)) {
        const group = { date: key, entries: [] };
        byDay.set(key, group);
        groups.push(group);
      }
      byDay.get(key).entries.push(entry);
    }
    return groups;
  }

  /** The latest wins become flowers, oldest on the left and newest on the right. */
  function getFlowerEntries(entries, limit) {
    const max = limit == null ? MAX_DISPLAY_FLOWERS : limit;
    return entries
      .slice()
      .sort(function (a, b) {
        const diff = new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime();
        return diff !== 0 ? diff : a.id.localeCompare(b.id);
      })
      .slice(-max);
  }

  function demoEntries(now) {
    const current = now instanceof Date ? now : new Date(now || Date.now());
    const startOfToday = new Date(current.getFullYear(), current.getMonth(), current.getDate());
    const day = function (daysAgo, hour, minute) {
      return new Date(startOfToday.getFullYear(), startOfToday.getMonth(), startOfToday.getDate() - daysAgo, hour, minute);
    };
    const recentToday = new Date(Math.max(startOfToday.getTime() + 12 * 60000, current.getTime() - 24 * 60000));
    const earlierToday = new Date(Math.max(startOfToday.getTime() + 6 * 60000, current.getTime() - 2.5 * 3600000));

    return [
      createEntry('把一个一直没弄懂的小问题，查资料弄明白了。', 'study', recentToday, 'demo-1'),
      createEntry('认真吃了早餐，还在窗边晒了十分钟太阳。', 'life', earlierToday, 'demo-2'),
      createEntry('给脑海里的一个小念头，写下了第一行。', 'create', day(1, 22, 10), 'demo-3'),
      createEntry('放下手机，出门走了二十分钟。', 'body', day(1, 18, 30), 'demo-4'),
      createEntry('主动给很久没联系的朋友，发了一句问候。', 'kind', day(2, 20, 15), 'demo-5'),
      createEntry('关掉提醒，专注读完了二十页书。', 'study', day(3, 21, 40), 'demo-6'),
      createEntry('把乱糟糟的书桌，收拾出了一块空地。', 'life', day(4, 10, 20), 'demo-7'),
      createEntry('第一次做了那道一直想吃的菜，味道还不错。', 'create', day(6, 19, 5), 'demo-8'),
    ];
  }

  /** Small deterministic hash used to give every win its own growing shape. */
  function hashString(input) {
    let hash = 2166136261 >>> 0;
    const text = String(input);
    for (let i = 0; i < text.length; i += 1) {
      hash ^= text.charCodeAt(i);
      hash = Math.imul(hash, 16777619) >>> 0;
    }
    return hash >>> 0;
  }

  /** Tiny seeded PRNG: the same win always grows the same flower. */
  function mulberry32(seed) {
    let state = seed >>> 0;
    return function () {
      state = (state + 0x6d2b79f5) >>> 0;
      let t = state;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  const api = {
    APP_NAME: APP_NAME,
    DATA_VERSION: DATA_VERSION,
    STORAGE_KEY: STORAGE_KEY,
    MAX_TEXT_LENGTH: MAX_TEXT_LENGTH,
    MAX_DISPLAY_FLOWERS: MAX_DISPLAY_FLOWERS,
    CATEGORIES: CATEGORIES,
    CATEGORY_ORDER: CATEGORY_ORDER,
    newId: newId,
    normalizeText: normalizeText,
    isSafeId: isSafeId,
    createEntry: createEntry,
    normalizeEntry: normalizeEntry,
    parseImport: parseImport,
    mergeEntries: mergeEntries,
    serializeBackup: serializeBackup,
    dateKey: dateKey,
    calculateStats: calculateStats,
    groupEntriesByDay: groupEntriesByDay,
    getFlowerEntries: getFlowerEntries,
    demoEntries: demoEntries,
    hashString: hashString,
    mulberry32: mulberry32,
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.TinyWins = api;
})(typeof window !== 'undefined' ? window : globalThis);
