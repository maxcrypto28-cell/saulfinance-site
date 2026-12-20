/* cc262: weekly "Bullish or Bearish this week?" poll on the Holdings page.
   Public API returns percentages plus the total vote count (cc264); never per-choice counts or IPs. */
(function () {
  'use strict';
  var API = 'https://saulfinance-pnl.onrender.com';
  var host = null, state = { week: null, bull: 0, bear: 0, has: false, total: null, mine: null, busy: false, offline: false, pending: null, failed: false };

  function lsGet(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }
  function lsSet(k, v) { try { localStorage.setItem(k, v); } catch (e) {} }
  function voteKey(week) { return 'saulPoll:' + week; }

  function build() {
    var el = document.createElement('section');
    el.id = 'weekly-poll';
    el.className = 'weekly-poll';
    el.setAttribute('aria-label', 'Weekly poll');
    el.innerHTML =
      '<div class="wp-head"><span class="wp-kicker">Weekly Poll</span><span class="wp-meta"><span class="wp-week" aria-hidden="true"></span><span class="wp-votes" aria-live="polite"></span></span></div>' +
      '<p class="wp-q">Bullish or Bearish this week?</p>' +
      '<div class="wp-btns">' +
      '<button type="button" class="wp-btn wp-bull" data-choice="bullish"><span class="wp-ico" aria-hidden="true">▲</span> Bullish</button>' +
      '<button type="button" class="wp-btn wp-bear" data-choice="bearish"><span class="wp-ico" aria-hidden="true">▼</span> Bearish</button>' +
      '</div>' +
      '<div class="wp-results" hidden>' +
      '<div class="wp-bar" role="img" aria-label="Poll results"><span class="wp-bar-bull"></span><span class="wp-bar-bear"></span></div>' +
      '<div class="wp-legend"><span class="wp-l-bull"></span><span class="wp-l-bear"></span></div>' +
      '</div>' +
      '<p class="wp-note" aria-live="polite"></p>';
    el.addEventListener('click', function (e) {
      var b = e.target.closest && e.target.closest('.wp-btn');
      if (!b || state.busy || state.mine) return;
      cast(b.getAttribute('data-choice'));
    });
    /* keep wheel / swipe page navigation from firing when interacting with the poll */
    ['wheel', 'touchstart', 'touchmove', 'touchend', 'pointerdown'].forEach(function (t) {
      el.addEventListener(t, function (e) { e.stopPropagation(); }, { passive: true });
    });
    return el;
  }

  /* cc262 desktop >=1700px: keep The Machine's left edge ~22px right of the pie's right-side ticker
     labels, and fit the poll into the top-band pocket between the index strip and the knights. */
  function desktopLayout() {
    var nh = document.getElementById('native-holdings');
    if (!nh) return;
    var panel = nh.querySelector('.holdings-table-panel');
    var desk = window.matchMedia('(min-width:1700px)').matches;
    if (!desk) {
      if (panel && panel.style.marginLeft) panel.style.marginLeft = '';
      if (host) { host.style.left = ''; host.style.right = ''; host.style.width = ''; host.style.top = ''; host.classList.remove('wp-narrow'); }
      return;
    }
    var donutSvg = nh.querySelector('.native-donut');
    var savedShift = donutSvg ? donutSvg.style.translate : '';
    if (donutSvg && savedShift) donutSvg.style.translate = ''; /* cc264: measure The Machine against the unshifted pie */
    if (panel) {
      panel.style.marginLeft = '0px';
      var maxR = -Infinity;
      nh.querySelectorAll('.donut-labels text').forEach(function (t) {
        var r = t.getBoundingClientRect();
        if (r.width > 0 && r.left > (nh.querySelector('.native-donut').getBoundingClientRect().left + nh.querySelector('.native-donut').getBoundingClientRect().width / 2)) maxR = Math.max(maxR, r.right);
      });
      if (isFinite(maxR)) {
        var pl = panel.getBoundingClientRect().left;
        var shift = pl - (maxR + 22);
        panel.style.marginLeft = (-shift).toFixed(1) + 'px';
      }
    }
    if (!host || host.parentNode !== nh) return;
    var idx = document.getElementById('index-strip-header');
    var kv = document.querySelector('#knight-anim video') || document.getElementById('knight-anim');
    var nr = nh.getBoundingClientRect();
    if (!idx || !kv) return;
    var ir = idx.getBoundingClientRect();
    var kr = kv.getBoundingClientRect();
    if (!ir.width || !kr.width) return;
    /* cc263: the battle animation (incl. sword swings / effects) reaches the video's left edge, so stop
       the poll ~16px before it; cap width at 242px (~18% narrower than cc262's 294px at 1920). */
    var left = ir.right + 12, right = kr.left - 16;
    var avail = right - left;
    host.classList.toggle('wp-narrow', avail < 236);
    var w = Math.max(150, Math.min(242, avail));
    if (avail >= 236) { left = right - w; } /* cc263: right-align against the knight gap whenever it fits */
    else { w = Math.min(avail, 190); left = left + Math.max(0, (avail - w) / 2); }
    host.style.right = 'auto';
    host.style.width = w.toFixed(1) + 'px';
    host.style.left = (left - nr.left).toFixed(1) + 'px';
    var mr = panel ? panel.getBoundingClientRect().top : nr.top + 35;
    var hgt = host.getBoundingClientRect().height;
    var top = Math.min(ir.top - 50, mr - 5 - hgt);
    host.style.top = (top - nr.top).toFixed(1) + 'px';
    if (donutSvg && savedShift) { donutSvg.style.translate = savedShift; try { if (typeof centerDesktopDonut === 'function') centerDesktopDonut(); } catch (e) {} }
  }

  function place() {
    var nh = document.getElementById('native-holdings');
    if (!nh || !nh.querySelector('.native-donut')) return false;
    if (!host) host = build();
    var mobile = window.matchMedia('(max-width:1023.98px)').matches;
    if (mobile) {
      var cc = document.getElementById('cc-landing-tracker-mob');
      var ov = nh.querySelector('.allocation-overview');
      if (cc && cc.parentNode) { if (cc.nextSibling !== host) cc.parentNode.insertBefore(host, cc.nextSibling); }
      else if (ov && host.parentNode !== ov) ov.appendChild(host);
    } else if (host.parentNode !== nh) {
      nh.appendChild(host);
    }
    desktopLayout();
    return true;
  }

  function render() {
    if (!host) return;
    var voted = !!state.mine;
    var showRes = voted || state.has;
    host.classList.toggle('is-voted', voted);
    host.classList.toggle('has-results', showRes);
    var res = host.querySelector('.wp-results');
    res.hidden = !showRes;
    var bull = state.has ? state.bull : 0, bear = state.has ? state.bear : 0;
    host.querySelector('.wp-bar-bull').style.width = bull + '%';
    host.querySelector('.wp-bar-bear').style.width = bear + '%';
    host.querySelector('.wp-bar').setAttribute('aria-label', state.has ? ('Bullish ' + bull + '%, Bearish ' + bear + '%') : 'No votes yet');
    host.querySelector('.wp-l-bull').innerHTML = '<i aria-hidden="true">▲</i> Bullish <b>' + bull + '%</b>' + (state.mine === 'bullish' ? ' <em class="wp-you">✓ you</em>' : '');
    host.querySelector('.wp-l-bear').innerHTML = (state.mine === 'bearish' ? '<em class="wp-you">you ✓</em> ' : '') + '<i aria-hidden="true">▼</i> Bearish <b>' + bear + '%</b>';
    host.querySelectorAll('.wp-btn').forEach(function (b) {
      var c = b.getAttribute('data-choice');
      b.disabled = voted;
      b.classList.toggle('is-mine', state.mine === c);
      b.classList.toggle('is-pending', state.busy && state.pending === c); /* cc267 */
      b.setAttribute('aria-pressed', state.mine === c ? 'true' : 'false');
    });
    var wk = host.querySelector('.wp-week');
    wk.textContent = state.week ? state.week.replace('-W', ' · W') : '';
    var vc = host.querySelector('.wp-votes');
    if (vc) { var t = state.total; vc.textContent = (t == null) ? '' : ((state.week ? ' · ' : '') + t + (t === 1 ? ' vote' : ' votes')); }
    desktopLayout();
    var note = host.querySelector('.wp-note');
    /* cc267: immediate feedback while a vote is saving, and a clear retry message if the save failed */
    host.classList.toggle('is-busy', state.busy);
    host.setAttribute('aria-busy', state.busy ? 'true' : 'false');
    note.classList.toggle('wp-note-pending', state.busy);
    note.classList.toggle('wp-note-failed', !state.busy && state.failed && !voted);
    note.textContent = state.busy ? 'Saving your vote…'
      : (voted ? 'Your vote is locked in for this week.'
      : (state.failed ? "Vote didn't save, tap again"
      : (state.offline ? 'Poll reconnecting…' : 'Tap to vote · one vote per week')));
  }

  function apply(d) {
    if (!d || typeof d !== 'object') return;
    if (d.week) state.week = d.week;
    state.bull = Number(d.bullish_pct) || 0;
    state.bear = Number(d.bearish_pct) || 0;
    state.has = !!d.has_votes;
    if (d.total_votes != null && isFinite(Number(d.total_votes))) state.total = Number(d.total_votes);
    var local = state.week ? lsGet(voteKey(state.week)) : null;
    if (d.your_choice === 'bullish' || d.your_choice === 'bearish') {
      state.mine = d.your_choice;
      lsSet(voteKey(state.week), d.your_choice);
    } else if (local === 'bullish' || local === 'bearish') {
      state.mine = local;
    }
    state.offline = false;
  }

  function load() {
    return fetch(API + '/poll', { cache: 'no-store', credentials: 'omit' })
      .then(function (r) { if (!r.ok) throw new Error('http ' + r.status); return r.json(); })
      .then(function (d) { apply(d); render(); })
      .catch(function () { state.offline = true; render(); });
  }

  function cast(choice) {
    if (choice !== 'bullish' && choice !== 'bearish') return;
    if (state.busy || state.mine) return;
    state.busy = true;
    state.pending = choice;
    state.failed = false;
    render(); /* cc267: react on the first click, before the network request finishes */
    fetch(API + '/poll/vote', { method: 'POST', cache: 'no-store', credentials: 'omit', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ choice: choice }) })
      .then(function (r) { return r.json().then(function (d) { return { ok: r.ok, d: d }; }); })
      .then(function (x) {
        if (!x.ok) throw new Error('vote failed');
        apply(x.d);
        if (!state.mine) { state.mine = choice; if (state.week) lsSet(voteKey(state.week), choice); }
      })
      .catch(function () { state.failed = !state.mine; }) /* cc267: not counted; allow another tap */
      .then(function () { state.busy = false; state.pending = null; if (state.mine) state.failed = false; render(); });
  }

  function init() {
    var tries = 0;
    (function wait() {
      if (place()) { render(); load(); watch(); return; }
      if (++tries < 80) setTimeout(wait, 250);
    })();
  }

  function watch() {
    var nh = document.getElementById('native-holdings');
    var t = null;
    new MutationObserver(function () {
      if (host && !host.isConnected) { clearTimeout(t); t = setTimeout(function () { place(); render(); }, 50); }
    }).observe(nh.parentNode || document.body, { childList: true, subtree: true });
    var mq = window.matchMedia('(max-width:1023.98px)');
    var onmq = function () { place(); render(); };
    if (mq.addEventListener) mq.addEventListener('change', onmq); else if (mq.addListener) mq.addListener(onmq);
    setInterval(function () { if (!document.hidden) load(); }, 60000);
    window.addEventListener('resize', function () { desktopLayout(); });
    window.addEventListener('load', function () { desktopLayout(); });
    [300, 1000, 2500, 5000].forEach(function (d) { setTimeout(desktopLayout, d); });
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(function () { desktopLayout(); });
    setInterval(function () { if (!document.hidden && window.innerWidth >= 1700) desktopLayout(); }, 2000);
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
})();
