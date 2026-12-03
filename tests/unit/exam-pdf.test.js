import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

import {
  collectLessonItems,
  classifyDifficultyTier,
  buildCustomExamSpec,
  renderPrintableExamHtml
} from '../../js/core/exam-pdf.js';

function makeFixtureLessons() {
  const mkItem = (id, arabic, hinglish, ref = null) => ({
    id,
    arabic,
    hinglish,
    ref,
    arabic_markup: `<span>${arabic}</span>`,
    translations: { en: hinglish, ur: hinglish, hi: hinglish }
  });

  return [
    {
      lesson_id: 1,
      title: 'Lesson One',
      sections: [
        {
          type: 'two_col_numbered_list',
          data: {
            items: [
              mkItem('s5l1_w1', 'بَيْتٌ', 'ghar'),
              mkItem('s5l1_w2', 'قَلَمٌ', 'qalam'),
              mkItem('s5l1_pair1', 'كِتَابٌ : كِتَابُهُمْ', 'kitaab : unki kitaab'),
              mkItem('s5l1_v1', 'إِنَّا أَنْزَلْنَاهُ فِي لَيْلَةِ الْقَدْرِ', 'Beshak Hum ne ise Shab-e-Qadr mein naazil kiya', '97:1'),
              mkItem('s5l1_v2', 'وَمَا أَدْرَاكَ مَا لَيْلَةُ الْقَدْرِ', 'Aur tum kya jaano Shab-e-Qadr kya hai', '97:2'),
              mkItem('s5l1_v3', 'لَيْلَةُ الْقَدْرِ خَيْرٌ مِنْ أَلْفِ شَهْرٍ', 'Shab-e-Qadr hazaar maheenon se behtar hai', '97:3'),
              mkItem('s5l1_v4', 'تَنَزَّلُ الْمَلَائِكَةُ وَالرُّوحُ فِيهَا بِإِذْنِ رَبِّهِمْ', 'Us mein farishte aur Rooh apne Rabb ke hukm se utarte hain', '97:4'),
              mkItem('s5l1_v5', 'سَلَامٌ هِيَ حَتَّىٰ مَطْلَعِ الْفَجْرِ', 'Woh subah ke tulu hone tak poori salaamti hai', '97:5')
            ]
          }
        }
      ]
    },
    {
      lesson_id: 2,
      title: 'Lesson Two',
      sections: [
        {
          type: 'three_col_numbered_list',
          data: {
            items: [
              mkItem('s5l2_w1', 'شَمْسٌ', 'sooraj'),
              mkItem('s5l2_pair1', 'خَلَقَ ← خَلَقْتَ', 'Usne paida kiya -> Tu ne paida kiya'),
              mkItem('s5l2_v1', 'وَاللَّهُ خَلَقَ كُلَّ دَابَّةٍ مِنْ مَاءٍ', 'Aur Allah ne har jaandar ko paani se paida kiya', '24:45'),
              mkItem('s5l2_v2', 'يَمْشِي عَلَىٰ بَطْنِهِ وَمِنْهُمْ مَنْ يَمْشِي عَلَىٰ رِجْلَيْنِ', 'Apne pet ke bal chalta hai aur un mein se do pairon par chalta hai', '24:45'),
              mkItem('s5l2_v3', 'يَخْلُقُ اللَّهُ مَا يَشَاءُ إِنَّ اللَّهَ عَلَىٰ كُلِّ شَيْءٍ قَدِيرٌ', 'Allah jo chahta hai paida karta hai beshak Allah har cheez par qaadir hai', '24:45'),
              mkItem('s5l2_v4', 'لَقَدْ أَنْزَلْنَا آيَاتٍ مُبَيِّنَاتٍ وَاللَّهُ يَهْدِي مَنْ يَشَاءُ', 'Yaqeenan Hum ne waazeh aayaat naazil ki aur Allah jise chahta hai hidayat deta hai', '24:46'),
              mkItem('s5l2_v5', 'قُلْ أَطِيعُوا اللَّهَ وَأَطِيعُوا الرَّسُولَ فَإِنْ تَوَلَّوْا', 'Kah do Allah ki itaat karo aur Rasool ki itaat karo phir agar woh phir jayein', '24:54'),
              mkItem('s5l2_v6', 'وَمَا عَلَى الرَّسُولِ إِلَّا الْبَلَاغُ الْمُبِينُ', 'Aur Rasool par toh sirf waazeh pahuncha dena hai', '24:54')
            ]
          }
        }
      ]
    }
  ];
}

