// ui-common#334 (QA 3rd pass): the notice title must always get a color, in any theme.
import {describe, it} from 'node:test';
import assert from 'node:assert/strict';
import {NOTICE_FALLBACK_HEX, pickNoticeColors, withHexFallback} from '../../../react/utils/screenErrorPalette.js';

// Web: the app bridges colors to var(--co-theme-*) without fallback and resolveThemePalette to a
// plain copy of the theme store colors, which may not carry `text`.
const webBase = Object.fromEntries(
  ['primary', 'background', 'text', 'border', 'warning'].map(name => [name, `var(--co-theme-${name})`]),
);

describe('pickNoticeColors', () => {
  it('colors the title from the base `text` token when the theme store has no `text` (web)', () => {
    const palette = {surface: 'var(--co-theme-surface)', textSecondary: 'var(--co-theme-textSecondary)'};
    const notice = pickNoticeColors(palette, webBase);
    assert.equal(notice.title, 'var(--co-theme-text, #0F172A)');
    assert.equal(notice.card, 'var(--co-theme-surface, #FFFFFF)');
    assert.equal(notice.message, 'var(--co-theme-textSecondary, #64748B)');
  });

  it('prefers the theme store value when present', () => {
    const notice = pickNoticeColors({text: '#F1F5F9', cardBg: '#1E293B'}, webBase);
    assert.equal(notice.title, '#F1F5F9');
    assert.equal(notice.card, '#1E293B');
  });

  it('falls back to textPrimary, then to hex, and never returns an empty color', () => {
    assert.equal(pickNoticeColors({textPrimary: '#EEEEEE'}, {}).title, '#EEEEEE');
    const empty = pickNoticeColors({}, {});
    for (const [role, value] of Object.entries(empty)) {
      assert.ok(typeof value === 'string' && value.length > 0, `${role} is empty`);
    }
    assert.equal(empty.title, NOTICE_FALLBACK_HEX.title);
    assert.deepEqual(pickNoticeColors(undefined, undefined).title, NOTICE_FALLBACK_HEX.title);
  });

  it('keeps an existing CSS fallback and ignores blank tokens', () => {
    assert.equal(withHexFallback('var(--text, #0F172A)', '#000000'), 'var(--text, #0F172A)');
    assert.equal(withHexFallback('   ', '#000000'), null);
    assert.equal(pickNoticeColors({text: ''}, {text: 'var(--co-theme-text)'}).title, 'var(--co-theme-text, #0F172A)');
  });
});
