const TH = require('./helpers'); const chromium = TH.chromium;
const http = require('http'), fs = require('fs');
const srv = http.createServer((q, r) => { if (q.url.indexOf('sw.js') >= 0) { r.writeHead(404); r.end(); return; } r.writeHead(200, { 'content-type': 'text/html' }); r.end(fs.readFileSync(TH.root + '/index.html')); }).listen(8785);
const tile = fs.readFileSync(TH.fixture('tile.png'));
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) process.exitCode = 1; };
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
// ---- mock Supabase (GoTrue auth, PostgREST table, two RPC functions)
const DB = { users: {}, docs: {}, codes: {}, sent: [], refreshes: 0, reqs401: 0, fail401Once: false, pageCap: 2, puts: 0, tooMany: false, deleted: 0, lists: 0 };
const CORS = { 'access-control-allow-origin': '*', 'access-control-allow-headers': 'authorization,apikey,content-type,prefer,accept,x-client-info', 'access-control-allow-methods': '*' };
const uidOf = (tok) => { const m = /^id-(u\d+)-/.exec(tok || ''); return m && m[1]; };
let tokN = 0, codeN = 0;
const session = (uid, email) => ({ access_token: 'id-' + uid + '-' + (++tokN), refresh_token: 'rf-' + uid, expires_in: 3600, token_type: 'bearer', user: { id: uid, email } });
async function supabase(route) {
  const rq = route.request(), u = new URL(rq.url()), m = rq.method();
  const js = (st, o) => route.fulfill({ status: st, contentType: 'application/json', headers: CORS, body: o === undefined ? '' : JSON.stringify(o) });
  if (DB.offline) return route.abort('internetdisconnected');
  if (m === 'OPTIONS') return route.fulfill({ status: 204, headers: CORS });
  const h = rq.headers(), b = (() => { try { return JSON.parse(rq.postData() || '{}'); } catch (e) { return {}; } })();
  if (h['apikey'] !== 'KEY1') return js(401, { message: 'Invalid API key', hint: 'Double check your Supabase `anon` or `service_role` API key.' });
  const p = u.pathname;
  if (p === '/auth/v1/otp') {
    if (DB.tooMany) return js(429, { code: 429, error_code: 'over_email_send_rate_limit', msg: 'email rate limit exceeded' });
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(b.email || '')) return js(422, { code: 422, error_code: 'validation_failed', msg: 'Unable to validate email address: invalid format' });
    if (!b.create_user && !DB.users[b.email]) return js(422, { code: 422, error_code: 'otp_disabled', msg: 'Signups not allowed for otp' });
    const c = String(100000 + (++codeN) * 7); DB.codes[b.email] = c; DB.sent.push(b.email); return js(200, {});
  }
  if (p === '/auth/v1/verify') {
    if (b.type !== 'email' || !DB.codes[b.email] || DB.codes[b.email] !== b.token) return js(403, { code: 403, error_code: 'otp_expired', msg: 'Token has expired or is invalid' });
    delete DB.codes[b.email];
    if (!DB.users[b.email]) { const uid = 'u' + (Object.keys(DB.users).length + 1); DB.users[b.email] = { uid }; DB.docs[uid] = {}; }
    return js(200, session(DB.users[b.email].uid, b.email));
  }
  if (p === '/auth/v1/token') {
    const gt = u.searchParams.get('grant_type');
    if (gt === 'password') { const us = DB.users[b.email]; if (!us || us.pw !== b.password) return js(400, { code: 400, error_code: 'invalid_credentials', msg: 'Invalid login credentials' }); return js(200, session(us.uid, b.email)); }
    if (gt === 'refresh_token') { DB.refreshes++; const uid = /^rf-(u\d+)$/.exec(b.refresh_token || ''); if (!uid || !DB.docs[uid[1]]) return js(400, { code: 400, error_code: 'refresh_token_not_found', msg: 'Invalid Refresh Token: Refresh Token Not Found' }); return js(200, session(uid[1], Object.keys(DB.users).find(k => DB.users[k].uid === uid[1]))); }
  }
  if (p.indexOf('/rest/v1/') === 0) {
    const auth = (h['authorization'] || '').replace('Bearer ', ''), uid = uidOf(auth);
    if (!uid) return js(401, { code: 'PGRST301', message: 'No suitable key or wrong key type' });
    if (DB.fail401Once) { DB.fail401Once = false; DB.reqs401++; return js(401, { code: 'PGRST301', message: 'JWT expired' }); }
    const docs = DB.docs[uid]; if (!docs) return js(401, { code: 'PGRST301', message: 'JWT expired' });
    if (p === '/rest/v1/plots' && m === 'GET') {
      DB.lists++;
      const ids = Object.keys(docs).sort(), off = +(u.searchParams.get('offset') || 0), lim = Math.min(+(u.searchParams.get('limit') || 1000), DB.pageCap);
      return js(200, ids.slice(off, off + lim).map(id => ({ id, json: docs[id].json, upd: docs[id].upd, del: docs[id].del })));
    }
    if (p === '/rest/v1/rpc/plot_put' && m === 'POST') {
      if (DB.noTables) return js(404, { code: 'PGRST202', message: 'Could not find the function public.plot_put in the schema cache' });
      const o = docs[b.p_id]; DB.puts++;
      if (!o || o.upd <= b.p_upd) docs[b.p_id] = { json: b.p_del ? '' : b.p_json, upd: b.p_upd, del: !!b.p_del };
      return route.fulfill({ status: 204, headers: CORS });
    }
    if (p === '/rest/v1/rpc/delete_my_account' && m === 'POST') {
      DB.deleted++; delete DB.docs[uid]; Object.keys(DB.users).forEach(k => { if (DB.users[k].uid === uid) delete DB.users[k]; }); return route.fulfill({ status: 204, headers: CORS });
    }
    return js(404, { code: 'PGRST202', message: 'Could not find the function ' + p + ' in the schema cache' });
  }
  return route.fulfill({ status: 404, headers: CORS, body: '{}' });
}
(async () => {
  const b = await chromium.launch(TH.launchOpts());
  const mkPhone = async () => {
    const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, hasTouch: true });
    await ctx.route('**/server.arcgisonline.com/**', r => r.fulfill({ status: 200, contentType: 'image/png', body: tile }));
    await ctx.route(/\.supabase\.co\//, supabase);
    await ctx.addInitScript(() => { window.LM_SB = { url: 'https://test.supabase.co', key: 'KEY1' }; try { if (!localStorage.getItem('lm.map.v1')) localStorage.setItem('lm.map.v1', JSON.stringify({ lat: 11.05, lon: 76.07, zoom: 18, fill: 0.12, labels: true, sides: true, saved: true, add: 'tap', loupe: true })); } catch (e) {} });
    const page = await ctx.newPage(); const errs = []; page.on('pageerror', e => errs.push(String(e)));
    await page.goto('http://localhost:8785/'); await page.waitForTimeout(400);
    return { ctx, page, errs };
  };
  const mk = async (page, name, w, h) => {
    await TH.startWay(page, 'tape'); await page.waitForSelector('#tN');
    await page.selectOption('#tN', { value: '4' });
    const sd = [w, h, w, h]; for (let i = 0; i < 4; i++) await page.fill('input[data-s="' + i + '"]', String(sd[i]));
    await page.fill('input[data-d="0-2"]', Math.hypot(w, h).toFixed(3)); await page.waitForTimeout(200);
    await page.click('#tPlace'); await page.waitForTimeout(600);
    if (await page.isVisible('#sheet button.danger')) { await page.click('#sheet button.danger'); await page.waitForTimeout(500); }
    await page.waitForSelector('#mSave'); await page.click('#mSave'); await page.waitForSelector('#sN'); await page.fill('#sN', name); await page.click('#sOk'); await page.waitForTimeout(500);
  };
  const names = (page) => page.$$eval('.plotitem b', e => e.map(x => x.textContent));
  const tab = async (page, t) => { await page.click('nav button[data-tab=' + t + ']'); await page.waitForTimeout(250); };
  const remote = (uid) => Object.values(DB.docs[uid] || {}).filter(d => !d.del).map(d => JSON.parse(d.json).name).sort();

  const signIn = async (page, email) => {
    await tab(page, 'more'); await page.fill('#acE', email); await page.click('#acCode'); await page.waitForSelector('#acC');
    await page.fill('#acC', DB.codes[email]); await page.click('#acVer'); await page.waitForSelector('#acSync'); await page.waitForTimeout(400);
  };
  const signOut = async (page) => { await tab(page, 'more'); await page.click('#acOut'); await page.click('#sheet button.danger'); await page.waitForTimeout(250); };

  // ===== phone A
  const A = await mkPhone(); let page = A.page;
  await tab(page, 'more');
  ok(await page.isVisible('#acE') && await page.isVisible('#acCode') && /Account and cloud backup/i.test(await page.innerText('#app')), 'More tab shows the email-code sign-in form');
  ok(!(await page.isVisible('#acP')), 'the password box is folded away (only for test accounts)');
  await page.screenshot({ path: TH.shot('cl1_signin.png') });
  await page.fill('#acE', 'nonsense'); await page.click('#acCode'); await page.waitForTimeout(200);
  ok(/valid email/.test(await page.innerText('#acMsg')) && DB.sent.length === 0, 'an email without @ is refused before any request');
  await page.fill('#acE', 'a@b'); await page.click('#acCode'); await page.waitForTimeout(400);
  ok(/valid email/.test(await page.innerText('#acMsg')), 'a bad email is explained when the server refuses it');
  DB.tooMany = true; await page.fill('#acE', 'a@b.com'); await page.click('#acCode'); await page.waitForTimeout(400);
  ok(/Too many tries/.test(await page.innerText('#acMsg')), 'rate limit is explained'); DB.tooMany = false;
  await page.fill('#acE', 'A@B.com '); await page.click('#acCode'); await page.waitForSelector('#acC');
  ok(DB.sent.length === 1 && DB.sent[0] === 'a@b.com' && /We sent a code to\s+a@b\.com/.test(await page.innerText('#app')), 'the code step names the email (trimmed, lower case)');
  await page.screenshot({ path: TH.shot('cl1b_code.png') });
  await page.reload(); await page.waitForTimeout(400); await tab(page, 'more');
  ok(await page.isVisible('#acC'), 'after leaving the app and coming back the code box is still there');
  await page.fill('#acC', '000000'); await page.click('#acVer'); await page.waitForTimeout(400);
  ok(/wrong or has expired/.test(await page.innerText('#acMsg')), 'a wrong code is reported');
  const old = DB.codes['a@b.com']; await page.click('#acAgain'); await page.waitForSelector('#acC'); await page.waitForTimeout(200);
  ok(DB.sent.length === 2 && DB.codes['a@b.com'] !== old, 'Send a new code makes a new code');
  await page.fill('#acC', old); await page.click('#acVer'); await page.waitForTimeout(400);
  ok(/wrong or has expired/.test(await page.innerText('#acMsg')), 'the old code no longer works');
  await page.click('#acBack'); await page.waitForTimeout(200);
  ok(await page.isVisible('#acE') && !(await page.isVisible('#acC')), 'Use another email goes back to the email box');
  await page.fill('#acE', 'a@b.com'); await page.click('#acCode'); await page.waitForSelector('#acC');
  await page.fill('#acC', DB.codes['a@b.com']); await page.click('#acVer'); await page.waitForSelector('#acSync'); await page.waitForTimeout(300);
  ok(/Signed in as\s+a@b\.com/.test(await page.innerText('#app')) && /Synced just now/.test(await page.innerText('#acMsg')), 'code accepted: signed in and synced: ' + (await page.innerText('#acMsg')));
  await page.screenshot({ path: TH.shot('cl2_signedin.png') });
  ok(await page.evaluate(() => localStorage.getItem('lm.acctpend.v1') === 'null' || localStorage.getItem('lm.acctpend.v1') === null), 'the waiting-for-code note is cleared after signing in');
  // password sign-in (for the Play reviewer): the account is made in Supabase by the owner
  await signOut(page); DB.users['a@b.com'].pw = 'secret1';
  await page.click('details.tip summary:has-text("password")'); await page.fill('#acE', 'a@b.com'); await page.fill('#acP', 'wrong'); await page.click('#acIn'); await page.waitForTimeout(400);
  ok(/Wrong email or password/.test(await page.innerText('#acMsg')), 'wrong password is reported');
  await page.fill('#acP', 'secret1'); await page.click('#acIn'); await page.waitForSelector('#acSync'); await page.waitForTimeout(300);
  ok(/Signed in as\s+a@b\.com/.test(await page.innerText('#app')), 'password sign-in works for a test account');
  await page.click('#acOut'); await page.click('#sheet button:not(.danger)'); await page.waitForTimeout(200);
  ok(await page.isVisible('#acSync'), '"Stay signed in" keeps the session');
  // save a plot: auto sync, no backup pop-up
  await mk(page, 'Plot A', 40, 25);
  ok(!/Back up your plots\?/.test(await page.innerText('#sheet')), 'no file-backup pop-up when signed in');
  await sleep(2600);
  ok(JSON.stringify(remote('u1')) === JSON.stringify(['Plot A']) && DB.puts >= 1, 'saving a plot sent it to the cloud: ' + JSON.stringify(remote('u1')));
  // ===== phone B
  const B = await mkPhone(); const pb = B.page;
  await signIn(pb, 'a@b.com');
  await tab(pb, 'plots'); ok(JSON.stringify(await names(pb)) === JSON.stringify(['Plot A']), 'a second phone gets Plot A after signing in');
  const lsB = await pb.evaluate(() => JSON.parse(localStorage.getItem('lm.plots.v1'))); ok(lsB[0].corners.length === 4 && lsB[0].tape && lsB[0].tape.hub === 0, 'the plot arrives complete (corners and tape data)');
  // delete on B -> A loses it
  await pb.click('.plotitem'); await pb.waitForSelector('#bDel'); await pb.click('#bDel'); ok(/from your account/.test(await pb.innerText('#sheet')), 'delete warning mentions the account'); await pb.click('#sheet button.danger'); await pb.waitForTimeout(300); await sleep(2400);
  ok(remote('u1').length === 0 && Object.values(DB.docs.u1).some(d => d.del && d.json === ''), 'deleting leaves a "deleted" note in the cloud');
  await page.reload(); await page.waitForTimeout(2200); await tab(page, 'plots');
  ok((await names(page)).length === 0, 'the first phone removes the deleted plot on its next sync');
  // wipe = icon deleted; restore by signing in
  await mk(page, 'Plot C', 30, 20); await sleep(2600);
  ok(JSON.stringify(remote('u1')) === JSON.stringify(['Plot C']), 'Plot C in the cloud');
  await page.evaluate(() => localStorage.clear()); await page.reload(); await page.waitForTimeout(500); await tab(page, 'plots');
  ok((await names(page)).length === 0 && !/Back up your plots/.test(await page.innerText('#app')), 'after the wipe: empty list');
  await signIn(page, 'a@b.com');
  await tab(page, 'plots'); ok(JSON.stringify(await names(page)) === JSON.stringify(['Plot C']), 'signing in again brings the plots back: ' + JSON.stringify(await names(page)));
  // newer remote wins
  const d1 = DB.docs.u1, idC = Object.keys(d1).find(k => !d1[k].del), jc = JSON.parse(d1[idC].json); jc.name = 'Plot C (edited elsewhere)';
  DB.docs.u1[idC] = { json: JSON.stringify(jc), upd: Date.now() + 5000, del: false };
  await tab(page, 'more'); await page.click('#acSync'); await page.waitForTimeout(700); await tab(page, 'plots');
  ok(JSON.stringify(await names(page)) === JSON.stringify(['Plot C (edited elsewhere)']), 'a newer copy from the cloud replaces the local one');
  // older remote loses
  DB.docs.u1[idC] = { json: JSON.stringify({ ...jc, name: 'OLD' }), upd: 5, del: false };
  await tab(page, 'more'); await page.click('#acSync'); await page.waitForTimeout(700);
  ok(JSON.parse(DB.docs.u1[idC].json).name === 'Plot C (edited elsewhere)', 'an older cloud copy is overwritten by the newer local one');
  // pagination: the server sends at most 2 rows per request
  for (let i = 0; i < 5; i++) DB.docs.u1['zz' + i] = { json: JSON.stringify({ id: 'zz' + i, name: 'Z' + i, ts: 1000 + i, upd: 1000 + i, mode: 'corners', corners: [{ lat: 11, lon: 76, acc: 1 }, { lat: 11.001, lon: 76, acc: 1 }, { lat: 11, lon: 76.001, acc: 1 }], holes: [], area: 100, per: 10, sig: 1, src: 'map' }), upd: 1000 + i, del: false };
  const l0 = DB.lists; await tab(page, 'more'); await page.click('#acSync'); await page.waitForTimeout(900); await tab(page, 'plots');
  ok((await names(page)).length === 6 && DB.lists - l0 >= 4, 'every page is read even when the server sends only 2 rows at a time (6 plots, ' + (DB.lists - l0) + ' requests): ' + (await names(page)).length);
  // token expired -> refresh; 401 once -> retry
  await page.evaluate(() => { const u = JSON.parse(localStorage.getItem('lm.acct.v1')); u.exp = 0; localStorage.setItem('lm.acct.v1', JSON.stringify(u)); });
  await page.reload(); await page.waitForTimeout(2200);
  ok(DB.refreshes >= 1, 'an expired token is refreshed (' + DB.refreshes + ')');
  const r0 = DB.refreshes; DB.fail401Once = true; await tab(page, 'more'); await page.click('#acSync'); await page.waitForTimeout(900);
  ok(DB.reqs401 === 1 && DB.refreshes === r0 + 1 && /Synced just now/.test(await page.innerText('#acMsg')), 'a 401 from the cloud triggers one refresh and a retry');
  // offline, then online
  DB.offline = true; await A.ctx.setOffline(true); await mk(page, 'Plot D', 25, 25); await sleep(2200); await tab(page, 'more');
  ok(/No internet/.test(await page.innerText('#acMsg')) && /Changes wait on this phone/.test(await page.innerText('#acMsg')), 'offline: the plot is kept and the status says so: ' + (await page.innerText('#acMsg')).replace(/\n/g, ' '));
  await tab(page, 'measure'); await page.screenshot({ path: TH.shot('cl3_waiting.png') }); ok(/Waiting to sync/.test(await page.innerText('#app')), 'Home shows that a plot waits to sync');
  DB.offline = false; await A.ctx.setOffline(false); await sleep(3500);
  ok(remote('u1').includes('Plot D'), 'back online: the waiting plot is sent without any tap');
  await tab(page, 'measure'); ok(!/Waiting to sync/.test(await page.innerText('#app')), 'the waiting notice is gone');
  // the SQL file was never run in Supabase: say what to do, then recover once it has been run
  DB.noTables = true; await mk(page, 'Plot E', 22, 22); await sleep(2600); await tab(page, 'more');
  ok(/tables are not set up/.test(await page.innerText('#acMsg')) && /Changes wait on this phone/.test(await page.innerText('#acMsg')), 'missing SQL is explained: ' + (await page.innerText('#acMsg')).replace(/\n/g, ' '));
  DB.noTables = false; await page.click('#acSync'); await page.waitForTimeout(900);
  ok(remote('u1').includes('Plot E') && /Synced just now/.test(await page.innerText('#acMsg')), 'after the SQL is run the waiting plot goes up');
  await tab(page, 'plots'); const cnt = (await names(page)).length;
  // sign out
  await signOut(page);
  await tab(page, 'plots'); ok((await names(page)).length === cnt, 'sign out keeps the plots on the phone (' + (await names(page)).length + ')');
  await tab(page, 'measure'); ok(/Sign in to save in your account/.test(await page.innerText('#app')), 'signed-out Home offers to sign in');
  // ===== delete my account
  await signIn(page, 'a@b.com'); await tab(page, 'more');
  ok(!(await page.isVisible('#acDel')), 'Delete my account is folded away until opened');
  await page.click('details.tip summary:has-text("Delete my account")'); await page.screenshot({ path: TH.shot('cl4_delete.png') });
  await page.click('#acDel'); ok(/every plot saved in the cloud/.test(await page.innerText('#sheet')), 'the delete question explains what is erased');
  await page.click('#sheet button:not(.danger)'); await page.waitForTimeout(200);
  ok(DB.deleted === 0 && !!DB.docs.u1, 'Cancel deletes nothing');
  await page.click('#acDel'); await page.click('#sheet button.danger'); await page.waitForSelector('#acE'); await page.waitForTimeout(300);
  ok(DB.deleted === 1 && !DB.docs.u1 && !DB.users['a@b.com'], 'the account and its cloud plots are deleted on the server');
  ok(await page.isVisible('#acCode') && JSON.parse(await page.evaluate(() => localStorage.getItem('lm.acct.v1') || 'null')) === null, 'the app is signed out afterwards');
  await tab(page, 'plots'); ok((await names(page)).length === cnt, 'plots stay on the phone after the account is deleted');
  // signing up again with the same email makes a new account and uploads the phone's plots
  await signIn(page, 'a@b.com'); await sleep(900);
  ok(remote('u1').length === cnt, 'a new account gets the plots from the phone (' + remote('u1').length + ')');
  ok(A.errs.length === 0 && B.errs.length === 0, 'no JS errors ' + A.errs.concat(B.errs).join('|'));
  await b.close(); srv.close();
})().catch(e => { console.log('FAIL ' + e.message); process.exit(1); });
