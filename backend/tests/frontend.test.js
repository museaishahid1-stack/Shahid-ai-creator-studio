import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile, access } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import vm from 'node:vm';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const pages = ['index.html', 'video-studio.html', 'login.html', 'guides.html', 'contact.html', 'about.html', 'privacy.html', 'terms.html', 'disclaimer.html', 'affiliate-disclosure.html', '404.html'];

for (const page of pages) {
  test(`${page}: inline JavaScript parses and element IDs are unique`, async () => {
    const html = await readFile(path.join(root, page), 'utf8');
    const ids = [...html.matchAll(/\bid=["']([^"']+)["']/g)].map(match => match[1]);
    const duplicates = ids.filter((id, index) => ids.indexOf(id) !== index);
    assert.deepEqual([...new Set(duplicates)], [], `Duplicate HTML IDs in ${page}`);


    const links = [...html.matchAll(/\bhref=["']([^"']+)["']/g)].map(match => match[1]);
    for (const href of links) {
      if (!(href.startsWith('./') || href.startsWith('#'))) continue;
      const [relativePath, fragment] = href.split('#');
      const cleanPath = (relativePath || './').split('?')[0];
      const targetPath = href.startsWith('#') ? page : (cleanPath === './' ? 'index.html' : cleanPath.replace(/^\.\//, ''));
      const absolutePath = path.join(root, targetPath);
      await access(absolutePath);
      if (fragment) {
        const targetHtml = await readFile(absolutePath, 'utf8');
        const targetIds = new Set([...targetHtml.matchAll(/\bid=["']([^"']+)["']/g)].map(match => match[1]));
        assert.ok(targetIds.has(decodeURIComponent(fragment)), 'Broken internal link in ' + page + ': ' + href);
      }
    }

    const scripts = [...html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)];
    let inlineIndex = 0;
    for (const script of scripts) {
      const attributes = script[1];
      if (/\bsrc\s*=/.test(attributes) || /type=["']application\/ld\+json["']/.test(attributes)) continue;
      inlineIndex += 1;
      assert.doesNotThrow(
        () => new vm.Script(script[2], { filename: `${page}:inline-script-${inlineIndex}` }),
        `Invalid inline JavaScript in ${page}, script ${inlineIndex}`
      );
    }
  });
}
