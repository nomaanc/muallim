import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

import { renderSafeArabicMarkup } from '../../js/core/renderer.js';

describe('renderer.js — renderSafeArabicMarkup()', () => {
  it('renders arabic-root, nonroot, arabic-particle, and arabic-pronoun spans cleanly', () => {
    const particleInput = '<span class="arabic-particle">لَسْتَ</span> <span class="arabic-particle">بِـ</span>مُؤْمِنٍ';
    const particleOut = renderSafeArabicMarkup(particleInput);
    assert.equal(particleOut, particleInput);
    assert.ok(!particleOut.includes('&lt;span'));

    const pronounInput = '<span class="arabic-pronoun">نَحْنُ</span> أَغْنِيَاءُ';
    const pronounOut = renderSafeArabicMarkup(pronounInput);
    assert.equal(pronounOut, pronounInput);

    const mixedInput = '<span class="nonroot">فِي</span> <span class="arabic-root">كِتَابِ</span>';
    assert.equal(renderSafeArabicMarkup(mixedInput), mixedInput);
  });

  it('escapes unsafe HTML tags and attributes to prevent XSS', () => {
    const xssInput = '<span class="arabic-particle">لَيْسَ</span> <script>alert(1)</script><img src=x onerror=alert(2)>';
    const out = renderSafeArabicMarkup(xssInput);
    assert.ok(out.includes('<span class="arabic-particle">لَيْسَ</span>'));
    assert.ok(!out.includes('<script>'));
    assert.ok(!out.includes('<img'));
    assert.ok(out.includes('&lt;script&gt;'));
  });
});
