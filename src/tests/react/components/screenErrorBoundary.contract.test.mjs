// ui-common#334 (Design/UX rejection): the screen error notice follows the accepted prototype.
import {describe, it} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const source = readFileSync(new URL('../../../react/components/ScreenErrorBoundary.js', import.meta.url), 'utf8');

describe('ScreenErrorBoundary notice', () => {
  it('paints every surface and text through the notice palette (theme → base → hex fallback)', () => {
    assert.match(source, /resolveThemePalette\(/);
    assert.match(source, /pickNoticeColors\(palette, colors\)/);
    for (const token of ['palette.background', 'palette.card', 'palette.cardBorder', 'palette.title', 'palette.message', 'palette.icon', 'palette.primary', 'palette.onPrimary', 'palette.link']) {
      assert.ok(source.includes(token), `missing ${token}`);
    }
    assert.match(source, /getOnButtonColor\(\{\.\.\.colors, \.\.\.palette\}, undefined, notice\.primary\)/);
    assert.doesNotMatch(source, /['"]#[0-9a-f]{3,8}['"]/i, 'no hard-coded colors in the component');
  });

  it('gives the title an explicit color (QA: it rendered without color, black on the dark card)', () => {
    assert.match(source, /fontWeight: '700', textAlign: 'center', color: palette\.title/);
  });

  it('shows the Feather alert icon and a filled primary button of at least 44px', () => {
    assert.match(source, /react-native-vector-icons\/Feather/);
    assert.match(source, /name="alert-triangle"/);
    assert.match(source, /minHeight: 44[\s\S]*backgroundColor: palette\.primary/);
  });

  it('is never a dead end: without a previous screen it offers the devices list', () => {
    assert.match(source, /exitRoute = 'DevicesIndex'/);
    assert.match(source, /onBack\s*\?\s*\{label: screenErrorText\('back'\)[\s\S]*onExit\s*\?\s*\{label: screenErrorText\(exitLabelKey\)/);
  });

  it('offers "Tentar de novo" that clears the error and remounts the screen', () => {
    assert.match(source, /retry\(\) \{\s*this\.setState\(\{error: null\}\);/);
    assert.match(source, /onRetry=\{this\.retry\}/);
  });

  it('keeps pt-BR fallbacks for every translation key of common / screen_error', () => {
    assert.match(source, /'common', 'screen_error', key/);
    assert.match(source, /go_devices: 'Ir para Dispositivos'/);
    assert.match(source, /retry: 'Tentar de novo'/);
    assert.match(source, /back: 'Voltar'/);
    assert.match(source, /maxWidth: 440/);
  });
});
