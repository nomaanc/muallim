// @ts-check

/**
 * Muallim ul-Qur'an — Custom Printable Exam PDF Engine (v7.2)
 * Pure question selection, long-verse difficulty prioritization, starred backfill,
 * and clean @media print HTML formatting (questions + answer underlines only).
 */

const PAIR_MARKER_RE = /[:←→⬅/]/;

/**
 * Strip HTML tags while collapsing extra whitespace.
 * @param {string} val
 * @returns {string}
 */
export function stripHtmlTags(val) {
  return String(val || '')
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Escape HTML entities cleanly.
 * @param {string} val
 * @returns {string}
 */
function esc(val) {
  return String(val || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

/**
 * Fisher-Yates shuffle returning a new array.
 * @template T
 * @param {T[]} arr
 * @param {() => number} [rng]
 * @returns {T[]}
 */
function shuffleList(arr, rng = Math.random) {
  const out = [...arr];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    const tmp = out[i];
    out[i] = out[j];
    out[j] = tmp;
  }
  return out;
}

/**
 * Classify difficulty tier so long Qur'anic verses & multi-word clauses
 * are strongly prioritized over short words or pair drills.
 * Tier 3: Long verses / multi-word clauses (4+ words, or 26+ chars, or 3+ words with ayah ref)
 * Tier 2: Medium phrases (non-pair, 2+ words)
 * Tier 1: Transformation pair drills (`:` / `←`) or single words
 * @param {string} arabic
 * @param {string} [ref]
 * @returns {{ tier: 1 | 2 | 3, wordCount: number, isPair: boolean, hasRef: boolean }}
 */
export function classifyDifficultyTier(arabic, ref = '') {
  const clean = stripHtmlTags(arabic);
  const words = clean ? clean.split(/\s+/).filter(Boolean) : [];
  const wordCount = words.length;
  const isPair = PAIR_MARKER_RE.test(clean);
  const hasRef = Boolean(ref && String(ref).trim());

  /** @type {1 | 2 | 3} */
  let tier = 1;
  if (!isPair && (wordCount >= 4 || clean.length >= 26 || (wordCount >= 3 && hasRef))) {
    tier = 3;
  } else if (!isPair && wordCount >= 2) {
    tier = 2;
  }

  return { tier, wordCount, isPair, hasRef };
}

/**
 * Normalize favs lookup against canonical & legacy card keys plus (unit, lesson, arabic).
 * @param {Array<any>} favs
 */
function buildFavLookup(favs) {
  const keySet = new Set();
  const arScopeSet = new Set();
  for (const f of Array.isArray(favs) ? favs : []) {
    if (!f) continue;
    if (f.key) keySet.add(String(f.key));
    const st = Number(f.stage || f.unit || 0);
    const ls = Number(f.lesson || 0);
    const ar = stripHtmlTags(f.arabic || '');
    if (st && ls && ar) arScopeSet.add(`${st}:${ls}:${ar}`);
  }
  return { keySet, arScopeSet };
}

/**
 * Extract eligible deduplicated exam pool items from loaded lesson objects.
 * @param {Array<any>} lessons
 * @param {number} unitNum
 * @param {Set<number> | null} [allowedLessonIds]
 * @param {Array<any>} [favsList]
 * @returns {Array<any>}
 */
export function collectLessonItems(lessons, unitNum, allowedLessonIds = null, favsList = []) {
  const { keySet, arScopeSet } = buildFavLookup(favsList);
  const seenArabic = new Set();
  const pool = [];

  for (const lesson of Array.isArray(lessons) ? lessons : []) {
    if (!lesson) continue;
    const lid = Number(lesson.lesson_id);
    if (allowedLessonIds && allowedLessonIds.size > 0 && !allowedLessonIds.has(lid)) {
      continue;
    }

    const sections = Array.isArray(lesson.sections) ? lesson.sections : [];
    sections.forEach((sec, sIdx) => {
      if (!sec || !sec.data) return;
      const items = Array.isArray(sec.data.items)
        ? sec.data.items
        : (Array.isArray(sec.data.verses) ? sec.data.verses : []);

      items.forEach((it, iIdx) => {
        if (!it || typeof it !== 'object') return;
        const arabic = stripHtmlTags(it.arabic || '');
        const hinglish = stripHtmlTags(it.hinglish || it.translations?.hinglish || '');
        if (!arabic || arabic.includes('----') || !hinglish) return;
        if (seenArabic.has(arabic)) return;
        seenArabic.add(arabic);

        const idPart = it.id !== undefined && it.id !== null ? it.id : `s${sIdx}_${iIdx}`;
        const key = `S${unitNum}L${lid}_num_${idPart}`;
        const legacyKey = `S${unitNum}L${lid}_s${sIdx}_${iIdx}`;
        const legacyOneBased = `S${unitNum}L${lid}_s${sIdx}_${iIdx + 1}`;
        const isStarred =
          keySet.has(key) ||
          keySet.has(legacyKey) ||
          keySet.has(legacyOneBased) ||
          arScopeSet.has(`${unitNum}:${lid}:${arabic}`);

        const ref = it.ref ? String(it.ref).trim() : '';
        const diff = classifyDifficultyTier(arabic, ref);

        pool.push({
          key,
          unit: unitNum,
          lesson: lid,
          arabic,
          hinglish,
          ref,
          isStarred,
          tier: diff.tier,
          wordCount: diff.wordCount,
          isPair: diff.isPair,
          hasRef: diff.hasRef
        });
      });
    });
  }

  return pool;
}

/**
 * Pick `needed` items prioritizing long verses/clauses (Tier 3 -> Tier 2 -> Tier 1),
 * shuffled randomly within each tier.
 * @param {Array<any>} candidates
 * @param {number} needed
 * @param {() => number} rng
 * @returns {Array<any>}
 */
function pickByDifficultyTier(candidates, needed, rng) {
  if (needed <= 0 || candidates.length === 0) return [];
  const t3 = shuffleList(candidates.filter(c => c.tier === 3), rng);
  const t2 = shuffleList(candidates.filter(c => c.tier === 2), rng);
  const t1 = shuffleList(candidates.filter(c => c.tier === 1), rng);
  return [...t3, ...t2, ...t1].slice(0, needed);
}

/**
 * Build an exam paper specification ready for preview & @media print rendering.
 * @param {{
 *   pool: Array<any>,
 *   unit: number,
 *   scopeLabel: string,
 *   source: 'all' | 'starred',
 *   direction: 'ar-to-hn' | 'hn-to-ar' | 'both',
 *   count: number,
 *   rng?: () => number
 * }} opts
 */
export function buildCustomExamSpec({
  pool,
  unit,
  scopeLabel,
  source = 'all',
  direction = 'both',
  count = 15,
  rng = Math.random
}) {
  const safePool = Array.isArray(pool) ? pool : [];
  const targetCount = Math.min(Math.max(1, Number(count) || 15), safePool.length);

  let chosen = [];
  let starredUsed = 0;
  let backfilledCount = 0;

  if (source === 'starred') {
    const starredItems = shuffleList(safePool.filter(x => x.isStarred), rng);
    const primary = starredItems.slice(0, targetCount);
    starredUsed = primary.length;
    chosen = [...primary];

    if (chosen.length < targetCount) {
      const pickedKeys = new Set(chosen.map(x => x.key));
      const remaining = safePool.filter(x => !pickedKeys.has(x.key));
      const backfill = pickByDifficultyTier(remaining, targetCount - chosen.length, rng);
      backfilledCount = backfill.length;
      chosen = [...chosen, ...backfill];
    }
    chosen = shuffleList(chosen, rng);
  } else {
    chosen = pickByDifficultyTier(safePool, targetCount, rng);
    starredUsed = chosen.filter(x => x.isStarred).length;
  }

  const splitIndex = direction === 'both'
    ? Math.ceil(chosen.length / 2)
    : (direction === 'ar-to-hn' ? chosen.length : 0);

  const questions = chosen.map((item, idx) => {
    const isArabicPrompt = direction === 'ar-to-hn'
      ? true
      : (direction === 'hn-to-ar' ? false : idx < splitIndex);
    const prompt = isArabicPrompt ? item.arabic : item.hinglish;
    const answerLines = prompt.length >= 42 || item.wordCount >= 5 ? 2 : 1;

    return {
      number: idx + 1,
      key: item.key,
      unit: item.unit,
      lesson: item.lesson,
      arabic: item.arabic,
      hinglish: item.hinglish,
      tier: item.tier,
      wordCount: item.wordCount,
      isStarred: Boolean(item.isStarred),
      isArabicPrompt,
      prompt,
      marks: 2,
      answerLines
    };
  });

  const sections = [];
  if (direction === 'both') {
    const partA = questions.filter(q => q.isArabicPrompt);
    const partB = questions.filter(q => !q.isArabicPrompt);
    if (partA.length > 0) {
      sections.push({
        title: 'Section A — Translate Arabic into Hinglish',
        marks: partA.length * 2,
        questions: partA
      });
    }
    if (partB.length > 0) {
      sections.push({
        title: 'Section B — Translate Hinglish into Arabic',
        marks: partB.length * 2,
        questions: partB
      });
    }
  } else if (questions.length > 0) {
    sections.push({
      title: direction === 'ar-to-hn'
        ? 'Translate Arabic into Hinglish'
        : 'Translate Hinglish into Arabic',
      marks: questions.length * 2,
      questions
    });
  }

  return {
    unit,
    scopeLabel: scopeLabel || `Unit ${unit}`,
    source,
    direction,
    requestedCount: Number(count) || 15,
    marksPerQuestion: 2,
    totalMarks: questions.length * 2,
    starredUsed,
    backfilledCount,
    poolSize: safePool.length,
    sections,
    questions
  };
}

/**
 * Render clean A4 printable HTML with ONLY questions and answer underlines.
 * Never embeds translation answers in the markup.
 * @param {ReturnType<typeof buildCustomExamSpec>} spec
 * @returns {string}
 */
export function renderPrintableExamHtml(spec) {
  if (!spec || !Array.isArray(spec.questions) || spec.questions.length === 0) {
    return '';
  }

  const sectionsHtml = spec.sections.map(sec => {
    const rowsHtml = sec.questions.map(q => {
      const linesHtml = Array.from({ length: q.answerLines }, () => '<div class="print-answer-line"></div>').join('');
      const promptDirAttr = q.isArabicPrompt ? 'dir="rtl" lang="ar"' : 'dir="ltr"';
      const promptCls = q.isArabicPrompt ? 'print-q-prompt is-arabic' : 'print-q-prompt is-hinglish';

      return `
        <article class="print-q-item">
          <div class="print-q-head">
            <span class="print-q-num">Q${q.number}.</span>
            <div class="${promptCls}" ${promptDirAttr}>${esc(q.prompt)}</div>
            <span class="print-q-marks">[${q.marks}]</span>
          </div>
          <div class="print-answer-lines" aria-label="Answer space for Question ${q.number}">
            ${linesHtml}
          </div>
        </article>
      `;
    }).join('');

    return `
      <section class="print-exam-section">
        <div class="print-section-head">
          <h2>${esc(sec.title)}</h2>
          <span>${sec.marks} Marks</span>
        </div>
        <div class="print-q-list">${rowsHtml}</div>
      </section>
    `;
  }).join('');

  return `
    <div class="print-exam-paper">
      <header class="print-exam-header">
        <div class="print-exam-brand">Muallim ul-Qur'an — Practice Exam</div>
        <div class="print-exam-meta">
          <span>${esc(spec.scopeLabel)}</span>
          <span>${spec.questions.length} Questions &bull; ${spec.totalMarks} Marks (${spec.marksPerQuestion} marks each)</span>
        </div>
        <div class="print-student-row">
          <span>Name: ____________________________</span>
          <span>Date: ______________</span>
          <span>Score: ____ / ${spec.totalMarks}</span>
        </div>
      </header>
      ${sectionsHtml}
    </div>
  `;
}
