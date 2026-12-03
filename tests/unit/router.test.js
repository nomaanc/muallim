import { describe, it, afterEach } from 'node:test';
import assert from 'node:assert/strict';

import { AppRouter, parseRoute, formatRouteHash } from '../../js/core/router.js';
import { store } from '../../js/core/store.js';

describe('router.js — parseRoute() v7.0 routes', () => {
  it('parses lesson hash and query deep-links (#u5/l6, ?u=5&l=6, #u5/l6@itemKey)', () => {
    assert.deepEqual(parseRoute('#u5/l6'), { view: 'lesson', unit: 5, lesson: 6 });
    assert.deepEqual(parseRoute('', '?u=5&l=6'), { view: 'lesson', unit: 5, lesson: 6 });
    assert.deepEqual(
      parseRoute('#u5/l6@S5L6_num_s5l6_w_1'),
      { view: 'lesson', unit: 5, lesson: 6, itemKey: 'S5L6_num_s5l6_w_1' }
    );
    assert.deepEqual(
      parseRoute('#u5/l6@S5L6_num_s5l6%3A1'),
      { view: 'lesson', unit: 5, lesson: 6, itemKey: 'S5L6_num_s5l6:1' }
    );
    assert.equal(formatRouteHash(5, 6, 'S5L6_num_1'), '#u5/l6@S5L6_num_1');

    // Unit bounds clamped to [1, 7]
    assert.deepEqual(parseRoute('#u9/l2'), { view: 'lesson', unit: 7, lesson: 2 });
  });

  it('parses Model Exam routes (#exam/vol1, #exam/u4, #exam/u5, #exam/u7, #exam/custom)', () => {
    assert.deepEqual(parseRoute('#exam/vol1'), { view: 'exam', examId: 'vol1' });
    assert.deepEqual(parseRoute('#exam/u4'), { view: 'exam', examId: 'u4' });
    assert.deepEqual(parseRoute('#exam/u5'), { view: 'exam', examId: 'u5' });
    assert.deepEqual(parseRoute('#exam/u7'), { view: 'exam', examId: 'u7' });
    assert.deepEqual(parseRoute('#exam/custom'), { view: 'exam', examId: 'custom' });
    assert.equal(parseRoute('#exam/unknown'), null);
  });

  it('parses Mushaf Showcase (#mushaf-check) and Spiral Explorer (#spiral, #spiral/p3, #spiral/root/...)', () => {
    assert.deepEqual(parseRoute('#mushaf-check'), { view: 'mushaf-check' });
    assert.deepEqual(parseRoute('#spiral'), { view: 'spiral' });
    assert.deepEqual(parseRoute('#spiral/p3'), { view: 'spiral', pillar: 3 });
    assert.deepEqual(
      parseRoute('#spiral/root/%D8%B9%20%D8%A8%20%D8%AF'),
      { view: 'spiral', root: 'ع ب د' }
    );
  });

  it('parses modal shortcuts (#bookmarks, #favourites) and returns null for unknown routes', () => {
    assert.deepEqual(parseRoute('#bookmarks'), { view: 'bookmarks' });
    assert.deepEqual(parseRoute('#favourites'), { view: 'favourites' });
    assert.deepEqual(parseRoute('#favorites'), { view: 'favourites' });
    assert.equal(parseRoute(''), null);
    assert.equal(parseRoute('#nonexistent'), null);
  });
});

describe('AppRouter.init() — auto-open bookmark on bare URL', () => {
  const prevWindow = globalThis.window;
  const prevHistory = globalThis.history;
  const prevBookmark = store.bookmark;

  afterEach(() => {
    globalThis.window = prevWindow;
    globalThis.history = prevHistory;
    store.bookmark = prevBookmark;
  });

  function setupBrowserMock(hash = '', search = '') {
    let replacedUrl = null;
    globalThis.window = /** @type {any} */ ({
      location: { hash, search, pathname: '/index.html' },
      addEventListener() {}
    });
    globalThis.history = /** @type {any} */ ({
      replaceState(_state, _title, url) {
        replacedUrl = url;
      }
    });
    return () => replacedUrl;
  }

  it('opens saved bookmark lesson and itemKey when landing on a bare URL', () => {
    const getReplaced = setupBrowserMock('', '');
    store.bookmark = {
      lessonKey: 'S5L6',
      stage: 5,
      lesson: 6,
      itemId: 'S5L6_num_41',
      arabic: 'قُلْ'
    };

    const router = new AppRouter(() => {}, () => {});
    const resolved = router.init();
    assert.deepEqual(resolved, {
      view: 'lesson',
      unit: 5,
      lesson: 6,
      itemKey: 'S5L6_num_41',
      explicit: false
    });
    assert.equal(getReplaced(), '/index.html#u5/l6@S5L6_num_41');
  });

  it('falls back to Unit 1 Lesson 1 on bare URL when no bookmark is saved', () => {
    const getReplaced = setupBrowserMock('', '');
    store.bookmark = null;

    const router = new AppRouter(() => {}, () => {});
    const resolved = router.init();
    assert.deepEqual(resolved, {
      view: 'lesson',
      unit: 1,
      lesson: 1,
      explicit: false
    });
    assert.equal(getReplaced(), '/index.html#u1/l1');
  });

  it('respects explicit URL hash over saved bookmark', () => {
    setupBrowserMock('#u2/l3', '');
    store.bookmark = {
      lessonKey: 'S5L6',
      stage: 5,
      lesson: 6,
      itemId: 'S5L6_num_41',
      arabic: 'قُلْ'
    };

    const router = new AppRouter(() => {}, () => {});
    const resolved = router.init();
    assert.deepEqual(resolved, {
      view: 'lesson',
      unit: 2,
      lesson: 3,
      explicit: true
    });
  });
});
