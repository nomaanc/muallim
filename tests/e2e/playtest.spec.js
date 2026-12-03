// @ts-check
import { test, expect } from '@playwright/test';

/**
 * Attach console error and uncaught pageerror collectors to a Playwright page.
 * @param {import('@playwright/test').Page} page
 */
function trackPageErrors(page) {
  /** @type {string[]} */
  const errors = [];
  page.on('console', (msg) => {
    if (msg.type() === 'error') errors.push(`console.error: ${msg.text()}`);
  });
  page.on('pageerror', (err) => {
    errors.push(`pageerror: ${err.message}`);
  });
  return errors;
}

test.describe("Muallim ul-Qur'an v7.0 E2E Playtest Suite", () => {

  test('Flow 1: App boot & all 7 units load cleanly (RTL grids + grammar visual mount)', async ({ page }) => {
    const errors = trackPageErrors(page);

    await page.goto('./index.html');
    await expect(page).toHaveTitle(/Muallim/);
    await expect(page.locator('.lesson-banner-title')).toBeVisible();
    await expect(page.locator('dialog')).toHaveCount(5);

    // Verify all 7 units load cleanly with bidi grids and visual mount
    const unitChecks = [
      { hash: '#u1/l1', label: /Unit 1.*Lesson 1/ },
      { hash: '#u2/l1', label: /Unit 2.*Lesson 1/ },
      { hash: '#u3/l1', label: /Unit 3.*Lesson 1/ },
      { hash: '#u4/l1', label: /Unit 4.*Lesson 1/ },
      { hash: '#u5/l6', label: /Unit 5.*Lesson 6/ },
      { hash: '#u6/l1', label: /Unit 6.*Lesson 1/ },
      { hash: '#u7/l6', label: /Unit 7.*Lesson 6/ },
    ];

    for (const check of unitChecks) {
      await page.goto(`./index.html${check.hash}`);
      await expect(page.locator('#current-lesson-label')).toHaveText(check.label);
      await expect(page.locator('#lesson-content-mount .bidi-grid').first()).toBeVisible();
      await expect(page.locator('#grammar-visual-mount')).toBeAttached();
    }

    // Verify S7L6 scan-exact 3-column grids render all 43 cards (37 p. 126 verb pairs + 6 p. 131 أَرَأَيْتَ pairs)
    await expect(page.locator('#lesson-content-mount .bidi-grid.cols-3 .vocab-card')).toHaveCount(43);

    // Verify S5L6 RTL order (first 4 cards)
    await page.goto('./index.html#u5/l6');
    await expect(page.locator('#current-lesson-label')).toHaveText(/Unit 5.*Lesson 6/);
    const firstCards = await page.evaluate(() => {
      const grids = Array.from(document.querySelectorAll('#lesson-content-mount .bidi-grid'));
      const g59 = grids.find((g) => g.querySelectorAll('.vocab-card').length === 59);
      return g59
        ? Array.from(g59.querySelectorAll('.vocab-card .arabic-text'))
            .slice(0, 4)
            .map((el) => (el.textContent || '').trim())
        : [];
    });
    expect(firstCards.length).toBe(4);
    expect(firstCards[0]).toContain('رَبٌّ');
    expect(firstCards[1]).toContain('حِسَاب');
    expect(firstCards[2]).toContain('ظُلْم');
    expect(firstCards[3]).toContain('لِبَاس');

    // Verify grammar visual actually mounts content on Unit 1 Lesson 12 (Harf-e-Atf)
    await page.goto('./index.html#u1/l12');
    await expect(page.locator('#grammar-visual-mount')).not.toBeEmpty();

    expect(errors).toEqual([]);
  });

  test('Flow 2: URL deep-linking (#u5/l6, ?u=5&l=6), back/forward history & Resume banner', async ({ page }) => {
    const errors = trackPageErrors(page);

    // Query param deep link normalizes to hash
    await page.goto('./index.html?u=5&l=6');
    await expect(page.locator('#current-lesson-label')).toHaveText(/Unit 5.*Lesson 6/);
    await expect.poll(() => page.evaluate(() => window.location.hash)).toBe('#u5/l6');

    // Navigate via next lesson button so history pushes #u5/l7
    await page.keyboard.press('ArrowRight');
    await expect(page.locator('#current-lesson-label')).toHaveText(/Unit 5.*Lesson 7/);
    await expect.poll(() => page.evaluate(() => window.location.hash)).toBe('#u5/l7');

    // Browser Back -> #u5/l6, Forward -> #u5/l7
    await page.goBack();
    await expect(page.locator('#current-lesson-label')).toHaveText(/Unit 5.*Lesson 6/);
    await page.goForward();
    await expect(page.locator('#current-lesson-label')).toHaveText(/Unit 5.*Lesson 7/);

    // Landing on bare URL shows Resume Where You Left Off banner for Unit 5 Lesson 7
    await page.goto('./index.html');
    const banner = page.locator('.resume-banner');
    await expect(banner).toBeVisible();
    await expect(banner).toContainText(/Unit 5.*Lesson 7/);

    // Clicking Resume jumps back to Unit 5 Lesson 7 and clears banner
    await page.locator('#btn-resume-go').click();
    await expect(page.locator('#current-lesson-label')).toHaveText(/Unit 5.*Lesson 7/);
    await expect(banner).toHaveCount(0);

    expect(errors).toEqual([]);
  });

  test('Flow 3: 3 calibrated reading themes (parchment, night, sepia) + legacy light/dark migration', async ({ page }) => {
    const errors = trackPageErrors(page);

    // Legacy 'dark' migrates to 'night' on boot
    await page.addInitScript(() => {
      if (!sessionStorage.getItem('theme_seeded')) {
        localStorage.setItem('muallim_theme', 'dark');
        sessionStorage.setItem('theme_seeded', '1');
      }
    });
    await page.goto('./index.html#u1/l1');
    await expect.poll(() => page.evaluate(() => document.documentElement.getAttribute('data-theme'))).toBe('night');

    // Legacy 'light' migrates to 'parchment'
    await page.evaluate(() => localStorage.setItem('muallim_theme', 'light'));
    await page.reload();
    await expect.poll(() => page.evaluate(() => document.documentElement.getAttribute('data-theme'))).toBe('parchment');

    // Switch through all 3 themes via Settings dialog
    await page.locator('#btn-open-settings').click();
    await expect(page.locator('#settings-dialog')).toBeVisible();

    for (const theme of ['night', 'sepia', 'parchment']) {
      await page.locator(`[data-set-theme="${theme}"]`).click();
      const active = await page.evaluate(() => document.documentElement.getAttribute('data-theme'));
      expect(active).toBe(theme);
    }

    await page.locator('[data-close-dialog="settings-dialog"]').click();
    expect(errors).toEqual([]);
  });

  test('Flow 4: All 4 languages (hinglish, en, ur with dir="rtl", hi)', async ({ page }) => {
    const errors = trackPageErrors(page);

    await page.goto('./index.html#u5/l6');
    await expect(page.locator('.lesson-banner-title')).toBeVisible();

    await page.locator('#btn-open-settings').click();
    await expect(page.locator('#settings-dialog')).toBeVisible();

    const langOpts = await page.locator('#setting-lang-select option').evaluateAll((o) =>
      o.map((x) => /** @type {HTMLOptionElement} */ (x).value)
    );
    expect(langOpts).toEqual(['hinglish', 'en', 'ur', 'hi']);

    const firstGloss = page.locator('#lesson-content-mount .gloss-text').first();

    await page.locator('#setting-lang-select').selectOption('en');
    await expect(firstGloss).toHaveAttribute('dir', 'ltr');
    const enText = (await firstGloss.textContent()) || '';
    expect(enText.trim().length).toBeGreaterThan(0);

    await page.locator('#setting-lang-select').selectOption('ur');
    await expect(firstGloss).toHaveAttribute('dir', 'rtl');
    const urText = (await firstGloss.textContent()) || '';
    expect(/[\u0600-\u06FF]/.test(urText)).toBe(true);

    await page.locator('#setting-lang-select').selectOption('hi');
    await expect(firstGloss).toHaveAttribute('dir', 'ltr');
    const hiText = (await firstGloss.textContent()) || '';
    expect(/[\u0900-\u097F]/.test(hiText)).toBe(true);

    await page.locator('#setting-lang-select').selectOption('hinglish');
    await expect(firstGloss).toHaveAttribute('dir', 'ltr');

    await page.locator('[data-close-dialog="settings-dialog"]').click();
    expect(errors).toEqual([]);
  });

  test('Flow 5: Student Mode tap-to-peek & Space reveal with zero layout shift (CLS < 0.05)', async ({ page }) => {
    const errors = trackPageErrors(page);

    await page.goto('./index.html#u5/l6');
    await expect(page.locator('.lesson-banner-title')).toBeVisible();

    // Install PerformanceObserver for layout-shift before toggling Student Mode
    await page.evaluate(() => {
      /** @type {any} */ (window).__clsTotal = 0;
      if ('PerformanceObserver' in window) {
        const obs = new PerformanceObserver((list) => {
          for (const entry of list.getEntries()) {
            const ls = /** @type {any} */ (entry);
            if (!ls.hadRecentInput) {
              /** @type {any} */ (window).__clsTotal += ls.value || 0;
            }
          }
        });
        obs.observe({ type: 'layout-shift', buffered: false });
      }
    });

    await page.locator('#btn-header-mode').click();
    await expect.poll(() => page.evaluate(() => document.documentElement.getAttribute('data-mode'))).toBe('student');

    // Measure first card height before & after tap-to-peek
    const firstGloss = page.locator('#lesson-content-mount .gloss-box').first();
    const boxBefore = await firstGloss.boundingBox();
    await firstGloss.click();
    await expect(firstGloss).toHaveClass(/is-peeked/);
    const boxAfter = await firstGloss.boundingBox();
    expect(boxBefore && boxAfter ? Math.abs(boxAfter.height - boxBefore.height) : 0).toBeLessThanOrEqual(1);

    // Blur focused gloss-box so global Space reveals all glosses, second Space hides them
    await page.evaluate(() => {
      if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
    });
    await page.keyboard.press('Space');
    const allPeeked = await page.evaluate(() => {
      const boxes = Array.from(document.querySelectorAll('#lesson-content-mount .gloss-box'));
      return boxes.length > 0 && boxes.every((b) => b.classList.contains('is-peeked'));
    });
    expect(allPeeked).toBe(true);

    await page.keyboard.press('Space');
    const nonePeeked = await page.evaluate(() => {
      const boxes = Array.from(document.querySelectorAll('#lesson-content-mount .gloss-box'));
      return boxes.length > 0 && boxes.every((b) => !b.classList.contains('is-peeked'));
    });
    expect(nonePeeked).toBe(true);

    const cls = await page.evaluate(() => /** @type {any} */ (window).__clsTotal || 0);
    expect(cls).toBeLessThan(0.05);
    expect(errors).toEqual([]);
  });

  test('Flow 6: Daily study streak, lesson completion & unit mastery ring persist across reload', async ({ page }) => {
    const errors = trackPageErrors(page);

    await page.goto('./index.html#u5/l6');
    await expect(page.locator('#btn-toggle-complete')).toBeVisible();

    await page.locator('#btn-toggle-complete').click();
    await expect(page.locator('#streak-count-val')).toHaveText('1d');
    await expect(page.locator('#btn-toggle-complete')).toHaveAttribute('aria-pressed', 'true');
    await expect(page.locator('.mastery-ring-sub').first()).toHaveText('1/23');

    await page.reload();
    await expect(page.locator('#streak-count-val')).toHaveText('1d');
    await expect(page.locator('#btn-toggle-complete')).toHaveAttribute('aria-pressed', 'true');
    await expect(page.locator('.mastery-ring-sub').first()).toHaveText('1/23');

    expect(errors).toEqual([]);
  });

  test('Flow 7: Leitner 5-box SRS flashcard drill (flip + rating updates box counts)', async ({ page }) => {
    const errors = trackPageErrors(page);

    await page.goto('./index.html#u1/l1');
    await expect(page.locator('.lesson-banner-title')).toBeVisible();

    await page.locator('#btn-header-drill').click();
    await expect(page.locator('#drill-dialog')).toBeVisible();
    await expect(page.locator('.srs-box-cell')).toHaveCount(5);

    // Start Smart SRS Review
    await page.locator('#btn-start-srs').click();
    await expect(page.locator('#drill-card-surface')).toBeVisible();

    // Flip card using Reveal button and rate 'Good' (+1 Box -> Box 2)
    await page.locator('#drill-reveal-btn').click();
    await expect(page.locator('.drill-gloss')).toBeVisible();
    await page.locator('[data-rate="good"]').click();

    // Return to Decks and verify Box 2 count is now 1
    await page.locator('#drill-end-btn').click();
    const boxCounts = await page.locator('.srs-box-num').allTextContents();
    expect(boxCounts.length).toBe(5);
    expect(Number(boxCounts[1])).toBeGreaterThanOrEqual(1);

    await page.locator('[data-close-dialog="drill-dialog"]').click();
    expect(errors).toEqual([]);
  });

  test('Flow 8: Units 5-7 interactive Root-and-Affix Morphology Builder drill', async ({ page }) => {
    const errors = trackPageErrors(page);

    for (const hash of ['#u5/l6', '#u6/l1', '#u7/l1']) {
      await page.goto(`./index.html${hash}`);
      await expect(page.locator('#btn-open-morph')).toBeVisible();
      await page.locator('#btn-open-morph').click();
      await expect(page.locator('#practice-dialog')).toBeVisible();
      await expect(page.locator('.morph-stage')).toBeVisible();
      await page.locator('#morph-check-btn').click();
      await expect(page.locator('.quiz-explanation')).toBeVisible();
      await page.locator('[data-close-dialog="practice-dialog"]').click();
    }

    expect(errors).toEqual([]);
  });

  test('Flow 9: Practice Quiz flow & scorecard rendering', async ({ page }) => {
    const errors = trackPageErrors(page);

    await page.goto('./index.html#u5/l6');
    await page.locator('#btn-open-practice').click();
    await expect(page.locator('#practice-dialog')).toBeVisible();

    for (let i = 0; i < 5; i++) {
      await page.locator('.quiz-option-btn').first().click();
      await page.locator('#quiz-next-btn').click();
    }
    await expect(page.locator('#quiz-scorecard-view')).toBeVisible();
    await expect(page.locator('#quiz-scorecard-view .scorecard-ring')).toBeVisible();

    await page.locator('[data-close-dialog="practice-dialog"]').click();
    expect(errors).toEqual([]);
  });

  test('Flow 10: Quick Search (/ shortcut + Esc close) & keyboard lesson navigation (ArrowLeft/ArrowRight)', async ({ page }) => {
    const errors = trackPageErrors(page);

    await page.goto('./index.html#u1/l2');
    await expect(page.locator('#current-lesson-label')).toHaveText(/Unit 1.*Lesson 2/);

    // '/' opens Quick Search
    await page.keyboard.press('/');
    await expect(page.locator('#search-dialog')).toBeVisible();
    await page.locator('#search-input').fill('kitab');
    await expect(page.locator('#search-results-mount .search-result-item').first()).toBeVisible();

    // Esc closes Quick Search
    await page.keyboard.press('Escape');
    await expect(page.locator('#search-dialog')).not.toBeVisible();

    // ArrowRight -> Unit 1 Lesson 3, ArrowLeft -> Unit 1 Lesson 2
    await page.keyboard.press('ArrowRight');
    await expect(page.locator('#current-lesson-label')).toHaveText(/Unit 1.*Lesson 3/);
    await page.keyboard.press('ArrowLeft');
    await expect(page.locator('#current-lesson-label')).toHaveText(/Unit 1.*Lesson 2/);

    expect(errors).toEqual([]);
  });

  test('Flow 11: Surah:Ayah citation badge + Qari audio request (everyayah.com) + offline Web Speech TTS fallback', async ({ page }) => {
    const errors = trackPageErrors(page);

    /** @type {string[]} */
    const qariUrls = [];
    await page.route('https://everyayah.com/**', async (route) => {
      qariUrls.push(route.request().url());
      await route.fulfill({
        status: 200,
        contentType: 'audio/mpeg',
        body: Buffer.alloc(0),
      });
    });

    await page.addInitScript(() => {
      /** @type {any} */ (window).__ttsCalls = [];
      if ('speechSynthesis' in window) {
        window.speechSynthesis.speak = (utterance) => {
          /** @type {any} */ (window).__ttsCalls.push({
            text: utterance.text,
            lang: utterance.lang,
          });
        };
      }
    });

    await page.goto('./index.html#u5/l1');
    const refBadge = page.locator('#lesson-content-mount .ref-badge-btn').first();
    await expect(refBadge).toBeVisible();
    await expect(refBadge).toHaveText(/\d+:\d+/);

    // 1. Clicking the normal speaker icon uses browser Arabic TTS directly (does NOT call everyayah.com)
    const speakerBtn = refBadge.locator('xpath=ancestor::article').locator('[data-action="play-tts"]').first();
    await speakerBtn.click();
    await expect.poll(() => page.evaluate(() => /** @type {any} */ (window).__ttsCalls.length)).toBeGreaterThanOrEqual(1);
    expect(qariUrls.length).toBe(0);

    // 2. Clicking the Surah:Ayah citation badge requests Qari Mishary Alafasy MP3 from everyayah.com
    await refBadge.click();
    await expect.poll(() => qariUrls.length).toBeGreaterThanOrEqual(1);
    expect(qariUrls[0]).toMatch(/^https:\/\/everyayah\.com\/data\/Alafasy_128kbps\/\d{6}\.mp3$/);

    const ttsCall = await page.evaluate(() => /** @type {any} */ (window).__ttsCalls[0]);
    expect(ttsCall.lang).toBe('ar-SA');
    expect(ttsCall.text.length).toBeGreaterThan(0);

    expect(errors).toEqual([]);
  });

  test('Flow 12: Mobile 390x844 viewport has zero horizontal overflow & thumb-friendly bottom bar visible', async ({ page }) => {
    const errors = trackPageErrors(page);

    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('./index.html#u5/l6');
    await expect(page.locator('.lesson-banner-title')).toBeVisible();

    const overflow = await page.evaluate(() => ({
      scrollWidth: document.documentElement.scrollWidth,
      innerWidth: window.innerWidth,
    }));
    expect(overflow.scrollWidth).toBeLessThanOrEqual(overflow.innerWidth);
    await expect(page.locator('.mobile-bottom-bar')).toBeVisible();
    await expect(page.locator('#mbar-prev')).toBeVisible();
    await expect(page.locator('#mbar-next')).toBeVisible();

    expect(errors).toEqual([]);
  });

  test('Flow 13: Service Worker muallim-v7.x cache registration & offline per-lesson chunk serving', async ({ page, context }) => {
    const errors = trackPageErrors(page);

    await page.goto('./index.html#u1/l1');
    await expect(page.locator('.lesson-banner-title')).toBeVisible();

    // Wait for SW registration & v7.x app-shell cache population
    await expect.poll(async () => {
      return await page.evaluate(async () => {
        if (!('serviceWorker' in navigator) || !('caches' in window)) return false;
        await navigator.serviceWorker.ready;
        const keys = await caches.keys();
        const v7Key = keys.find(k => /^muallim-v7\.\d+\.\d+-cache$/.test(k));
        if (!v7Key) return false;
        const cache = await caches.open(v7Key);
        const cachedIndex = await cache.match('./index.html');
        return Boolean(cachedIndex);
      });
    }, { timeout: 10000 }).toBe(true);

    // Reload once so the active SW controls the page and caches ./data/lessons/s1l1.json on fetch
    await page.reload();
    await expect(page.locator('.lesson-banner-title')).toBeVisible();
    await expect.poll(async () => {
      return await page.evaluate(async () => {
        const keys = await caches.keys();
        const v7Key = keys.find(k => /^muallim-v7\.\d+\.\d+-cache$/.test(k));
        if (!v7Key) return false;
        const cache = await caches.open(v7Key);
        return Boolean(await cache.match('./data/lessons/s1l1.json'));
      });
    }, { timeout: 10000 }).toBe(true);

    // Go offline and verify lesson & assets still render cleanly from SW cache
    await context.setOffline(true);
    await page.reload();
    await expect(page.locator('.lesson-banner-title')).toBeVisible();
    await expect(page.locator('#lesson-content-mount .vocab-card').first()).toBeVisible();
    await context.setOffline(false);

    expect(errors).toEqual([]);
  });

  test('Flow 14: Zero teacher/admin/ustaad/broadcast UI elements present', async ({ page }) => {
    const errors = trackPageErrors(page);

    await page.goto('./index.html#u1/l1');
    await expect(page.locator('.lesson-banner-title')).toBeVisible();

    const leaked = await page.evaluate(() => {
      const html = document.documentElement.innerHTML;
      const checks = [
        { name: 'teacher.html', hit: /teacher\.html/i.test(html) },
        { name: 'admin.html', hit: /admin\.html/i.test(html) },
        { name: 'ustaad', hit: /\bustaad\b/i.test(html) },
        { name: 'broadcast', hit: /\bbroadcast\b/i.test(html) },
        { name: 'grammar-visuals.js', hit: /grammar-visuals\.js/i.test(html) },
      ];
      return checks.filter((c) => c.hit).map((c) => c.name);
    });
    expect(leaked).toEqual([]);
    expect(errors).toEqual([]);
  });

  test('Flow 15: U5L15 & U5L16 render hero markup and concept SVG without raw HTML + mobile SVG lightbox', async ({ page }) => {
    const errors = trackPageErrors(page);
    await page.setViewportSize({ width: 390, height: 844 });

    await page.goto('./index.html#u5/l15');
    await expect(page.locator('.hero-arabic')).toBeVisible();
    const heroText = await page.locator('.hero-arabic').textContent();
    expect(heroText || '').not.toContain('<span');
    expect(await page.locator('.hero-arabic .arabic-root').count()).toBeGreaterThan(0);

    const ruleText = await page.locator('.rule-card').first().textContent();
    expect(ruleText || '').not.toContain('<svg');
    await expect(page.locator('.concept-svg-card svg').first()).toBeVisible();

    // Expand SVG lightbox and close cleanly
    await page.locator('[data-action="expand-svg"]').first().click();
    await expect(page.locator('#svg-lightbox-overlay svg')).toBeVisible();
    await page.locator('.svg-lightbox-close').click();
    await expect(page.locator('#svg-lightbox-overlay')).toHaveCount(0);

    // Zero horizontal page overflow at 390px
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth);
    expect(overflow).toBe(false);
    expect(errors).toEqual([]);
  });

  // ── New v7.0 Flows (a)–(j) ──

  test('Flow 16 (a): Per-lesson < 350 KB chunk loading without downloading data/unit*.json', async ({ page }) => {
    const errors = trackPageErrors(page);
    /** @type {Array<{url: string, size: number}>} */
    const chunkResponses = [];
    /** @type {string[]} */
    const unitResponses = [];

    page.on('response', (res) => {
      const url = res.url();
      if (/\/data\/unit\d+\.json$/i.test(url)) {
        unitResponses.push(url);
      }
    });

    const targets = [
      { hash: '#u1/l1', chunkRe: /\/data\/lessons\/s1l1\.json$/i, label: 'Unit 1, Lesson 1' },
      { hash: '#u5/l6', chunkRe: /\/data\/lessons\/s5l6\.json$/i, label: 'Unit 5, Lesson 6' },
      { hash: '#u7/l6', chunkRe: /\/data\/lessons\/s7l6\.json$/i, label: 'Unit 7, Lesson 6' }
    ];

    for (const target of targets) {
      const respPromise = page.waitForResponse((r) => target.chunkRe.test(r.url()) && r.status() === 200);
      await page.goto(`./index.html${target.hash}`);
      const resp = await respPromise;
      const body = await resp.body();
      chunkResponses.push({ url: resp.url(), size: body.length });
      await expect(page.locator('#current-lesson-label')).toContainText(target.label);
      await expect(page.locator('#lesson-content-mount .vocab-card').first()).toBeVisible();
    }

    expect(unitResponses).toEqual([]);
    expect(chunkResponses.length).toBeGreaterThanOrEqual(3);
    for (const c of chunkResponses) {
      expect(c.size).toBeGreaterThan(0);
      expect(c.size).toBeLessThan(350 * 1024);
    }
    expect(errors).toEqual([]);
  });

  test('Flow 17 (b): Unloaded-unit search for kitab, namaz, subhan & Devanagari Hindi across units', async ({ page }) => {
    const errors = trackPageErrors(page);
    /** @type {string[]} */
    const unitResponses = [];

    page.on('response', (res) => {
      if (/\/data\/unit\d+\.json$/i.test(res.url())) {
        unitResponses.push(res.url());
      }
    });

    await page.goto('./index.html#u1/l1');
    await expect(page.locator('.lesson-banner-title')).toBeVisible();

    await page.keyboard.press('/');
    await expect(page.locator('#search-dialog')).toBeVisible();

    for (const query of ['kitab', 'namaz', 'subhan']) {
      await page.locator('#search-input').fill(query);
      await expect(page.locator('#search-results-mount .search-result-item').first()).toBeVisible();
    }

    // Devanagari Hindi query matching الْكِتَاب / كِتَاب across units
    await page.locator('#search-input').fill('किताब');
    const firstResult = page.locator('#search-results-mount .search-result-item').first();
    await expect(firstResult).toBeVisible();
    const allTexts = await page.locator('#search-results-mount .search-result-ar').allTextContents();
    expect(allTexts.some(t => t.includes('كِتَاب') || t.includes('الْكِتَاب'))).toBe(true);

    // Must not have triggered any monolithic unit*.json downloads during search
    expect(unitResponses).toEqual([]);

    // Jump to a search result in another unit
    const crossUnitResult = page.locator('#search-results-mount .search-result-item:not([data-jump-unit="1"])').first();
    if (await crossUnitResult.count() > 0) {
      const targetUnit = await crossUnitResult.getAttribute('data-jump-unit');
      await crossUnitResult.click();
      await expect(page.locator('#current-lesson-label')).toContainText(new RegExp(`Unit ${targetUnit},`));
    } else {
      await page.keyboard.press('Escape');
    }

    expect(errors).toEqual([]);
  });

  test('Flow 18 (c): Unit 4 paired cards hide .gloss-box in Student Mode + tap-to-peek reveal', async ({ page }) => {
    const errors = trackPageErrors(page);

    await page.goto('./index.html#u4/l10');
    const pairedCard = page.locator('#lesson-content-mount .paired-card').first();
    await expect(pairedCard).toBeVisible();

    await page.locator('#btn-header-mode').click();
    await expect.poll(() => page.evaluate(() => document.documentElement.getAttribute('data-mode'))).toBe('student');

    const glossBox = pairedCard.locator('.gloss-box');
    const glossContent = glossBox.locator('.gloss-content');
    await expect(glossContent).toHaveCSS('visibility', 'hidden');
    await expect(glossContent).toHaveCSS('opacity', '0');

    await glossBox.click();
    await expect(glossBox).toHaveClass(/is-peeked/);
    await expect(glossContent).toHaveCSS('visibility', 'visible');
    await expect(glossContent).toHaveCSS('opacity', '1');

    expect(errors).toEqual([]);
  });

  test('Flow 19 (d): / Clause-by-Clause Stepper interaction on slash-segmented items', async ({ page }) => {
    const errors = trackPageErrors(page);

    await page.goto('./index.html#u5/l23');
    const stepper = page.locator('#lesson-content-mount .clause-stepper').first();
    await expect(stepper).toBeVisible();

    const countLabel = stepper.locator('.clause-stepper-count');
    const initialCountText = (await countLabel.textContent()) || '';
    expect(initialCountText).toMatch(/\d+ clauses/);

    // Click first clause chip -> activates clause 1 and reveals translation chip
    const firstChip = stepper.locator('.clause-chip').first();
    await firstChip.click();
    await expect(firstChip).toHaveClass(/is-active/);
    await expect(firstChip).toHaveAttribute('aria-pressed', 'true');
    await expect(countLabel).toHaveText(/^Clause 1 of \d+$/);

    const firstTrChip = stepper.locator('.clause-tr-chip').first();
    if (await firstTrChip.count() > 0) {
      await expect(firstTrChip).toHaveClass(/is-revealed/);
      await expect(firstTrChip).toHaveClass(/is-active/);
    }

    // Step Clause button advances to Clause 2
    await stepper.locator('[data-action="clause-next"]').click();
    await expect(countLabel).toHaveText(/^Clause 2 of \d+$/);

    expect(errors).toEqual([]);
  });

  test('Flow 20 (e): Zero scroll-yank (window.scrollY preserved) on Mark Complete, Star & Bookmark', async ({ page }) => {
    const errors = trackPageErrors(page);

    await page.goto('./index.html#u5/l6');
    await expect(page.locator('#btn-toggle-complete')).toBeVisible();

    // 1. Scroll down modestly while #btn-toggle-complete stays in viewport, then click it
    await page.evaluate(() => window.scrollTo(0, 90));
    const yBeforeComplete = await page.evaluate(() => window.scrollY);
    expect(yBeforeComplete).toBeGreaterThanOrEqual(80);

    await page.locator('#btn-toggle-complete').click();
    await expect(page.locator('#btn-toggle-complete')).toHaveAttribute('aria-pressed', 'true');
    const yAfterComplete = await page.evaluate(() => window.scrollY);
    expect(Math.abs(yAfterComplete - yBeforeComplete)).toBeLessThanOrEqual(2);

    // 2. Scroll to a card much lower on the page and click Star + Bookmark
    const lowerCard = page.locator('#lesson-content-mount .vocab-card').nth(12);
    await lowerCard.scrollIntoViewIfNeeded();
    const yBeforeCard = await page.evaluate(() => window.scrollY);
    expect(yBeforeCard).toBeGreaterThan(200);

    const starBtn = lowerCard.locator('[data-action="toggle-star"]');
    await starBtn.click();
    await expect(starBtn).toHaveClass(/starred/);
    const yAfterStar = await page.evaluate(() => window.scrollY);
    expect(Math.abs(yAfterStar - yBeforeCard)).toBeLessThanOrEqual(2);

    const bmBtn = lowerCard.locator('[data-action="toggle-bookmark"]');
    await bmBtn.click();
    await expect(bmBtn).toHaveClass(/bookmarked/);
    const yAfterBm = await page.evaluate(() => window.scrollY);
    expect(Math.abs(yAfterBm - yBeforeCard)).toBeLessThanOrEqual(2);

    expect(errors).toEqual([]);
  });

  test('Flow 21 (f): Bookmark jump + bare-URL auto-open scroll + #bookmarks & #favourites shortcuts', async ({ page }) => {
    const errors = trackPageErrors(page);

    await page.goto('./index.html#u5/l6');
    const targetCard = page.locator('#lesson-content-mount .vocab-card').nth(40);
    await targetCard.scrollIntoViewIfNeeded();
    await expect(targetCard).toBeVisible();
    const cardKey = await targetCard.getAttribute('data-card-key');

    await targetCard.locator('[data-action="toggle-star"]').click();
    await targetCard.locator('[data-action="toggle-bookmark"]').click();
    await expect(targetCard).toHaveClass(/is-bookmarked/);

    // Opening app on a bare URL (no hash/query) auto-opens bookmarked lesson and scrolls to card
    await page.goto('./index.html');
    await expect(page.locator('#current-lesson-label')).toHaveText(/Unit 5.*Lesson 6/);
    const autoCard = page.locator(`[data-card-key="${cardKey}"]`);
    await expect(autoCard).toHaveClass(/is-bookmarked/);
    await expect(autoCard).toBeInViewport();
    const scrollY = await page.evaluate(() => window.scrollY);
    expect(scrollY).toBeGreaterThan(100);
    await expect(page.locator('#resume-banner-mount .resume-banner')).toHaveCount(0);

    // Navigate away to Unit 1 Lesson 1
    await page.goto('./index.html#u1/l1');
    await expect(page.locator('#current-lesson-label')).toHaveText(/Unit 1.*Lesson 1/);

    // Jump via #bookmarks route
    await page.goto('./index.html#bookmarks');
    await expect(page.locator('#current-lesson-label')).toHaveText(/Unit 5.*Lesson 6/);
    const jumpedCard = page.locator(`[data-card-key="${cardKey}"]`);
    await expect(jumpedCard).toHaveClass(/is-bookmarked/);

    // Jump via #favourites route -> opens Settings dialog on Starred tab
    await page.goto('./index.html#favourites');
    await expect(page.locator('#settings-dialog')).toBeVisible();
    await expect(page.locator('#tab-settings-starred')).toHaveAttribute('aria-selected', 'true');
    await expect(page.locator('#settings-dialog-body .starred-item-row').first()).toBeVisible();

    await page.locator('[data-close-dialog="settings-dialog"]').click();
    expect(errors).toEqual([]);
  });

  test('Flow 22 (g): Quiz wrong-answer -> Mistakes SRS deck + Reverse (Meaning -> Arabic) drill direction', async ({ page }) => {
    const errors = trackPageErrors(page);

    await page.goto('./index.html#u1/l1');
    await expect(page.locator('.lesson-banner-title')).toBeVisible();

    await page.locator('#btn-open-practice').click();
    await expect(page.locator('#practice-dialog')).toBeVisible();
    await expect(page.locator('.quiz-option-btn').first()).toBeVisible();

    // Answer questions until at least one wrong answer is recorded into weakWords
    let recordedWrong = false;
    for (let q = 0; q < 5; q++) {
      // Pick the last option; verify whether it turned .wrong
      await page.locator('.quiz-option-btn').last().click();
      if ((await page.locator('.quiz-option-btn.wrong').count()) > 0) {
        recordedWrong = true;
      }
      if (recordedWrong) break;
      await page.locator('#quiz-next-btn').click();
    }
    // Fallback check directly in store if all 5 random last options happened to be correct (1/1024)
    if (!recordedWrong) {
      await page.evaluate(() => {
        /** @type {any} */ (window).Muallim.store.recordWeakWord({
          key: 'S1L1_num_s1l1_g1_w1',
          arabic: 'الْإِسْلَام',
          stage: 1,
          lesson: 1
        });
      });
    }

    await page.locator('[data-close-dialog="practice-dialog"]').click();

    // Open Drill -> Mistakes tab -> Reverse Meaning -> Arabic direction
    await page.locator('#btn-header-drill').click();
    await expect(page.locator('#drill-dialog')).toBeVisible();

    const mistakesTab = page.locator('[data-drill-tab="mistakes"]');
    await mistakesTab.click();
    await expect(mistakesTab).toContainText(/Mistakes \([1-9]\d*\)/);

    await page.locator('#drill-direction-select').selectOption('mean-to-ar');
    await page.locator('#btn-start-mistakes').click();

    // Meaning prompt visible upfront; Arabic hidden until revealed
    await expect(page.locator('#drill-card-surface .drill-gloss')).toBeVisible();
    await expect(page.locator('#drill-card-surface .drill-arabic')).toHaveCount(0);

    await page.locator('#drill-reveal-btn').click();
    await expect(page.locator('#drill-card-surface .drill-arabic')).toBeVisible();

    await page.locator('[data-close-dialog="drill-dialog"]').click();
    expect(errors).toEqual([]);
  });

  test('Flow 23 (h): Collapsible Visual Steps & Examples drawer (0fr -> 1fr) + Night-mode SVG theme inheritance', async ({ page }) => {
    const errors = trackPageErrors(page);

    await page.goto('./index.html#u1/l1');
    const drawer = page.locator('.gv-steps-drawer').first();
    const toggle = page.locator('.gv-steps-toggle').first();
    await expect(toggle).toBeVisible();

    // Initially collapsed (0fr -> 0px)
    await expect(toggle).toHaveAttribute('aria-expanded', 'false');
    const collapsedTrack = await drawer.evaluate((el) => getComputedStyle(el).gridTemplateRows);
    expect(parseFloat(collapsedTrack)).toBe(0);

    // Click to expand (1fr -> > 20px)
    await toggle.click();
    await expect(toggle).toHaveAttribute('aria-expanded', 'true');
    await expect(drawer).toHaveClass(/is-open/);
    await expect.poll(async () => {
      const val = await drawer.evaluate((el) => getComputedStyle(el).gridTemplateRows);
      return parseFloat(val);
    }).toBeGreaterThan(20);

    // Capture parchment SVG colors, then switch to Night theme and verify theme inheritance
    const parchmentSvgColors = await page.evaluate(() => {
      const svg = document.querySelector('#grammar-visual-mount .gv-svg-viewport svg');
      const rect = svg?.querySelector('rect');
      const rootText = svg?.querySelector('text.v-root');
      return {
        rectFill: rect ? getComputedStyle(rect).fill : '',
        textFill: rootText ? getComputedStyle(rootText).fill : '',
      };
    });

    await page.locator('#btn-open-settings').click();
    await page.locator('[data-set-theme="night"]').click();
    await page.locator('[data-close-dialog="settings-dialog"]').click();

    const nightCheck = await page.evaluate(() => {
      const probe = document.createElement('div');
      probe.style.backgroundColor = 'var(--bg-surface)';
      probe.style.color = 'var(--ink-primary)';
      document.body.appendChild(probe);
      const expectedBg = getComputedStyle(probe).backgroundColor;
      const expectedInk = getComputedStyle(probe).color;
      probe.remove();

      const svg = document.querySelector('#grammar-visual-mount .gv-svg-viewport svg');
      const rect = svg?.querySelector('rect');
      const rootText = svg?.querySelector('text.v-root');
      return {
        theme: document.documentElement.getAttribute('data-theme'),
        expectedBg,
        expectedInk,
        rectFill: rect ? getComputedStyle(rect).fill : '',
        textFill: rootText ? getComputedStyle(rootText).fill : '',
      };
    });

    expect(nightCheck.theme).toBe('night');
    expect(nightCheck.rectFill).toBe(nightCheck.expectedBg);
    expect(nightCheck.textFill).toBe(nightCheck.expectedInk);
    expect(nightCheck.rectFill).not.toBe(parchmentSvgColors.rectFill);
    expect(nightCheck.textFill).not.toBe(parchmentSvgColors.textFill);

    expect(errors).toEqual([]);
  });

  test('Flow 24 (i): Model Exam (#exam/vol1 & timed #exam/u7) + Page 176 Mushaf Coverage Showcase (#mushaf-check)', async ({ page }) => {
    const errors = trackPageErrors(page);

    // 1. Model Exam Vol. 1
    await page.goto('./index.html#exam/vol1');
    await expect(page.locator('.exam-section-card').first()).toBeVisible();
    await expect(page.locator('.exam-item-card').first()).toBeVisible();

    const firstExamItem = page.locator('.exam-item-card').nth(0);
    const secondExamItem = page.locator('.exam-item-card').nth(1);

    await firstExamItem.locator('[data-exam-reveal]').click();
    await expect(firstExamItem.locator('.exam-answer-box')).toBeVisible();
    await firstExamItem.locator('[data-exam-grade="correct"]').click();
    await secondExamItem.locator('[data-exam-grade="missed"]').click();

    await page.locator('#exam-submit-btn').click();
    await expect(page.locator('.exam-scorecard')).toBeVisible();

    // 2. Timed Model Exam Unit 7 (countdown timer 120:00 -> ticks down)
    await page.goto('./index.html#exam/u7');
    await expect(page.locator('#exam-timer-pill')).toBeVisible();
    const t1 = (await page.locator('#exam-timer-val').textContent()) || '';
    expect(t1).toMatch(/^\d{2,3}:\d{2}$/);
    await expect.poll(async () => (await page.locator('#exam-timer-val').textContent()) || '', { timeout: 3000 }).not.toBe(t1);

    await page.locator('#exam-timer-toggle').click();
    await expect(page.locator('#exam-timer-toggle')).toHaveText('Resume');
    await expect(page.locator('#exam-timer-pill')).toHaveClass(/is-paused/);

    // 3. Page 176 Mushaf Coverage Showcase (#mushaf-check)
    await page.goto('./index.html#mushaf-check');
    await expect(page.locator('.mushaf-page-card')).toHaveCount(6);

    await page.locator('[data-mushaf-mode="benchmark"]').click();
    await expect(page.locator('.mushaf-stats-bar')).toContainText(/9\d% Direct Comprehension|8[5-9]% Direct Comprehension/);

    const firstBlackout = page.locator('.mushaf-blackout').first();
    await expect(firstBlackout).toBeVisible();
    await firstBlackout.click();
    await expect(page.locator('.mushaf-blackout.is-peeked').first()).toBeVisible();
    await expect(page.locator('.mushaf-peek-gloss').first()).toBeVisible();

    expect(errors).toEqual([]);
  });

  test('Flow 25 (j): 9-Pillar Spiral & Root Explorer (#spiral pillars + root browser)', async ({ page }) => {
    const errors = trackPageErrors(page);

    await page.goto('./index.html#spiral');
    await expect(page.locator('.spiral-pillar-card')).toHaveCount(9);

    // Deep-link #spiral/p3 highlights Pillar 3
    await page.goto('./index.html#spiral/p3');
    await expect(page.locator('.spiral-pillar-card[data-pillar-id="3"]')).toHaveClass(/is-active/);

    // Click quick root chip to browse cognate root family
    await page.locator('[data-pick-root="ك ت ب"]').click();
    await expect(page.locator('.root-family-group').first()).toBeVisible();
    await expect(page.locator('.root-entry-card').first()).toBeVisible();

    expect(errors).toEqual([]);
  });

  test('Flow 26 (k): Hinglish mode renders item.hinglish (not English fallback) on deduplicated items (#u5/l2)', async ({ page }) => {
    const errors = trackPageErrors(page);

    await page.goto('./index.html#u5/l2');
    const firstGloss = page.locator('#lesson-content-mount .vocab-card .gloss-text').first();
    await expect(firstGloss).toBeVisible();
    await expect(firstGloss).toContainText(/shirk karne wale/i);
    await expect(firstGloss).not.toContainText(/The polytheists/i);

    expect(errors).toEqual([]);
  });

  test('Flow 27 (l): arabic-particle (U5L20/21), arabic-pronoun (U5L10/13), and U6 rule bold tags render with zero raw HTML', async ({ page }) => {
    const errors = trackPageErrors(page);

    await page.goto('./index.html#u5/l20');
    const u5l20Mount = page.locator('#lesson-content-mount');
    await expect(u5l20Mount.locator('.vocab-card .arabic-particle').first()).toBeVisible();
    await expect(u5l20Mount).not.toContainText('<span');
    await expect(u5l20Mount).not.toContainText('</span>');
    await expect(u5l20Mount).toContainText('لَيْسَ');

    await page.goto('./index.html#u5/l10');
    const u5l10Mount = page.locator('#lesson-content-mount');
    await expect(u5l10Mount.locator('.vocab-card .arabic-pronoun').first()).toBeVisible();
    await expect(u5l10Mount).not.toContainText('<span');

    await page.goto('./index.html#u6/l1');
    const u6l1Mount = page.locator('#lesson-content-mount');
    await expect(u6l1Mount.locator('.rule-card').first()).toBeVisible();
    await expect(u6l1Mount).not.toContainText('<b>');
    await expect(u6l1Mount).not.toContainText('</b>');

    expect(errors).toEqual([]);
  });

  test('Flow 28 (m): U5L20 Page 95 (1–22) & Sec 4 (25–31), U5L10 Page 69 (44 items), and U5L13 Page 80 RTL order match scans', async ({ page }) => {
    const errors = trackPageErrors(page);

    // U5L20: 22 numbered Section 1 cards in exact order, no Section 1b, Section 4 starts 2nd part at 25
    await page.goto('./index.html#u5/l20');
    const mount20 = page.locator('#lesson-content-mount');
    await expect(mount20.locator('.section-label-divider').first()).toContainText('Numbered 1–22');
    await expect(mount20).not.toContainText('Section 1b');
    const firstGrid20Cards = mount20.locator('.bidi-grid').first().locator('.vocab-card');
    await expect(firstGrid20Cards).toHaveCount(22);
    await expect(firstGrid20Cards.first()).toContainText('لَيْسَ لَهُمْ فِي الْآخِرَةِ إِلَّا النَّارُ');
    await expect(firstGrid20Cards.nth(21)).toContainText('وَلَا عَلَى الْمَرِيضِ حَرَجٌ');
    await expect(firstGrid20Cards.nth(21).locator('.card-number')).toHaveText('22');
    await expect(mount20.locator('.bidi-grid').nth(4).locator('.card-number').first()).toHaveText('25');

    // U5L10: Page 69 3-col grid has 44 items starting with رَبٌّ : رَبُّكُمْ, no fabricated Section 2
    await page.goto('./index.html#u5/l10');
    const mount10 = page.locator('#lesson-content-mount');
    await expect(mount10).not.toContainText('waale Qur\'ani Qat\'aat');
    const grid10 = mount10.locator('.bidi-grid.cols-3').first();
    await expect(grid10.locator('.vocab-card')).toHaveCount(44);
    await expect(grid10.locator('.vocab-card').first()).toContainText('رَبُّكُمْ');

    // U5L13: Page 80 starts RTL row 1 with مَحْرُومُونَ then مُخْلِصُونَ (12 pairs)
    await page.goto('./index.html#u5/l13');
    const mount13 = page.locator('#lesson-content-mount');
    const grid13Cards = mount13.locator('.bidi-grid').first().locator('.vocab-card');
    await expect(grid13Cards).toHaveCount(12);
    await expect(grid13Cards.nth(0)).toContainText('مَحْرُومُونَ');
    await expect(grid13Cards.nth(1)).toContainText('مُخْلِصُونَ');

    expect(errors).toEqual([]);
  });

  test('Flow 29 (n): Audited Unit 6 & 7 case studies (U6L8, U6L14, U6L17, U6L19, U7L5, U7L9) render scan-exact splits, grids, slashes & zero leaks', async ({ page }) => {
    const errors = trackPageErrors(page);

    // U6L8: 13-item cols-2 grid, 21 Believers verses, 20-item cols-3 grid, 24 Deviants verses
    await page.goto('./index.html#u6/l8');
    const u6l8 = page.locator('#lesson-content-mount');
    await expect(u6l8.locator('.bidi-grid.cols-2').first().locator('.vocab-card')).toHaveCount(13);
    await expect(u6l8.locator('.bidi-grid.cols-2').first().locator('.vocab-card').first()).toContainText('الَّذِينَ يُؤْمِنُونَ');
    await expect(u6l8.locator('.bidi-grid.cols-2').nth(1).locator('.vocab-card')).toHaveCount(21);
    await expect(u6l8.locator('.bidi-grid.cols-3').first().locator('.vocab-card')).toHaveCount(20);
    await expect(u6l8.locator('.bidi-grid.cols-2').nth(2).locator('.vocab-card')).toHaveCount(24);
    await expect(u6l8).not.toContainText('<span');
    await expect(u6l8).not.toContainText('<b>');

    // U6L14: 32-item cols-3 grid + two split verse lists (54 + 33)
    await page.goto('./index.html#u6/l14');
    const u6l14 = page.locator('#lesson-content-mount');
    const u6l14Grid = u6l14.locator('.bidi-grid.cols-3').first().locator('.vocab-card');
    await expect(u6l14Grid).toHaveCount(32);
    await expect(u6l14Grid.first()).toContainText('لَا تَدْخُلُوا');
    await expect(u6l14Grid.last()).toContainText('لَا تَهِنُوا');
    await expect(u6l14.locator('.bidi-grid.cols-2').nth(0).locator('.vocab-card')).toHaveCount(54);
    await expect(u6l14.locator('.bidi-grid.cols-2').nth(1).locator('.vocab-card')).toHaveCount(33);

    // U6L17: 22-item cols-4 grid, sub-banners, 7-item cols-4 grid, Tayyar rahiye grace box
    await page.goto('./index.html#u6/l17');
    const u6l17 = page.locator('#lesson-content-mount');
    const u6l17Cols4 = u6l17.locator('.bidi-grid.cols-4');
    await expect(u6l17Cols4.nth(0).locator('.vocab-card')).toHaveCount(22);
    await expect(u6l17Cols4.nth(0).locator('.vocab-card').first()).toContainText('أَنْ يَأْكُلَ');
    await expect(u6l17Cols4.nth(0).locator('.vocab-card').last()).toContainText('أَنْ يُخَفِّفَ');
    await expect(u6l17Cols4.nth(1).locator('.vocab-card')).toHaveCount(7);
    await expect(u6l17).toContainText('عَسَىٰ أَنْ');
    await expect(u6l17).toContainText('مَا كَانَ لِفُلَانٍ أَنْ');
    await expect(u6l17.locator('.grace-card').last()).toContainText('Abhi toh mukammal aayaat');

    // U6L19: 3 separate cols-3 grids (12, 6, 12) + 4 verse lists (14, 14, 28, 7)
    await page.goto('./index.html#u6/l19');
    const u6l19 = page.locator('#lesson-content-mount');
    const u6l19Cols3 = u6l19.locator('.bidi-grid.cols-3');
    await expect(u6l19Cols3).toHaveCount(3);
    await expect(u6l19Cols3.nth(0).locator('.vocab-card')).toHaveCount(12);
    await expect(u6l19Cols3.nth(0).locator('.vocab-card').first()).toContainText('لَمْ يَعْلَمْ');
    await expect(u6l19Cols3.nth(1).locator('.vocab-card')).toHaveCount(6);
    await expect(u6l19Cols3.nth(2).locator('.vocab-card')).toHaveCount(12);
    const u6l19Cols2 = u6l19.locator('.bidi-grid.cols-2');
    await expect(u6l19Cols2).toHaveCount(4);
    await expect(u6l19Cols2.nth(0).locator('.vocab-card')).toHaveCount(14);
    await expect(u6l19Cols2.nth(1).locator('.vocab-card')).toHaveCount(14);
    await expect(u6l19Cols2.nth(2).locator('.vocab-card')).toHaveCount(28);
    await expect(u6l19Cols2.nth(3).locator('.vocab-card')).toHaveCount(7);

    // U7L5: 23-item cols-2 grid, 23 mini-groups, clause stepper slashes, At-Taghabun showcase
    await page.goto('./index.html#u7/l5');
    const u7l5 = page.locator('#lesson-content-mount');
    const u7l5First = u7l5.locator('.bidi-grid.cols-2').first().locator('.vocab-card');
    await expect(u7l5First).toHaveCount(23);
    await expect(u7l5First.first()).toContainText('آمَنْتُ');
    await expect(u7l5First.last()).toContainText('أَعْلَنْتُ');
    await expect(u7l5.locator('.clause-stepper .clause-slash-sep').first()).toBeVisible();
    await expect(u7l5.locator('.grace-card').last()).toContainText('At-Taghabun');
    await expect(u7l5).not.toContainText('<span');

    // U7L9: 14-item cols-3 grid, 8-item cols-4 grid, 20-item cols-2 + 15 + 3 verses, clause stepper
    await page.goto('./index.html#u7/l9');
    const u7l9 = page.locator('#lesson-content-mount');
    await expect(u7l9.locator('.bidi-grid.cols-3').first().locator('.vocab-card')).toHaveCount(14);
    await expect(u7l9.locator('.bidi-grid.cols-3').first().locator('.vocab-card').first()).toContainText('قُتِلُوا');
    await expect(u7l9.locator('.bidi-grid.cols-4').first().locator('.vocab-card')).toHaveCount(8);
    await expect(u7l9.locator('.bidi-grid.cols-3').nth(1).locator('.vocab-card')).toHaveCount(3);
    await expect(u7l9.locator('.clause-stepper .clause-slash-sep').first()).toBeVisible();
    await expect(u7l9).not.toContainText('<span');
    await expect(u7l9).not.toContainText('<b>');

    expect(errors).toEqual([]);
  });

  test('Flow 30 (o): Mobile dialogs (Units & Lessons, Settings) expand body with flex-basis auto instead of collapsing', async ({ page }) => {
    const errors = trackPageErrors(page);
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('./index.html#u5/l20');

    // Units & Lessons modal
    await page.click('#btn-lesson-picker');
    const pickerDlg = page.locator('#lesson-picker-dialog');
    await expect(pickerDlg).toHaveAttribute('open', '');
    await expect(pickerDlg.locator('.unit-tab-card').first()).toBeVisible();
    const pickerMetrics = await pickerDlg.evaluate((dlg) => {
      const body = dlg.querySelector('.dialog-body');
      return {
        dlgH: dlg.getBoundingClientRect().height,
        bodyH: body.getBoundingClientRect().height,
        bodyBasis: getComputedStyle(body).flexBasis,
        maxAllowed: window.innerHeight * 0.86 + 2,
      };
    });
    expect(pickerMetrics.bodyBasis).toBe('auto');
    expect(pickerMetrics.bodyH).toBeGreaterThan(250);
    expect(pickerMetrics.dlgH).toBeLessThanOrEqual(pickerMetrics.maxAllowed);
    await page.click('[data-close-dialog="lesson-picker-dialog"]');

    // Settings & Sync modal
    await page.click('#btn-open-settings');
    const settingsDlg = page.locator('#settings-dialog');
    await expect(settingsDlg).toHaveAttribute('open', '');
    const settingsMetrics = await settingsDlg.evaluate((dlg) => {
      const body = dlg.querySelector('.dialog-body');
      return {
        dlgH: dlg.getBoundingClientRect().height,
        bodyH: body.getBoundingClientRect().height,
        bodyBasis: getComputedStyle(body).flexBasis,
        maxAllowed: window.innerHeight * 0.86 + 2,
      };
    });
    expect(settingsMetrics.bodyBasis).toBe('auto');
    expect(settingsMetrics.bodyH).toBeGreaterThan(250);
    expect(settingsMetrics.dlgH).toBeLessThanOrEqual(settingsMetrics.maxAllowed);
    await page.click('[data-close-dialog="settings-dialog"]');

    expect(errors).toEqual([]);
  });

  test('Flow 31 (p): Mobile Exam bottom tab replaces Hide & Custom Exam PDF Builder generates printable A4 sheet', async ({ page }) => {
    const errors = trackPageErrors(page);

    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('./index.html#u5/l6');
    await expect(page.locator('.lesson-banner-title')).toBeVisible();

    // Hide button (#mbar-student) replaced by Exam (#mbar-exam) next to Drill
    await expect(page.locator('#mbar-student')).toHaveCount(0);
    await expect(page.locator('#mbar-exam')).toBeVisible();
    await expect(page.locator('#mbar-exam')).toContainText('Exam');

    // Star 1 card in U5L6 to test Starred Only backfill later
    const firstStarBtn = page.locator('.vocab-card [data-action="toggle-star"]').first();
    await firstStarBtn.click();
    await expect(firstStarBtn).toHaveClass(/starred/);

    // Spy window.print() so Chromium headless never blocks
    await page.evaluate(() => {
      /** @type {any} */ (window).__printCalls = 0;
      window.print = () => { /** @type {any} */ (window).__printCalls++; };
    });

    // Open Custom Exam PDF Generator from mobile bottom bar
    await page.click('#mbar-exam');
    await expect(page.locator('.exam-pdf-builder')).toBeVisible();
    await expect(page.locator('#current-lesson-label')).toHaveText('Exam PDF Generator');

    // Select Specific Lessons (L6 + L7), All Cards, Both directions, 15 questions (30 Marks)
    await page.click('[data-pdf-scope="lessons"]');
    await page.click('[data-pdf-lesson="7"]');
    await page.click('[data-pdf-source="all"]');
    await page.click('[data-pdf-dir="both"]');
    await page.click('[data-pdf-count="15"]');
    await page.click('#btn-generate-exam-pdf');

    await expect(page.locator('.exam-pdf-preview-wrap')).toBeVisible();
    await expect.poll(() => page.evaluate(() => /** @type {any} */ (window).__printCalls)).toBe(1);
    const firstRun = await page.evaluate(() => ({
      prints: /** @type {any} */ (window).__printCalls,
      isPrintingClass: document.body.classList.contains('is-printing-exam'),
      qCount: document.querySelectorAll('#exam-print-sheet .print-q-item').length,
      lineCount: document.querySelectorAll('#exam-print-sheet .print-answer-line').length,
      secCount: document.querySelectorAll('#exam-print-sheet .print-exam-section').length,
      text: document.querySelector('#exam-print-sheet')?.textContent || '',
    }));
    expect(firstRun.prints).toBe(1);
    expect(firstRun.isPrintingClass).toBe(true);
    expect(firstRun.qCount).toBe(15);
    expect(firstRun.lineCount).toBeGreaterThanOrEqual(15);
    expect(firstRun.secCount).toBe(2);
    expect(firstRun.text).toContain('30 Marks');

    // Switch to Starred Only (1 starred -> auto-fills 9 more for 10 questions / 20 Marks)
    await page.click('[data-pdf-source="starred"]');
    await expect(page.locator('#exam-pdf-status')).toContainText('auto-fill');
    await page.click('[data-pdf-count="10"]');
    await page.click('#btn-generate-exam-pdf');

    await expect.poll(() => page.evaluate(() => /** @type {any} */ (window).__printCalls)).toBe(2);
    const secondRun = await page.evaluate(() => ({
      prints: /** @type {any} */ (window).__printCalls,
      qCount: document.querySelectorAll('#exam-print-sheet .print-q-item').length,
      text: document.querySelector('#exam-print-sheet')?.textContent || '',
    }));
    expect(secondRun.prints).toBe(2);
    expect(secondRun.qCount).toBe(10);
    expect(secondRun.text).toContain('20 Marks');

    // Returning to lesson cleans up is-printing-exam
    await page.click('#exam-back-lesson');
    await expect(page.locator('.lesson-banner-title')).toBeVisible();
    const cleaned = await page.evaluate(() => document.body.classList.contains('is-printing-exam'));
    expect(cleaned).toBe(false);

    expect(errors).toEqual([]);
  });

});
