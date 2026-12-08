import fs from 'node:fs';
import path from 'node:path';

import { FIELD_TYPES, isChoiceQuestion, type Brief, type BriefFieldType } from './brief-types';

export type { Brief, BriefQuestion } from './brief-types';

const BRIEFS_DIR = path.join(process.cwd(), 'src/content/briefs');

export function getBriefSlugs(): string[] {
  if (!fs.existsSync(BRIEFS_DIR)) return [];
  return fs
    .readdirSync(BRIEFS_DIR)
    .filter((file) => file.endsWith('.json'))
    .map((file) => file.replace(/\.json$/, ''));
}

export function getBrief(slug: string): Brief | undefined {
  if (!/^[a-z0-9-]+$/.test(slug)) return undefined;
  const file = path.join(BRIEFS_DIR, `${slug}.json`);
  if (!fs.existsSync(file)) return undefined;
  const raw = JSON.parse(fs.readFileSync(file, 'utf8')) as Omit<Brief, 'slug' | 'locale'> & { locale?: Brief['locale'] };
  const brief: Brief = { ...raw, locale: raw.locale ?? 'pl', slug };
  validate(brief);
  return brief;
}

// Fails the build with a readable message instead of rendering a broken form.
function validate(brief: Brief) {
  const where = `src/content/briefs/${brief.slug}.json`;
  const fail = (msg: string) => {
    throw new Error(`[brief] ${where}: ${msg}`);
  };
  for (const key of ['client', 'title', 'intro'] as const) {
    if (typeof brief[key] !== 'string' || !brief[key]) fail(`missing "${key}"`);
  }
  if (brief.accent && !/^#[0-9a-fA-F]{6}$/.test(brief.accent)) fail(`accent must be a hex colour like #4f7d6f`);
  if (brief.locale !== 'pl' && brief.locale !== 'en') fail(`unknown locale "${brief.locale}"`);
  if (!Array.isArray(brief.pages) || brief.pages.length === 0) fail('no pages');

  const seen = new Set<string>();
  for (const page of brief.pages) {
    if (!page.title) fail('page without title');
    if (!Array.isArray(page.questions) || page.questions.length === 0) {
      fail(`page "${page.title}" has no questions`);
    }
  }
  for (const q of brief.pages.flatMap((page) => page.questions)) {
    if (!q.id) fail('question without id');
    if (seen.has(q.id)) fail(`duplicate id "${q.id}"`);
    if (!(FIELD_TYPES as readonly BriefFieldType[]).includes(q.type)) fail(`"${q.id}": unknown type "${q.type}"`);
    if (isChoiceQuestion(q)) {
      if (!q.options?.length) fail(`"${q.id}": type ${q.type} needs options`);
      if (q.images && q.images.length !== q.options.length) {
        fail(`"${q.id}": images must have one entry per option`);
      }
      const unknown = q.recommended?.filter((o) => !q.options.includes(o)) ?? [];
      if (unknown.length) fail(`"${q.id}": recommended "${unknown.join('", "')}" is not one of the options`);
    }
    if (q.showIf && !seen.has(q.showIf.id)) {
      fail(`"${q.id}": showIf refers to "${q.showIf.id}", which is not an earlier question`);
    }
    seen.add(q.id);
  }
}
