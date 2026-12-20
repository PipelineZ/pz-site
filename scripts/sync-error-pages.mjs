#!/usr/bin/env node
// Writes one page per pz error code, src/content/docs/errors/pz####.md, from the
// catalog pz publishes (docs/error-catalog.json in the pz repository). Every
// failure pz reports links its page (docsUrl), so a page exists for every code;
// pages for codes no longer in the catalog are deleted.
//
// Catalog text is plain prose with `code spans`: outside the spans, < { and }
// are written as character references so the page parses as MDX too (the
// versions plugin parses every page that way, see check-mdx-safe.mjs).
//
// Usage: node scripts/sync-error-pages.mjs [path-to-pz-checkout]   (default: ../pz)
import { mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const site = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const pz = resolve(process.argv[2] ?? join(site, '..', 'pz'));
const catalog = JSON.parse(readFileSync(join(pz, 'docs', 'error-catalog.json'), 'utf8'));
const out = join(site, 'src', 'content', 'docs', 'errors');

const RETRYABLE = {
	yes: 'Yes. Running it again unchanged can succeed: the cause is usually passing (a remote that was busy or down, a timeout).',
	no: 'No. Running it again unchanged fails the same way; change the project, its input or its environment first.',
	depends: 'It depends on the cause. A failure pz reports carries `retryable` when it can tell; otherwise read the message.',
};

function escapeProse(text) {
	return text
		.split('`')
		.map((part, i) => (i % 2 === 1 ? part : part.replace(/</g, '&lt;').replace(/\{/g, '&#123;').replace(/\}/g, '&#125;')))
		.join('`');
}

function yamlString(text) {
	return JSON.stringify(text);
}

function firstSentence(text) {
	const match = /^(.*?[.!?])(\s|$)/.exec(text);
	return (match ? match[1] : text).replace(/`/g, '');
}

if (catalog.version !== 1) {
	console.error(`unknown error-catalog.json version ${catalog.version}`);
	process.exit(1);
}

mkdirSync(out, { recursive: true });
const written = new Set();
for (const entry of catalog.codes) {
	const slug = entry.code.toLowerCase();
	const file = `${slug}.md`;
	written.add(file);
	const page = [
		'---',
		`title: ${yamlString(`${entry.code}: ${entry.name}`)}`,
		`description: ${yamlString(firstSentence(entry.description))}`,
		'---',
		'',
		':::note',
		'This page is generated from the pz error catalog (`docs/error-catalog.json` in the pz repository). Edit the comment on the code in `src/Pz.Core/Validation/PzErrorCode.cs` there, then run `scripts/sync-error-pages.mjs`.',
		':::',
		'',
		escapeProse(entry.description),
		'',
		'## How to fix it',
		'',
		escapeProse(entry.fix),
		'',
		'## Can a retry fix it?',
		'',
		RETRYABLE[entry.retryable] ?? escapeProse(entry.retryable),
		'',
		'## Details',
		'',
		`- Code: \`${entry.code}\``,
		`- Name: \`${entry.name}\``,
		`- Area: \`${entry.area}\` (${entry.code.slice(0, 4)}xx)`,
		`- From a terminal: \`pz explain ${entry.code}\``,
		'',
		'See [Error codes](/reference/error-codes/) for every code, and [Run events](/reference/events/#failure-diagnostics) for the diagnostic a failed run reports.',
		'',
	].join('\n');
	writeFileSync(join(out, file), page);
}

for (const name of readdirSync(out)) {
	if (/^pz\d{4}\.md$/.test(name) && !written.has(name)) {
		rmSync(join(out, name));
	}
}

console.log(`wrote ${written.size} error pages to src/content/docs/errors/`);
