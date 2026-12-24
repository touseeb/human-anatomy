// One command that looks for the faults this project has had before. `node tools/check.mjs` tests the files only (1 s);
// `node tools/check.mjs page` also tests the running site (preview on port 5173, about a minute). Run it before every deploy.
import fs from 'node:fs';
import { createRequire } from 'node:module';
const R = new URL('..', import.meta.url), bad = [], ok = (test, text) => { if (!test) bad.push(text); };

// ---------- files ----------
const cards = {};
for (const f of fs.readdirSync(R).filter(f => f.endsWith('-data.js'))) for (const list of Object.values(await import(new URL(f, R)))) if (Array.isArray(list)) for (const s of list) if (s?.id) { ok(!cards[s.id], 'two cards with the id ' + s.id); cards[s.id] = s; }
const { HINDI } = await import(new URL('hindi.js', R)), { QUESTIONS } = await import(new URL('questions.js', R)), { pick } = await import(new URL('exam.js', R));
for (const id in cards) ok(HINDI[id], 'no Hindi name: ' + id);
for (const id in HINDI) ok(cards[id], 'Hindi name without a card: ' + id);
for (const s of Object.values(cards)) for (const r of s.related ?? []) ok(cards[r], `${s.id} is linked to a missing card: ${r}`);
for (const q of QUESTIONS) ok(cards[q.id] && q.why && new Set([q.right, ...q.wrong]).size === 4, 'question is damaged: ' + q.q);
ok(new Set(QUESTIONS.map(q => q.key)).size === QUESTIONS.length, 'two questions share a key');
const known = Object.fromEntries(QUESTIONS.map((q, i) => [q.key, +(i > 2)])); delete known[QUESTIONS[9].key];
ok(pick(QUESTIONS, known).slice(0, 4).map(q => QUESTIONS.indexOf(q)).sort((a, b) => a - b).join() === '0,1,2,9', 'missed questions do not come first');
const page = fs.readFileSync(new URL('index.html', R), 'utf8'), versions = new Set(page.match(/main\.js\?v=\d+/g));
ok(versions.size === 1, 'index.html asks for two versions of main.js: ' + [...versions]);
const lessons = fs.readdirSync(new URL('learn/', R)).filter(f => f.endsWith('.html')).map(f => fs.readFileSync(new URL('learn/' + f, R), 'utf8')).join('');
for (const id in cards) ok(lessons.includes(`<section id="${id}">`), 'card on no lesson page, run node tools/pages.mjs: ' + id);

// ---------- the running site ----------
if (process.argv[2] === 'page') {
  const { chromium, devices } = createRequire('/home/touseeb/Desktop/motion-reel-kit/')('playwright'); // shortcut: Playwright lives in another project of this computer; elsewhere, npm i playwright and change this line
  const b = await chromium.launch({ args: ['--use-angle=gl-egl', '--ignore-gpu-blocklist', '--enable-gpu'] });
  const visit = async (what, hash, test, { phone, block, query = '' } = {}) => {
    const c = await b.newContext(phone ? { ...devices['Pixel 5'], deviceScaleFactor: 1 } : { viewport: { width: 1100, height: 700 } }), p = await c.newPage(), errs = [], logs = [];
    p.on('console', m => { if (m.type() === 'error') errs.push(m.text()); if (m.text().includes('[check]')) logs.push(m.text()); }); p.on('pageerror', e => errs.push(e.message));
    await p.addInitScript(() => localStorage.setItem('anatomy-tour-done', '1'));
    if (block) await p.route(block, r => r.abort());
    try {
      await p.goto('http://localhost:5173/' + query + hash, { waitUntil: 'commit' });
      await p.waitForFunction(() => !document.getElementById('trouble').hidden || (window.started && !document.getElementById('intro') && document.getElementById('loading').hidden), null, { timeout: 45000 });
      await p.waitForTimeout(2500);
      await test(p, logs);
      ok(block || !errs.length, `${what}: ${errs[0]?.slice(0, 200)}`);
    } catch (e) { bad.push(`${what}: ${e.message.split('\n')[0]}`); }
    await c.close();
  };
  const card = p => p.evaluate(() => (document.getElementById('card').hidden ? null : document.getElementById('c-name').textContent)), trouble = p => p.isVisible('#trouble');
  await Promise.all([
    visit('names of the parts (?check)', '', async (p, logs) => { for (let i = 0; i < 100 && !logs.some(l => l.includes('done')); i++) await p.waitForTimeout(500); ok(logs.length === 1 && logs[0].includes('done'), '?check: ' + (logs.join(' / ').slice(0, 600) || 'did not finish')); }, { query: '?check' }),
    (async () => {
      await visit('nerve tap', '#nerves/nerves', async p => { for (const y of [300, 350, 260, 420, 200]) if (!(await card(p))) { await p.mouse.click(550, y); await p.waitForTimeout(500); } ok(await card(p), 'tapping a nerve opens no card'); });
      await visit('link to a part', '#femur', async p => ok(/Femur/.test(await card(p)), 'the link #femur opens ' + (await card(p))), { phone: true });
      await visit('medulla of the brain', '#brain/inside', async p => { await p.evaluate(() => [...document.querySelectorAll('.label.show')].find(l => /^Medulla/.test(l.textContent)).click()); await p.waitForTimeout(800); ok(/oblongata/.test(await card(p)), 'the brain’s medulla opens ' + (await card(p))); });
    })(),
    (async () => {
      await visit('three.js missing', '', async p => ok(await trouble(p), 'no message when three.js does not load'), { block: '**/three.module.min.js', phone: true });
      await visit('body missing', '', async p => ok(await trouble(p), 'no message when the body does not load'), { block: '**/body.glb*', phone: true });
      await visit('guided tour', '', async p => {
        await p.click('#help');
        for (let last = false; !last;) {
          await p.click('.tour-next'); await p.waitForTimeout(500);
          const s = await p.evaluate(async () => { // the ring waits for the organ or panel to be there
            const { STEPS } = await import('./tour.js'), t = document.getElementById('tour-t').textContent, el = STEPS.find(s => s.t === t).el, ring = document.querySelector('.tour-ring');
            for (let i = 0; i < 60 && el && ring.hidden; i++) await new Promise(r => setTimeout(r, 100));
            return { t, lost: !!el && ring.hidden, last: document.querySelector('.tour-next').textContent === 'Start exploring' };
          });
          ok(!s.lost, 'guided tour: nothing to ring at "' + s.t + '"'); last = s.last;
        }
      }, { phone: true });
      await visit('questions', '#kidney/nephron', async p => { await p.click('#questions'); await p.click('#ex-list button'); ok(await p.isVisible('#ex-next'), 'an answered question has no Next button'); }, { phone: true });
    })(),
  ]);
  await b.close();
}
console.log(bad.length ? `${bad.length} faults:\n` + bad.slice(0, 40).join('\n') : `all good: ${Object.keys(cards).length} cards, ${QUESTIONS.length} questions`);
process.exitCode = bad.length ? 1 : 0;