describe('exam-pdf.js — Custom Exam PDF Builder', () => {
  it('classifies long non-pair verses/clauses above short words and pairs', () => {
    const tVerse = classifyDifficultyTier('إِنَّا أَنْزَلْنَاهُ فِي لَيْلَةِ الْقَدْرِ', '97:1');
    const tPair = classifyDifficultyTier('كِتَابٌ : كِتَابُهُمْ', '');
    const tShort = classifyDifficultyTier('بَيْتٌ', '');

    assert.equal(tVerse.tier, 3);
    assert.equal(tPair.tier, 1);
    assert.equal(tShort.tier, 1);
    assert.ok(tVerse.tier > tShort.tier);
    assert.ok(tVerse.tier > tPair.tier);
  });

  it('filters by specific lessons and prefers long verses/clauses when source is all', () => {
    const lessons = makeFixtureLessons();
    const l2Only = collectLessonItems(lessons, 5, new Set([2]), []);
    assert.ok(l2Only.every(it => it.lesson === 2));

    const allScope = collectLessonItems(lessons, 5, null, []);
    // 16 items total; 11 of them are Tier 3 long verses
    const spec = buildCustomExamSpec({
      pool: allScope,
      unit: 5,
      scopeLabel: 'Unit 5 • Whole Unit',
      source: 'all',
      direction: 'ar-to-hn',
      count: 10,
      rng: () => 0.5
    });

    assert.equal(spec.questions.length, 10);
    assert.equal(spec.totalMarks, 20);
    assert.equal(spec.marksPerQuestion, 2);
    // All 10 picked items must come from the 11 Tier 3 long verses/clauses
    assert.ok(spec.questions.every(q => q.tier === 3));
    assert.ok(spec.questions.every(q => q.isArabicPrompt === true));
  });

  it('auto-fills shortfalls from long unstarred items when Starred Only has fewer items than requested', () => {
    const lessons = makeFixtureLessons();
    const favs = [
      { key: 'S5L1_num_s5l1_w1', arabic: 'بَيْتٌ', hinglish: 'ghar', stage: 5, lesson: 1 },
      { key: 'S5L2_num_s5l2_w1', arabic: 'شَمْسٌ', hinglish: 'sooraj', stage: 5, lesson: 2 }
    ];
    const pool = collectLessonItems(lessons, 5, null, favs);
    const spec = buildCustomExamSpec({
      pool,
      unit: 5,
      scopeLabel: 'Unit 5 • Whole Unit',
      source: 'starred',
      direction: 'both',
      count: 15,
      rng: () => 0.42
    });

    assert.equal(spec.questions.length, 15);
    assert.equal(spec.totalMarks, 30);
    assert.equal(spec.starredUsed, 2);
    assert.equal(spec.backfilledCount, 13);

    // Every item unique
    const uniqueKeys = new Set(spec.questions.map(q => q.key));
    assert.equal(uniqueKeys.size, 15);

    // Both sections: ceil(15/2)=8 Arabic->Hinglish, floor(15/2)=7 Hinglish->Arabic
    const arToHn = spec.questions.filter(q => q.isArabicPrompt);
    const hnToAr = spec.questions.filter(q => !q.isArabicPrompt);
    assert.equal(arToHn.length, 8);
    assert.equal(hnToAr.length, 7);

    // Non-starred backfilled items must prioritize Tier 3 long verses first (11 Tier 3 available)
    const backfilled = spec.questions.filter(q => !q.isStarred);
    const tier3Backfilled = backfilled.filter(q => q.tier === 3);
    assert.equal(tier3Backfilled.length, 11);
  });

  it('renders print HTML with ONLY questions and underlines (never leaking answer text)', () => {
    const lessons = makeFixtureLessons();
    const pool = collectLessonItems(lessons, 5, new Set([1]), []);
    const spec = buildCustomExamSpec({
      pool,
      unit: 5,
      scopeLabel: 'Unit 5 • Lesson 1',
      source: 'all',
      direction: 'ar-to-hn',
      count: 10,
      rng: () => 0.25
    });

    const html = renderPrintableExamHtml(spec);
    assert.match(html, /print-exam-paper/);
    assert.match(html, /print-answer-line/);
    // Clamped cleanly to 8 available items in Lesson 1 -> 16 marks
    assert.equal(spec.questions.length, 8);
    assert.equal(spec.totalMarks, 16);
    assert.match(html, /16 Marks/);

    // Ensure answer translations are NOT leaked into the printed paper HTML
    for (const q of spec.questions) {
      assert.equal(html.includes(q.hinglish), false, `Answer leaked for ${q.key}: ${q.hinglish}`);
    }
  });
});
