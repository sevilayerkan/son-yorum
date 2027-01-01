import { readdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { loadCatalog } from '@son-yorum/content';
import { SPECIAL_EFFECT_IDS } from '@son-yorum/engine';
import ts from 'typescript';
import { afterEach, describe, expect, it } from 'vitest';
import { cardText } from '../game/content';
import { effectName, errorText } from '../game/labels';
import { EXAMPLE_COMMENT_IDS_EN, EXAMPLE_COMMENTS, EXAMPLE_TWEET_ID_EN } from '../pages/RulesPage';
import { EN } from './en';
import { getLanguage, setLanguage, t } from './index';

afterEach(() => {
  setLanguage('tr');
});

const ROOT = fileURLToPath(new URL('..', import.meta.url));
// Developer and admin screens stay Turkish. The fixtures belong to the developer screens.
const SKIPPED = /[\\/](dev|admin)[\\/]|\.test\.tsx?$|feelFixtures|[\\/]i18n[\\/](en|index)\.ts$/;
const TURKISH = /[çğıöşüÇĞİÖŞÜ]/;
/** Language names are written in their own language. */
const UNTRANSLATED = new Set(['Türkçe']);

function insideT(node: ts.Node, file: ts.SourceFile): boolean {
  for (let up: ts.Node = node.parent; !ts.isSourceFile(up); up = up.parent) {
    if (ts.isFunctionLike(up)) return false;
    if (ts.isCallExpression(up) && up.expression.getText(file) === 't') return true;
  }
  return false;
}

function scan(): { used: Set<string>; constants: Set<string>; bare: string[] } {
  const used = new Set<string>();
  const constants = new Set<string>();
  const bare: string[] = [];
  for (const entry of readdirSync(ROOT, { recursive: true, encoding: 'utf8' })) {
    if (!/\.tsx?$/.test(entry) || SKIPPED.test(`/${entry}`)) continue;
    const file = ts.createSourceFile(
      entry,
      readFileSync(`${ROOT}/${entry}`, 'utf8'),
      ts.ScriptTarget.Latest,
      true,
      entry.endsWith('x') ? ts.ScriptKind.TSX : ts.ScriptKind.TS,
    );
    const visit = (node: ts.Node, inFunction: boolean): void => {
      if (ts.isImportDeclaration(node) || ts.isTypeNode(node)) return;
      const inside = inFunction || ts.isFunctionLike(node);
      if (ts.isStringLiteralLike(node)) {
        const parent = node.parent;
        if (ts.isCallExpression(parent) && parent.expression.getText(file) === 't')
          used.add(node.text);
        else if (TURKISH.test(node.text) && !UNTRANSLATED.has(node.text)) {
          // Module constants are translated where they are shown, because t() runs at render time.
          if (!inside) constants.add(node.text);
          else if (!insideT(node, file)) bare.push(`${entry}: ${node.text}`);
        }
      } else if (
        (ts.isJsxText(node) ||
          ts.isTemplateHead(node) ||
          ts.isTemplateMiddleOrTemplateTail(node)) &&
        TURKISH.test(node.text)
      ) {
        bare.push(`${entry}: ${node.text.trim()}`);
      }
      ts.forEachChild(node, (child) => {
        visit(child, inside);
      });
    };
    visit(file, false);
  }
  return { used, constants, bare };
}

const holes = (text: string): string[] => [...new Set(text.match(/\{\d\}/g) ?? [])].sort();

describe('interface language', () => {
  it('starts in Turkish and returns the source text', () => {
    expect(getLanguage()).toBe('tr');
    expect(t('{0} kart', 3)).toBe('3 kart');
    expect(t('Onayla##seçim')).toBe('Onayla');
  });

  it('switches every lookup, with plurals and separate meanings', () => {
    setLanguage('en');
    expect([t('{0} kart', 1), t('{0} kart', 4)]).toEqual(['1 card', '4 cards']);
    expect([t('Onayla'), t('Onayla##seçim')]).toEqual(['Approve', 'Confirm']);
    expect(effectName('attack_two')).toBe('Pile-on');
    expect(errorText('ROOM_FULL')).toBe('The room is full.');
    expect(t('Son Yorum!')).toBe('Last Comment!');
    expect(t('sözlükte olmayan metin')).toBe('sözlükte olmayan metin');
  });

  it('names all 17 special cards differently in English', () => {
    setLanguage('en');
    const names = SPECIAL_EFFECT_IDS.map((id) => effectName(id));
    expect(new Set(names).size).toBe(17);
    expect(names.filter((name) => TURKISH.test(name))).toEqual([]);
  });

  it('has an English text for everything a player can read', () => {
    const { used, constants, bare } = scan();
    expect(used.size).toBeGreaterThan(300);
    expect([...used, ...constants].filter((text) => EN[text] === undefined)).toEqual([]);
    expect(bare).toEqual([]);
  });

  it('keeps the same holes and leaves no Turkish letters', () => {
    for (const [source, english] of Object.entries(EN)) {
      for (const form of english.split('|')) expect(holes(form), source).toEqual(holes(source));
      expect(TURKISH.test(english), english).toBe(false);
    }
  });
});

describe('card language', () => {
  it('reads both decks by id, whatever the interface language is', () => {
    for (const language of ['tr', 'en'] as const) {
      const catalog = loadCatalog(language);
      for (const card of [...catalog.tweets, ...catalog.comments])
        expect(cardText(card.id)).toBe(card.text);
    }
  });

  it('has an English example round for the rules page', () => {
    expect(EXAMPLE_COMMENT_IDS_EN).toHaveLength(EXAMPLE_COMMENTS.length);
    for (const id of [EXAMPLE_TWEET_ID_EN, ...EXAMPLE_COMMENT_IDS_EN]) {
      expect(id).toMatch(/^en_/);
      expect(cardText(id)).not.toBe(id);
    }
  });
});
