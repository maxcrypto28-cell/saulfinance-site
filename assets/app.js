'use strict';
const $=id=>document.getElementById(id);
const MONTH_DETAIL_OPEN=new Set(); // cc264: expanded months on the Dividends monthly chart (collapsed by default)
const MOBILE=window.matchMedia?window.matchMedia('(max-width: 1023px)'):{matches:false,addEventListener(){}};
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const displayTicker=s=>String(s??'').replace(/\.TO$/i,'').replace('CRT-UN','CRT.UN');
/* cc198: Dividends page tickers link to their Yahoo Finance quote page (CAD names use the .TO listing) */
function tkCcy(t,ccy){if(ccy)return String(ccy).toUpperCase();try{const h=(typeof LAST_STATE!=='undefined'&&LAST_STATE&&LAST_STATE.holdings||[]).find(x=>displayTicker(x.symbol)===t);if(h&&h.currency)return String(h.currency).toUpperCase();}catch(e){}return 'CAD';}
function tkLink(sym,ccy){const t=displayTicker(sym);const y=tkCcy(t,ccy)==='USD'?t:t.replace('.','-')+'.TO';return `<a class="tk-link" href="https://finance.yahoo.com/quote/${encodeURIComponent(y)}" target="_blank" rel="noopener noreferrer">${String(t).replace(/&/g,'&amp;').replace(/</g,'&lt;')}</a>`;}
const HOLDING_SHORT_NAMES={
  BNS:'Scotiabank',
  CM:'CIBC',
  CNQ:'CNRL',
  CNR:'CN Rail',
  'CRT.UN':'CT REIT',
  CU:'Canadian Utilities',
  EIF:'Exchange Income',
  ENB:'Enbridge',
  H:'Hydro One',
  IRM:'Iron Mountain',
  JNJ:'J&J',
  KO:'Coca-Cola',
  LMT:'Lockheed',
  MCD:"McDonald's",
  NNN:'NNN REIT',
  NOC:'Northrop',
  O:'Realty Income',
  PEP:'Pepsi',
  POW:'Power Corp',
  PPL:'Pembina',
  PZA:'Pizza Pizza',
  RTX:'RTX',
  RY:'RBC',
  SOBO:'South Bow',
  V:'Visa',
  WM:'Waste Management',
  WMT:'Walmart'
};
function holdingLookup(sym){
  const t=displayTicker(sym);
  const list=(typeof LAST_STATE!=='undefined'&&LAST_STATE&&Array.isArray(LAST_STATE.holdings))?LAST_STATE.holdings:[];
  return list.find(h=>displayTicker(h.symbol)===t)||null;
}
function holdingFullName(sym){
  const h=holdingLookup(sym);
  let s=String((h&&h.name)||'').trim();
  if(!s)return '';
  s=s.replace(/,?\s+(Inc\.|Incorporated|Corp\.|Corporation|Ltd\.|Limited|Company|Co\.)$/i,'').trim();
  s=s.replace(/^The\s+/i,'').trim();
  return s;
}
function holdingShortName(sym){
  const t=displayTicker(sym);
  if(HOLDING_SHORT_NAMES[t])return HOLDING_SHORT_NAMES[t];
  return holdingFullName(sym);
}
function stockAnalysisUrl(h){
  const sym=String(h?.symbol||'');
  if(!sym)return '';
  const tsx=(h?.currency==='CAD')||/\.TO$/i.test(sym);
  const ticker=displayTicker(sym);
  if(!ticker)return '';
  return tsx?`https://stockanalysis.com/quote/tsx/${encodeURIComponent(ticker)}/`:`https://stockanalysis.com/stocks/${encodeURIComponent(ticker.toLowerCase())}/`;
}
function saNameLink(h,text,cls){
  const label=text??h?.name??'';
  const url=stockAnalysisUrl(h);
  const klass=cls?` class="${cls}"`:'';
  if(!url)return `<span${klass}>${esc(label)}</span>`;
  const title=h?.name?` title="${esc(h.name)}"`:'';
  return `<a${klass}${title} href="${esc(url)}" target="_blank" rel="noopener">${esc(label)}</a>`;
}
// cc106: donut ticker labels link to the same stockanalysis URL as The Machine row (leader + label wrapped so label spreading still finds its leader)
function donutLabelLink(rows,label,inner){
  const h=(rows||[]).find(r=>r.symbol===label.symbol);
  const url=h?stockAnalysisUrl(h):'';
  return url?`<a class="donut-link" href="${esc(url)}" target="_blank" rel="noopener" tabindex="-1" aria-label="${esc(label.ticker)} on Stock Analysis">${inner}</a>`:inner;
}
const money=(n,c='CAD')=>n==null?'Unavailable':(c==='CAD'?'C$':'US$')+Number(n).toLocaleString('en-CA',{minimumFractionDigits:2,maximumFractionDigits:2});
const date=s=>s?new Date(s).toLocaleString('en-CA',{timeZone:'America/Vancouver',dateStyle:'medium',timeStyle:'short'})+' Pacific':'No observation';
let timer,loading=false,LAST_STATE=null;
async function load(){if(loading)return;loading=true;try{const r=await fetch('/published_state.json',{cache:'no-store'});if(!r.ok)throw Error('Holdings data temporarily unavailable');const raw=await r.json();
 // Never block the first paint on the live PNL feed — a hung or cold API
 // used to leave "Loading the published allocation… Open original artwork".
 let pnl=typeof lastPnlData!=='undefined'?lastPnlData:null;
 if(preferredLiveTotal(pnl)==null){try{pnl=readCachedPnl();}catch(e){}}
 let s=raw;
 try{s=applyLiveHoldingsToState(raw,pnl);}catch(e){try{s=applyLiveFxToState(raw,effectiveFx(pnl));}catch(e2){s=raw;}}
 LAST_STATE=s;
 const v=s.valuation,live=s.mode==='yahoo_authorized';
 $('feed').textContent=s.feed_notice+(s.market.refreshing?' Refresh in progress.':'')+(s.market.any_stale_observations?' STALE observations are in use.':'');
 $('asof').textContent=`Reference inputs: ${s.snapshot.model_reference_date} · prepared: ${s.snapshot.prepared_date} · public read-only display`;
 $('timestamps').textContent=live?`Last successful fetch: ${date(s.market.last_success)} · Shared refresh target: five minutes; rate-limit backoff may extend this. Prices below retain their actual market-bar timestamps. No real-time guarantee.`:'Holdings capital and FX use the published portfolio figures. Daily PNL, fund total and index levels come from the live public feed.';
 $('capital-label').textContent=v.label;$('capital').textContent=money(preferredLiveTotal(pnl)??v.total_cad);$('coverage').textContent=`${v.priced_count} / ${v.holding_count} rows valued${v.complete?'':' · incomplete; missing values excluded'}`;
 $('count').textContent=v.holding_count;$('planned').textContent=`${s.holdings.filter(h=>h.status==='ACTUAL').length || s.holdings.length} ACTUAL · Wealthsimple TFSA`;
 try{paintFxCard(pnl,effectiveFx(pnl));}catch(e){}
 $('reference').textContent=money(v.reference_total_cad);
 $('holdings').innerHTML=s.holdings.map(h=>`<article class="holding"><h3 data-hot-symbol="${esc(displayTicker(h.symbol))}">${esc(h.symbol)} <small class="status">${esc(h.status)}</small></h3><p class="name">${saNameLink(h,h.name,"sa-link")}<br>${esc(h.sector)}</p><p class="fine">${live?'Observed position value':'Position value'}</p><div class="quote">${money(h.value_native,h.currency)}</div><div class="row-metrics"><span data-popup-cad-symbol="${esc(displayTicker(h.symbol))}">CAD equivalent: ${money(h.value_cad)}</span><span data-popup-weight-symbol="${esc(displayTicker(h.symbol))}">Weight: ${h.weight_cad==null?'—':(h.weight_cad*100).toFixed(2)+'%'}</span></div>${h.dividend_note?`<p class="fine div-note" data-div-note-symbol="${esc(displayTicker(h.symbol))}">${esc(h.dividend_note)}</p>`:''}${live?`<p class="quote-state">${h.quote?(h.quote.stale?'STALE cached observation':'Observed bar, possibly delayed'):'UNAVAILABLE'}<br>Market bar start: ${esc(date(h.quote?.market_bar_start))}<br>Last fetch: ${esc(date(h.quote?.fetched_at))}</p>`:''}</article>`).join('');
 const sectorNote=$('sector-note');if(sectorNote)sectorNote.textContent=v.complete?(live?'CAD weights use the observed prices/FX above, including any flagged stale values.':'CAD weights use published market values and FX. Custom mutually exclusive business categories sum to 100%.'):'Weights hidden until all required observations are available.';
 const bySector={};for(const h of s.holdings){(bySector[h.sector]=bySector[h.sector]||[]).push(h)}
 const sectorRows=$('sector-rows');if(sectorRows)sectorRows.innerHTML=Object.entries(s.sectors).sort((a,b)=>b[1]-a[1]).map(([name,w])=>{
  const members=(bySector[name]||[]).slice().sort((a,b)=>(b.weight_cad||0)-(a.weight_cad||0));
  const tickers=members.map(h=>{const t=displayTicker(h.symbol);const pct=h.weight_cad==null?'':` · ${(h.weight_cad*100).toFixed(1)}%`;return saNameLink(h,`${t}${pct}`,'sector-ticker sa-link').replace(/^<(a|span)\b/, `<$1 data-hot-symbol="${esc(t)}"`)}).join('');
  const count=members.length;
  return `<article class="sector" data-sector="${esc(name)}"><div class="sector-label"><span>${esc(name)}</span><span>${(w*100).toFixed(2)}%</span></div><div class="bar"><span style="width:${Math.max(0,Math.min(100,w*100))}%"></span></div><div class="sector-holdings" aria-label="${esc(name)} holdings">${tickers||'<span class="muted">No holdings</span>'}</div><p class="sector-count">${count} holding${count===1?'':'s'}</p></article>`;
 }).join('');
 try{layoutSectorsMobile();}catch(e){}
 await renderDesktop(s);try{if(typeof paintHotOtd==='function')paintHotOtd();}catch(e){}try{if(typeof paintWinStreak==='function')paintWinStreak();}catch(e){}try{if(typeof paintDayPct==='function')paintDayPct();}catch(e){}try{if(typeof paintAllTimePnl==='function')paintAllTimePnl();}catch(e){}try{if(typeof paintLivePrices==='function')paintLivePrices();}catch(e){}try{if(typeof paintCoveredCallLive==='function')paintCoveredCallLive();}catch(e){}try{if(typeof paintStockPerformance==='function')paintStockPerformance();}catch(e){}try{if(typeof paintNextDividend==='function')paintNextDividend();}catch(e){}clearTimeout(timer);timer=setTimeout(()=>{if(!document.hidden)load()},s.market.refreshing?2500:300000);
 }catch(e){$('feed').textContent=e.message+'; existing display is not refreshed.'}finally{loading=false}}
$('refresh').addEventListener('click',load);document.addEventListener('visibilitychange',()=>{if(!document.hidden)load()});load();

// Nine physical panels; ONLY the five content panels are navigation destinations.
(()=>{
 const slides=[...document.querySelectorAll('.slide')],deck=$('deck'),stops=[0,2,4,6,8];
 const nav=[...document.querySelectorAll('[data-page]')],ids=stops.map(i=>slides[i].id);
 const motion=window.matchMedia?window.matchMedia('(prefers-reduced-motion: reduce)'):{matches:false};
 const GLIDE_MS=900,WHEEL_IDLE_MS=260,MIN_WHEEL_PX=4;
 let page=0,lockedUntil=0,lastWheel=-Infinity,wheelConsumed=false,touchStart=null;
 const dialogOpen=()=>!!document.querySelector('dialog[open]')||document.body.classList.contains('stock-performance-open');
 const moving=()=>!motion.matches&&performance.now()<lockedUntil;
 function goTo(value,instant=false,opts={}){
  const next=Math.max(0,Math.min(stops.length-1,Number(value)));if(!Number.isInteger(next)||(!instant&&moving()))return false;
  if(!instant&&next===page){
    if(page===0&&document.body.classList.contains('stock-performance-open')&&!opts.keepHash){
      try{if(typeof closeStockPerformance==='function')closeStockPerformance({fromNav:true});}catch(e){}
      history.replaceState(null,'','#holdings-page');
    }
    return false;
  }
  const old=slides[stops[page]],moveFocus=old?.contains(document.activeElement);page=next;
  lockedUntil=performance.now()+(instant||motion.matches?0:GLIDE_MS);
  const previousTransition=deck.style.transition;if(instant)deck.style.transition='none';
  deck.style.transform=`translate3d(${-stops[page]*100}%,0,0)`;
  if(instant){void deck.offsetWidth;deck.style.transition=previousTransition||''}
  $('portfolio-deck').scrollLeft=0;$('portfolio-deck').scrollTop=0;
  if(MOBILE.matches&&!instant)slides[stops[page]].scrollTop=0;
  slides.forEach((slide,i)=>{const active=i===stops[page];slide.inert=!active;slide.setAttribute('aria-hidden',String(!active))});
  nav.forEach(button=>{if(Number(button.dataset.page)===page)button.setAttribute('aria-current','page');else button.removeAttribute('aria-current')});
  $('page-counter').textContent=`Page ${page+1} of ${stops.length}`;
  try{const kicker=document.querySelector('p.header-holdings-kicker');if(kicker)kicker.textContent=`CONTENT PAGE ${page+1} / ${stops.length}`;}catch(e){}
  try{document.body.classList.toggle('cc-tab-active', ids[page]==='covered-calls');}catch(e){}
  $('previous-slide').disabled=page===0;$('next-slide').disabled=page===stops.length-1;
  history.replaceState(null,'',opts.keepHash?location.hash:`#${ids[page]}`);
  if(!opts.keepHash){try{if(typeof closeStockPerformance==='function')closeStockPerformance({fromNav:true});}catch(e){}}
  if(moveFocus)slides[stops[page]].querySelector('h2')?.focus({preventScroll:true});
  try{if(typeof layoutHeaderLasers==='function')requestAnimationFrame(()=>requestAnimationFrame(layoutHeaderLasers));}catch(e){}
  return true;
 }
 nav.forEach(button=>button.addEventListener('click',()=>goTo(button.dataset.page)));
 $('previous-slide').addEventListener('click',()=>goTo(page-1));$('next-slide').addEventListener('click',()=>goTo(page+1));
 document.addEventListener('keydown',event=>{
  if(dialogOpen()||event.ctrlKey||event.metaKey||event.altKey||event.shiftKey||event.target.closest('input,textarea,select,[contenteditable="true"]'))return;
  if(['ArrowRight','ArrowLeft','Home','End'].includes(event.key)){
   if(event.cancelable)event.preventDefault();
   if(!event.repeat)goTo(event.key==='Home'?0:event.key==='End'?stops.length-1:page+(event.key==='ArrowRight'?1:-1));
  }
 });
 const viewport=$('portfolio-deck');
 viewport.addEventListener('wheel',event=>{
  if(event.ctrlKey||event.metaKey||dialogOpen())return;
  /* cc261: if the current page has ANY vertical scrolling available (the slide itself or a scrollable area inside it,
     e.g. the Covered Calls cards / Call history), a vertical wheel only scrolls that page and never changes pages,
     even at the top or bottom. Page changes by wheel only when the page has no scrolling at all. Tabs / Back / Forward unchanged. */
  if(!MOBILE.matches&&Math.abs(event.deltaY)>=Math.abs(event.deltaX)){
   const sl=slides[stops[page]]||event.target.closest('.slide');
   const canScrollY=el=>{if(!el||el.clientHeight<=0)return false;const oy=getComputedStyle(el).overflowY;return (oy==='auto'||oy==='scroll'||oy==='overlay')&&el.scrollHeight>el.clientHeight+2;};
   if(sl&&(canScrollY(sl)||[...sl.querySelectorAll('*')].some(canScrollY)))return;
  }
  if(event.target.closest&&event.target.closest('[data-scroll-region]'))return;
  // Mobile pages scroll vertically; only a horizontal wheel/trackpad gesture changes pages there.
  if(MOBILE.matches&&Math.abs(event.deltaY)>=Math.abs(event.deltaX))return;
  const now=performance.now(),scale=event.deltaMode===1?16:event.deltaMode===2?window.innerHeight:1;
  const delta=(Math.abs(event.deltaX)>Math.abs(event.deltaY)?event.deltaX:event.deltaY)*scale;if(!delta)return;
  if(now-lastWheel>WHEEL_IDLE_MS)wheelConsumed=false;lastWheel=now;
  if(event.cancelable)event.preventDefault();
  if(moving()){wheelConsumed=true;return}
  if(wheelConsumed||Math.abs(delta)<MIN_WHEEL_PX)return;
  // A single ordinary wheel event commits a complete page glide. Momentum cannot add a second page.
  wheelConsumed=true;goTo(page+Math.sign(delta));
 },{passive:false});
 viewport.addEventListener('touchstart',event=>{
  const region=event.target&&event.target.closest&&event.target.closest('[data-scroll-region]'),mobileRegion=region&&MOBILE.matches&&region.scrollWidth<=region.clientWidth+1;
  const t=event.touches&&event.touches[0];
  if(!t||event.touches.length!==1||moving()||dialogOpen()||(event.target&&event.target.closest&&event.target.closest('button'))||(region&&!mobileRegion)){touchStart=null;return}
  touchStart={x:t.clientX,y:t.clientY,axis:null};
 },{passive:true});
 viewport.addEventListener('touchmove',event=>{
  const start=touchStart,t=event.touches&&event.touches[0];
  if(!start||!t||event.touches.length!==1)return;
  const dx=start.x-t.clientX,dy=start.y-t.clientY;
  if(!start.axis){
    if(Math.max(Math.abs(dx),Math.abs(dy))<8)return;
    start.axis=Math.abs(dx)>Math.abs(dy)?'x':'y';
  }
  // Horizontal page swipe: prevent the slide from also scrolling. Vertical: allow pan-y.
  if(start.axis==='x'&&event.cancelable)event.preventDefault();
 },{passive:false});
 viewport.addEventListener('touchend',event=>{
  const start=touchStart;touchStart=null;
  const t=event.changedTouches&&event.changedTouches[0];
  if(!start||!t||event.touches.length||event.changedTouches.length!==1)return;
  const dx=start.x-t.clientX,dy=start.y-t.clientY;
  const horizontal=start.axis==='x'||(!start.axis&&Math.abs(dx)>Math.abs(dy)*1.25);
  if(horizontal&&Math.abs(dx)>45&&Math.abs(dx)>Math.abs(dy)*1.25){if(event.cancelable)event.preventDefault();goTo(page+Math.sign(dx))}
 },{passive:false});
 viewport.addEventListener('touchcancel',()=>{touchStart=null},{passive:true});
 document.querySelectorAll('[data-open]').forEach(button=>button.addEventListener('click',()=>$(button.dataset.open).showModal()));
 document.querySelectorAll('[data-close]').forEach(button=>button.addEventListener('click',()=>button.closest('dialog').close()));
 function pageForHash(){if(typeof performanceHash==='function'&&performanceHash())return 0;let hash=location.hash.slice(1);if(hash==='income')hash='dividends';const found=ids.indexOf(hash);if(found>=0)return found;const physical=slides.findIndex(s=>s.id===hash);return physical>=0?Math.min(stops.length-1,Math.ceil(physical/2)):0}
 window.addEventListener('hashchange',()=>{const sym=typeof performanceHash==='function'?performanceHash():'';if(sym){goTo(0,true,{keepHash:true});try{if(typeof openStockPerformance==='function')openStockPerformance(sym,{fromHash:true});}catch(e){}return;}try{if(typeof closeStockPerformance==='function')closeStockPerformance({fromNav:true});}catch(e){}if(!goTo(pageForHash()))history.replaceState(null,'',`#${ids[page]}`)});
 const bootSym=typeof performanceHash==='function'?performanceHash():'';
 goTo(pageForHash(),true,bootSym?{keepHash:true}:{});
 if(bootSym){try{if(typeof openStockPerformance==='function')openStockPerformance(bootSym,{fromHash:true});}catch(e){}}
})();

const MODEL_DISPLAY={"monthly":[["Jan",306.5352860552,286.54999314692],["Feb",220.27041925000003,199.9465395625],["Mar",579.0290366777,546.754811276045],["Apr",230.51533525,217.9280349625],["May",251.16495025,230.2118909125],["Jun",579.0290366777,546.754811276045],["Jul",253.02080424999997,241.0626836125],["Aug",220.27041925000003,199.9465395625],["Sep",583.2235676777,550.320162626045],["Oct",253.02080424999997,241.0626836125],["Nov",220.27041925000003,199.9465395625],["Dec",529.7090858725,504.832853091625]],"annual":[["Bearish",1,3040.922312061721,2843.1683072530604,98839.81792042643,-0.12746834533183193],["Bearish",2,3135.3978049698617,2936.7928705980858,102037.51920783415,-0.099239887872687],["Bearish",3,3294.4450379248146,3086.1052225413086,108053.3187271208,-0.04613400788269173],["Bearish",4,3464.522074094691,3248.482715009007,115161.67933226643,0.01661671112186003],["Bearish",5,3668.391141871632,3437.7345760516055,121755.71541309974,0.07482710986200236],["Neutral",1,3528.2542293332426,3292.014024319578,122337.4077015088,0.07996213485083703],["Neutral",2,3772.05028301782,3523.5326540417354,132367.13586383127,0.1685019105552863],["Neutral",3,4023.747231034638,3758.9522229503427,142576.36341694836,0.25862625919559457],["Neutral",4,4272.717506040086,3991.7368564620465,154132.20001645316,0.3606381147552473],["Neutral",5,4559.018826643058,4258.935779925718,165718.89420769038,0.46292237293703975],["Bullish",1,3623.259993775615,3381.5533356662913,128184.55499242317,0.1315791977731644],["Bullish",2,3991.125703344346,3729.7644671796525,145142.0809183089,0.28127573168526965],["Bullish",3,4382.258816573044,4097.181338642599,163575.20286470393,0.4439984352573929],["Bullish",4,4786.969511313348,4475.3172536226,184785.31124060167,0.6312356372908119],["Bullish",5,5254.653753414544,4912.888654963636,207616.47451287173,0.8327830812975456]],"paths":{"Bearish":[112146.34043553405,110811.98826531622,109443.52623834036,108357.12722106269,107043.46953132116,105753.87793726262,104714.58587273868,103472.32179521224,102204.90979167879,101233.13092697781,100049.66947567399,98839.81792042643,99249.74312022806,99462.51938709,99621.02897571678,100045.69592686219,100240.88708896196,100445.93398485154,100875.90502458808,101090.88987240999,101263.29304667209,101693.38454648253,101892.1919306601,102037.51920783415,102687.66034656546,103133.60700621636,103511.99710646935,104148.74469234332,104559.53353301098,104968.85859609437,105609.33541486792,106054.95458342046,106453.61099831463,107136.03515219211,107616.75613333269,108053.3187271208,108772.36407751842,109312.7842540555,109790.09433262672,110549.38701884501,111085.00886913866,111621.3914183213,112391.98133329277,112942.98898558751,113425.86924348302,114192.14646445512,114714.20118613158,115161.67933226643,115886.12416257644,116382.7334214197,116795.53786256225,117492.20936618521,117932.19255772805,118376.01588250037,119076.7819400763,119555.71537001629,119988.41103236479,120738.91190599003,121267.3000989456,121755.71541309974],"Neutral":[114192.47641390325,114857.1292536101,115472.84730102375,116395.33670329864,117038.71167365547,117706.57239936953,118645.60238829051,119326.29203285345,119977.30697188497,120950.30640375972,121661.64250290592,122337.4077015088,123341.48541821392,124098.95291787418,124803.87562076125,125835.2681515727,126567.86088125597,127328.3076585841,128371.17358547816,129132.54810866414,129847.33161352799,130904.46162981716,131660.82979432226,132367.13586383127,133424.09314811337,134180.95515435725,134868.47062276033,135904.99594929052,136615.49621767833,137349.22973941662,138395.11725476474,139159.96009008918,139880.75149843202,140982.99266168333,141805.14886022787,142576.36341694836,143750.37671601004,144612.5485475213,145418.45463218106,146607.34494468174,147463.52513693922,148332.91169603166,149535.54140806114,150421.92840343493,151239.37981362955,152453.8640648636,153329.88674436262,154132.20001645316,155355.4379678854,156203.50947413102,156974.2406085563,158149.36692862972,158960.77460698338,159777.47978095018,160961.16244848934,161833.26942777468,162641.01348719827,163893.79469193393,164838.99512150904,165718.89420769038],"Bullish":[114647.2950651813,115766.1869328458,116837.99927017845,118233.9732773308,119350.95883251134,120501.43848126831,121933.86057934118,123110.05047504752,124265.38820656175,125754.61916802434,126982.43477571166,128184.55499242317,129741.80098402286,131038.94241063284,132287.8028994177,133883.73419925052,135173.1919491179,136500.92376860895,138131.0174218621,139474.5455353485,140779.39888310793,142451.3372165944,143817.5160288573,145142.0809183089,146860.7149563469,148269.68630746132,149614.0339928677,151342.92310872045,152718.6386218889,154128.40105859912,155881.00435773132,157328.41668544838,158736.80028358684,160564.20172150314,162089.16674305932,163575.20286470393,165522.5542449971,167126.75490464683,168680.913374096,170670.5461359096,172297.30021078934,173953.39290579606,175991.59852013772,177687.14019554647,179321.5432681036,181410.0279374556,183131.21212540194,184785.31124060167,186943.24960527485,188677.06438466645,190335.2290422559,192465.02332601554,194179.78056454932,195911.40480939602,198069.63197993423,199871.5613785776,201610.2092169194,203866.12775594447,205772.1043448722,207616.47451287173]},"source_note":"Holdings/monthly income reflect the actual Wealthsimple TFSA basket (26 names); multi-year paths remain original illustrative v3 scenarios."};
const OPEN_CALENDAR={"start":1767243600000,"end":1830315599000,"sessions":[[1767364200000,"NYSE + TSX"],[1767623400000,"NYSE + TSX"],[1767709800000,"NYSE + TSX"],[1767796200000,"NYSE + TSX"],[1767882600000,"NYSE + TSX"],[1767969000000,"NYSE + TSX"],[1768228200000,"NYSE + TSX"],[1768314600000,"NYSE + TSX"],[1768401000000,"NYSE + TSX"],[1768487400000,"NYSE + TSX"],[1768573800000,"NYSE + TSX"],[1768833000000,"TSX"],[1768919400000,"NYSE + TSX"],[1769005800000,"NYSE + TSX"],[1769092200000,"NYSE + TSX"],[1769178600000,"NYSE + TSX"],[1769437800000,"NYSE + TSX"],[1769524200000,"NYSE + TSX"],[1769610600000,"NYSE + TSX"],[1769697000000,"NYSE + TSX"],[1769783400000,"NYSE + TSX"],[1770042600000,"NYSE + TSX"],[1770129000000,"NYSE + TSX"],[1770215400000,"NYSE + TSX"],[1770301800000,"NYSE + TSX"],[1770388200000,"NYSE + TSX"],[1770647400000,"NYSE + TSX"],[1770733800000,"NYSE + TSX"],[1770820200000,"NYSE + TSX"],[1770906600000,"NYSE + TSX"],[1770993000000,"NYSE + TSX"],[1771338600000,"NYSE + TSX"],[1771425000000,"NYSE + TSX"],[1771511400000,"NYSE + TSX"],[1771597800000,"NYSE + TSX"],[1771857000000,"NYSE + TSX"],[1771943400000,"NYSE + TSX"],[1772029800000,"NYSE + TSX"],[1772116200000,"NYSE + TSX"],[1772202600000,"NYSE + TSX"],[1772461800000,"NYSE + TSX"],[1772548200000,"NYSE + TSX"],[1772634600000,"NYSE + TSX"],[1772721000000,"NYSE + TSX"],[1772807400000,"NYSE + TSX"],[1773063000000,"NYSE + TSX"],[1773149400000,"NYSE + TSX"],[1773235800000,"NYSE + TSX"],[1773322200000,"NYSE + TSX"],[1773408600000,"NYSE + TSX"],[1773667800000,"NYSE + TSX"],[1773754200000,"NYSE + TSX"],[1773840600000,"NYSE + TSX"],[1773927000000,"NYSE + TSX"],[1774013400000,"NYSE + TSX"],[1774272600000,"NYSE + TSX"],[1774359000000,"NYSE + TSX"],[1774445400000,"NYSE + TSX"],[1774531800000,"NYSE + TSX"],[1774618200000,"NYSE + TSX"],[1774877400000,"NYSE + TSX"],[1774963800000,"NYSE + TSX"],[1775050200000,"NYSE + TSX"],[1775136600000,"NYSE + TSX"],[1775482200000,"NYSE + TSX"],[1775568600000,"NYSE + TSX"],[1775655000000,"NYSE + TSX"],[1775741400000,"NYSE + TSX"],[1775827800000,"NYSE + TSX"],[1776087000000,"NYSE + TSX"],[1776173400000,"NYSE + TSX"],[1776259800000,"NYSE + TSX"],[1776346200000,"NYSE + TSX"],[1776432600000,"NYSE + TSX"],[1776691800000,"NYSE + TSX"],[1776778200000,"NYSE + TSX"],[1776864600000,"NYSE + TSX"],[1776951000000,"NYSE + TSX"],[1777037400000,"NYSE + TSX"],[1777296600000,"NYSE + TSX"],[1777383000000,"NYSE + TSX"],[1777469400000,"NYSE + TSX"],[1777555800000,"NYSE + TSX"],[1777642200000,"NYSE + TSX"],[1777901400000,"NYSE + TSX"],[1777987800000,"NYSE + TSX"],[1778074200000,"NYSE + TSX"],[1778160600000,"NYSE + TSX"],[1778247000000,"NYSE + TSX"],[1778506200000,"NYSE + TSX"],[1778592600000,"NYSE + TSX"],[1778679000000,"NYSE + TSX"],[1778765400000,"NYSE + TSX"],[1778851800000,"NYSE + TSX"],[1779111000000,"NYSE"],[1779197400000,"NYSE + TSX"],[1779283800000,"NYSE + TSX"],[1779370200000,"NYSE + TSX"],[1779456600000,"NYSE + TSX"],[1779715800000,"TSX"],[1779802200000,"NYSE + TSX"],[1779888600000,"NYSE + TSX"],[1779975000000,"NYSE + TSX"],[1780061400000,"NYSE + TSX"],[1780320600000,"NYSE + TSX"],[1780407000000,"NYSE + TSX"],[1780493400000,"NYSE + TSX"],[1780579800000,"NYSE + TSX"],[1780666200000,"NYSE + TSX"],[1780925400000,"NYSE + TSX"],[1781011800000,"NYSE + TSX"],[1781098200000,"NYSE + TSX"],[1781184600000,"NYSE + TSX"],[1781271000000,"NYSE + TSX"],[1781530200000,"NYSE + TSX"],[1781616600000,"NYSE + TSX"],[1781703000000,"NYSE + TSX"],[1781789400000,"NYSE + TSX"],[1781875800000,"TSX"],[1782135000000,"NYSE + TSX"],[1782221400000,"NYSE + TSX"],[1782307800000,"NYSE + TSX"],[1782394200000,"NYSE + TSX"],[1782480600000,"NYSE + TSX"],[1782739800000,"NYSE + TSX"],[1782826200000,"NYSE + TSX"],[1782912600000,"NYSE"],[1782999000000,"NYSE + TSX"],[1783085400000,"TSX"],[1783344600000,"NYSE + TSX"],[1783431000000,"NYSE + TSX"],[1783517400000,"NYSE + TSX"],[1783603800000,"NYSE + TSX"],[1783690200000,"NYSE + TSX"],[1783949400000,"NYSE + TSX"],[1784035800000,"NYSE + TSX"],[1784122200000,"NYSE + TSX"],[1784208600000,"NYSE + TSX"],[1784295000000,"NYSE + TSX"],[1784554200000,"NYSE + TSX"],[1784640600000,"NYSE + TSX"],[1784727000000,"NYSE + TSX"],[1784813400000,"NYSE + TSX"],[1784899800000,"NYSE + TSX"],[1785159000000,"NYSE + TSX"],[1785245400000,"NYSE + TSX"],[1785331800000,"NYSE + TSX"],[1785418200000,"NYSE + TSX"],[1785504600000,"NYSE + TSX"],[1785763800000,"NYSE"],[1785850200000,"NYSE + TSX"],[1785936600000,"NYSE + TSX"],[1786023000000,"NYSE + TSX"],[1786109400000,"NYSE + TSX"],[1786368600000,"NYSE + TSX"],[1786455000000,"NYSE + TSX"],[1786541400000,"NYSE + TSX"],[1786627800000,"NYSE + TSX"],[1786714200000,"NYSE + TSX"],[1786973400000,"NYSE + TSX"],[1787059800000,"NYSE + TSX"],[1787146200000,"NYSE + TSX"],[1787232600000,"NYSE + TSX"],[1787319000000,"NYSE + TSX"],[1787578200000,"NYSE + TSX"],[1787664600000,"NYSE + TSX"],[1787751000000,"NYSE + TSX"],[1787837400000,"NYSE + TSX"],[1787923800000,"NYSE + TSX"],[1788183000000,"NYSE + TSX"],[1788269400000,"NYSE + TSX"],[1788355800000,"NYSE + TSX"],[1788442200000,"NYSE + TSX"],[1788528600000,"NYSE + TSX"],[1788874200000,"NYSE + TSX"],[1788960600000,"NYSE + TSX"],[1789047000000,"NYSE + TSX"],[1789133400000,"NYSE + TSX"],[1789392600000,"NYSE + TSX"],[1789479000000,"NYSE + TSX"],[1789565400000,"NYSE + TSX"],[1789651800000,"NYSE + TSX"],[1789738200000,"NYSE + TSX"],[1789997400000,"NYSE + TSX"],[1790083800000,"NYSE + TSX"],[1790170200000,"NYSE + TSX"],[1790256600000,"NYSE + TSX"],[1790343000000,"NYSE + TSX"],[1790602200000,"NYSE + TSX"],[1790688600000,"NYSE + TSX"],[1790775000000,"NYSE + TSX"],[1790861400000,"NYSE + TSX"],[1790947800000,"NYSE + TSX"],[1791207000000,"NYSE + TSX"],[1791293400000,"NYSE + TSX"],[1791379800000,"NYSE + TSX"],[1791466200000,"NYSE + TSX"],[1791552600000,"NYSE + TSX"],[1791811800000,"NYSE"],[1791898200000,"NYSE + TSX"],[1791984600000,"NYSE + TSX"],[1792071000000,"NYSE + TSX"],[1792157400000,"NYSE + TSX"],[1792416600000,"NYSE + TSX"],[1792503000000,"NYSE + TSX"],[1792589400000,"NYSE + TSX"],[1792675800000,"NYSE + TSX"],[1792762200000,"NYSE + TSX"],[1793021400000,"NYSE + TSX"],[1793107800000,"NYSE + TSX"],[1793194200000,"NYSE + TSX"],[1793280600000,"NYSE + TSX"],[1793367000000,"NYSE + TSX"],[1793629800000,"NYSE + TSX"],[1793716200000,"NYSE + TSX"],[1793802600000,"NYSE + TSX"],[1793889000000,"NYSE + TSX"],[1793975400000,"NYSE + TSX"],[1794234600000,"NYSE + TSX"],[1794321000000,"NYSE + TSX"],[1794407400000,"NYSE + TSX"],[1794493800000,"NYSE + TSX"],[1794580200000,"NYSE + TSX"],[1794839400000,"NYSE + TSX"],[1794925800000,"NYSE + TSX"],[1795012200000,"NYSE + TSX"],[1795098600000,"NYSE + TSX"],[1795185000000,"NYSE + TSX"],[1795444200000,"NYSE + TSX"],[1795530600000,"NYSE + TSX"],[1795617000000,"NYSE + TSX"],[1795703400000,"TSX"],[1795789800000,"NYSE + TSX"],[1796049000000,"NYSE + TSX"],[1796135400000,"NYSE + TSX"],[1796221800000,"NYSE + TSX"],[1796308200000,"NYSE + TSX"],[1796394600000,"NYSE + TSX"],[1796653800000,"NYSE + TSX"],[1796740200000,"NYSE + TSX"],[1796826600000,"NYSE + TSX"],[1796913000000,"NYSE + TSX"],[1796999400000,"NYSE + TSX"],[1797258600000,"NYSE + TSX"],[1797345000000,"NYSE + TSX"],[1797431400000,"NYSE + TSX"],[1797517800000,"NYSE + TSX"],[1797604200000,"NYSE + TSX"],[1797863400000,"NYSE + TSX"],[1797949800000,"NYSE + TSX"],[1798036200000,"NYSE + TSX"],[1798122600000,"NYSE + TSX"],[1798468200000,"NYSE"],[1798554600000,"NYSE + TSX"],[1798641000000,"NYSE + TSX"],[1798727400000,"NYSE + TSX"],[1799073000000,"NYSE + TSX"],[1799159400000,"NYSE + TSX"],[1799245800000,"NYSE + TSX"],[1799332200000,"NYSE + TSX"],[1799418600000,"NYSE + TSX"],[1799677800000,"NYSE + TSX"],[1799764200000,"NYSE + TSX"],[1799850600000,"NYSE + TSX"],[1799937000000,"NYSE + TSX"],[1800023400000,"NYSE + TSX"],[1800282600000,"TSX"],[1800369000000,"NYSE + TSX"],[1800455400000,"NYSE + TSX"],[1800541800000,"NYSE + TSX"],[1800628200000,"NYSE + TSX"],[1800887400000,"NYSE + TSX"],[1800973800000,"NYSE + TSX"],[1801060200000,"NYSE + TSX"],[1801146600000,"NYSE + TSX"],[1801233000000,"NYSE + TSX"],[1801492200000,"NYSE + TSX"],[1801578600000,"NYSE + TSX"],[1801665000000,"NYSE + TSX"],[1801751400000,"NYSE + TSX"],[1801837800000,"NYSE + TSX"],[1802097000000,"NYSE + TSX"],[1802183400000,"NYSE + TSX"],[1802269800000,"NYSE + TSX"],[1802356200000,"NYSE + TSX"],[1802442600000,"NYSE + TSX"],[1802788200000,"NYSE + TSX"],[1802874600000,"NYSE + TSX"],[1802961000000,"NYSE + TSX"],[1803047400000,"NYSE + TSX"],[1803306600000,"NYSE + TSX"],[1803393000000,"NYSE + TSX"],[1803479400000,"NYSE + TSX"],[1803565800000,"NYSE + TSX"],[1803652200000,"NYSE + TSX"],[1803911400000,"NYSE + TSX"],[1803997800000,"NYSE + TSX"],[1804084200000,"NYSE + TSX"],[1804170600000,"NYSE + TSX"],[1804257000000,"NYSE + TSX"],[1804516200000,"NYSE + TSX"],[1804602600000,"NYSE + TSX"],[1804689000000,"NYSE + TSX"],[1804775400000,"NYSE + TSX"],[1804861800000,"NYSE + TSX"],[1805117400000,"NYSE + TSX"],[1805203800000,"NYSE + TSX"],[1805290200000,"NYSE + TSX"],[1805376600000,"NYSE + TSX"],[1805463000000,"NYSE + TSX"],[1805722200000,"NYSE + TSX"],[1805808600000,"NYSE + TSX"],[1805895000000,"NYSE + TSX"],[1805981400000,"NYSE + TSX"],[1806327000000,"NYSE + TSX"],[1806413400000,"NYSE + TSX"],[1806499800000,"NYSE + TSX"],[1806586200000,"NYSE + TSX"],[1806672600000,"NYSE + TSX"],[1806931800000,"NYSE + TSX"],[1807018200000,"NYSE + TSX"],[1807104600000,"NYSE + TSX"],[1807191000000,"NYSE + TSX"],[1807277400000,"NYSE + TSX"],[1807536600000,"NYSE + TSX"],[1807623000000,"NYSE + TSX"],[1807709400000,"NYSE + TSX"],[1807795800000,"NYSE + TSX"],[1807882200000,"NYSE + TSX"],[1808141400000,"NYSE + TSX"],[1808227800000,"NYSE + TSX"],[1808314200000,"NYSE + TSX"],[1808400600000,"NYSE + TSX"],[1808487000000,"NYSE + TSX"],[1808746200000,"NYSE + TSX"],[1808832600000,"NYSE + TSX"],[1808919000000,"NYSE + TSX"],[1809005400000,"NYSE + TSX"],[1809091800000,"NYSE + TSX"],[1809351000000,"NYSE + TSX"],[1809437400000,"NYSE + TSX"],[1809523800000,"NYSE + TSX"],[1809610200000,"NYSE + TSX"],[1809696600000,"NYSE + TSX"],[1809955800000,"NYSE + TSX"],[1810042200000,"NYSE + TSX"],[1810128600000,"NYSE + TSX"],[1810215000000,"NYSE + TSX"],[1810301400000,"NYSE + TSX"],[1810560600000,"NYSE + TSX"],[1810647000000,"NYSE + TSX"],[1810733400000,"NYSE + TSX"],[1810819800000,"NYSE + TSX"],[1810906200000,"NYSE + TSX"],[1811165400000,"NYSE"],[1811251800000,"NYSE + TSX"],[1811338200000,"NYSE + TSX"],[1811424600000,"NYSE + TSX"],[1811511000000,"NYSE + TSX"],[1811770200000,"TSX"],[1811856600000,"NYSE + TSX"],[1811943000000,"NYSE + TSX"],[1812029400000,"NYSE + TSX"],[1812115800000,"NYSE + TSX"],[1812375000000,"NYSE + TSX"],[1812461400000,"NYSE + TSX"],[1812547800000,"NYSE + TSX"],[1812634200000,"NYSE + TSX"],[1812720600000,"NYSE + TSX"],[1812979800000,"NYSE + TSX"],[1813066200000,"NYSE + TSX"],[1813152600000,"NYSE + TSX"],[1813239000000,"NYSE + TSX"],[1813325400000,"TSX"],[1813584600000,"NYSE + TSX"],[1813671000000,"NYSE + TSX"],[1813757400000,"NYSE + TSX"],[1813843800000,"NYSE + TSX"],[1813930200000,"NYSE + TSX"],[1814189400000,"NYSE + TSX"],[1814275800000,"NYSE + TSX"],[1814362200000,"NYSE + TSX"],[1814448600000,"NYSE"],[1814535000000,"NYSE + TSX"],[1814794200000,"TSX"],[1814880600000,"NYSE + TSX"],[1814967000000,"NYSE + TSX"],[1815053400000,"NYSE + TSX"],[1815139800000,"NYSE + TSX"],[1815399000000,"NYSE + TSX"],[1815485400000,"NYSE + TSX"],[1815571800000,"NYSE + TSX"],[1815658200000,"NYSE + TSX"],[1815744600000,"NYSE + TSX"],[1816003800000,"NYSE + TSX"],[1816090200000,"NYSE + TSX"],[1816176600000,"NYSE + TSX"],[1816263000000,"NYSE + TSX"],[1816349400000,"NYSE + TSX"],[1816608600000,"NYSE + TSX"],[1816695000000,"NYSE + TSX"],[1816781400000,"NYSE + TSX"],[1816867800000,"NYSE + TSX"],[1816954200000,"NYSE + TSX"],[1817213400000,"NYSE"],[1817299800000,"NYSE + TSX"],[1817386200000,"NYSE + TSX"],[1817472600000,"NYSE + TSX"],[1817559000000,"NYSE + TSX"],[1817818200000,"NYSE + TSX"],[1817904600000,"NYSE + TSX"],[1817991000000,"NYSE + TSX"],[1818077400000,"NYSE + TSX"],[1818163800000,"NYSE + TSX"],[1818423000000,"NYSE + TSX"],[1818509400000,"NYSE + TSX"],[1818595800000,"NYSE + TSX"],[1818682200000,"NYSE + TSX"],[1818768600000,"NYSE + TSX"],[1819027800000,"NYSE + TSX"],[1819114200000,"NYSE + TSX"],[1819200600000,"NYSE + TSX"],[1819287000000,"NYSE + TSX"],[1819373400000,"NYSE + TSX"],[1819632600000,"NYSE + TSX"],[1819719000000,"NYSE + TSX"],[1819805400000,"NYSE + TSX"],[1819891800000,"NYSE + TSX"],[1819978200000,"NYSE + TSX"],[1820323800000,"NYSE + TSX"],[1820410200000,"NYSE + TSX"],[1820496600000,"NYSE + TSX"],[1820583000000,"NYSE + TSX"],[1820842200000,"NYSE + TSX"],[1820928600000,"NYSE + TSX"],[1821015000000,"NYSE + TSX"],[1821101400000,"NYSE + TSX"],[1821187800000,"NYSE + TSX"],[1821447000000,"NYSE + TSX"],[1821533400000,"NYSE + TSX"],[1821619800000,"NYSE + TSX"],[1821706200000,"NYSE + TSX"],[1821792600000,"NYSE + TSX"],[1822051800000,"NYSE + TSX"],[1822138200000,"NYSE + TSX"],[1822224600000,"NYSE + TSX"],[1822311000000,"NYSE + TSX"],[1822397400000,"NYSE + TSX"],[1822656600000,"NYSE + TSX"],[1822743000000,"NYSE + TSX"],[1822829400000,"NYSE + TSX"],[1822915800000,"NYSE + TSX"],[1823002200000,"NYSE + TSX"],[1823261400000,"NYSE"],[1823347800000,"NYSE + TSX"],[1823434200000,"NYSE + TSX"],[1823520600000,"NYSE + TSX"],[1823607000000,"NYSE + TSX"],[1823866200000,"NYSE + TSX"],[1823952600000,"NYSE + TSX"],[1824039000000,"NYSE + TSX"],[1824125400000,"NYSE + TSX"],[1824211800000,"NYSE + TSX"],[1824471000000,"NYSE + TSX"],[1824557400000,"NYSE + TSX"],[1824643800000,"NYSE + TSX"],[1824730200000,"NYSE + TSX"],[1824816600000,"NYSE + TSX"],[1825075800000,"NYSE + TSX"],[1825162200000,"NYSE + TSX"],[1825248600000,"NYSE + TSX"],[1825335000000,"NYSE + TSX"],[1825421400000,"NYSE + TSX"],[1825684200000,"NYSE + TSX"],[1825770600000,"NYSE + TSX"],[1825857000000,"NYSE + TSX"],[1825943400000,"NYSE + TSX"],[1826029800000,"NYSE + TSX"],[1826289000000,"NYSE + TSX"],[1826375400000,"NYSE + TSX"],[1826461800000,"NYSE + TSX"],[1826548200000,"NYSE + TSX"],[1826634600000,"NYSE + TSX"],[1826893800000,"NYSE + TSX"],[1826980200000,"NYSE + TSX"],[1827066600000,"NYSE + TSX"],[1827153000000,"TSX"],[1827239400000,"NYSE + TSX"],[1827498600000,"NYSE + TSX"],[1827585000000,"NYSE + TSX"],[1827671400000,"NYSE + TSX"],[1827757800000,"NYSE + TSX"],[1827844200000,"NYSE + TSX"],[1828103400000,"NYSE + TSX"],[1828189800000,"NYSE + TSX"],[1828276200000,"NYSE + TSX"],[1828362600000,"NYSE + TSX"],[1828449000000,"NYSE + TSX"],[1828708200000,"NYSE + TSX"],[1828794600000,"NYSE + TSX"],[1828881000000,"NYSE + TSX"],[1828967400000,"NYSE + TSX"],[1829053800000,"NYSE + TSX"],[1829313000000,"NYSE + TSX"],[1829399400000,"NYSE + TSX"],[1829485800000,"NYSE + TSX"],[1829572200000,"NYSE + TSX"],[1829658600000,"TSX"],[1829917800000,"NYSE"],[1830004200000,"NYSE"],[1830090600000,"NYSE + TSX"],[1830177000000,"NYSE + TSX"],[1830263400000,"NYSE + TSX"]],"coverage":"2026\u20132027","sources":["https://www.nyse.com/trade/hours-calendars","https://www.tsx.com/en/trading/calendars-and-trading-hours/calendar","https://www.tsx.com/en/trading/calendars-and-trading-hours/trading-hours"]};

function allocationLabelGeometry(rows){
 const cx=360,radius=160,outer=183,groups={left:[],right:[]};let cumulative=0;
 // cc234: desktop only — rotate the ring so the tickers split evenly left/right (the small slices all landed on the left), keeping labels away from 12/6 o'clock.
 const mids=[];{let c=0;for(const h of rows){mids.push((c+h.weight_cad/2)*Math.PI*2);c+=h.weight_cad;}}
 let rot=0,best=Infinity;
 for(let d=-180;d<180;d+=1){const r=d*Math.PI/180;let R=0,near=Math.PI;
  for(const m of mids){const a=-Math.PI/2+m+r;if(Math.cos(a)>=0)R++;near=Math.min(near,Math.abs(Math.cos(a)));}
  const score=Math.abs(2*R-mids.length)*10-near*3+Math.abs(d)/1000;if(score<best){best=score;rot=r;}}
 for(const holding of rows){const angle=-Math.PI/2+rot+(cumulative+holding.weight_cad/2)*Math.PI*2;cumulative+=holding.weight_cad;
  const side=Math.cos(angle)>=0?'right':'left';groups[side].push({symbol:holding.symbol,ticker:holding.symbol.replace(/\.TO$/,'').replace('CRT-UN','CRT.UN'),angle,side,rawY:outer*Math.sin(angle)});
 }
 // cc234: height stays the unrotated one so the mobile donut (which reuses this centre/height) is unchanged.
 const height=Math.max(600,(Math.max(mids.filter(m=>Math.cos(-Math.PI/2+m)<0).length,mids.filter(m=>Math.cos(-Math.PI/2+m)>=0).length)-1)*34+90),cy=height/2,labels=[];
 for(const side of ['left','right']){const list=groups[side].sort((a,b)=>a.rawY-b.rawY),sign=side==='right'?1:-1;
  list.forEach((label,i)=>{const y=list.length===1?cy:45+i*(height-90)/(list.length-1);
   labels.push({...label,x:side==='right'?595:125,y,anchor:[cx+outer*Math.cos(label.angle),cy+outer*Math.sin(label.angle)],points:[[cx+outer*Math.cos(label.angle),cy+outer*Math.sin(label.angle)],[cx+(outer+11)*Math.cos(label.angle),cy+(outer+11)*Math.sin(label.angle)],[cx+sign*200,y],[cx+sign*225,y]]});
  });
 }
 return {width:720,height,cx,cy,radius,labels,rotDeg:rot*180/Math.PI};
}
// Mobile: top N slices by weight with outside tickers + thin leaders; desktop geometry untouched.
const MOBILE_DONUT_LABELS=8;
function mobileAllocationLabelGeometry(rows,desk,n=MOBILE_DONUT_LABELS){
 // Reuse desktop pie center so arc geometry stays correct; only the label set and mobile viewBox crop change.
 const cx=desk.cx,cy=desk.cy,radius=desk.radius,outer=186;let cumulative=0;
 const angled=rows.map(holding=>{const angle=-Math.PI/2+(cumulative+holding.weight_cad/2)*Math.PI*2;cumulative+=holding.weight_cad;
  return {symbol:holding.symbol,ticker:holding.symbol.replace(/\.TO$/,'').replace('CRT-UN','CRT.UN'),weight:holding.weight_cad,angle,side:Math.cos(angle)>=0?'right':'left',rawY:outer*Math.sin(angle)};
 });
 const top=[...angled].sort((a,b)=>b.weight-a.weight).slice(0,n);
 const groups={left:top.filter(l=>l.side==='left'),right:top.filter(l=>l.side==='right')};
 const labels=[];
 for(const side of ['left','right']){const list=groups[side].sort((a,b)=>a.rawY-b.rawY),sign=side==='right'?1:-1;
  const minGap=48,span=Math.max(280,(list.length-1)*minGap),topY=cy-span/2;
  const ys=list.map((label,i)=>list.length===1?cy:topY+i*(span/Math.max(1,list.length-1)));
  // Push apart if still closer than minGap (stable)
  for(let pass=0;pass<4;pass++){for(let i=1;i<ys.length;i++){if(ys[i]-ys[i-1]<minGap)ys[i]=ys[i-1]+minGap}}
  const mid=(ys[0]+ys[ys.length-1])/2;const shift=cy-mid;for(let i=0;i<ys.length;i++)ys[i]+=shift;
  list.forEach((label,i)=>{const y=ys[i];
   labels.push({...label,x:side==='right'?cx+268:cx-268,y,points:[[cx+outer*Math.cos(label.angle),cy+outer*Math.sin(label.angle)],[cx+(outer+12)*Math.cos(label.angle),cy+(outer+12)*Math.sin(label.angle)],[cx+sign*228,y],[cx+sign*248,y]]});
  });
 }
 const padX=330,padY=206; // cc236: mobile — trim the empty bands above/below the ring+labels so the donut sits right under the headline
 return {width:desk.width,height:desk.height,cx,cy,radius,labels,count:top.length,viewBox:`${cx-padX} ${cy-padY} ${padX*2} ${padY*2}`};
}
function normalizeTicker(t){return String(t||'').toUpperCase().replace(/-UN\.TO$/,'-UN').replace(/\.TO$/,'').replace('CRT-UN','CRT.UN')}
function daysToExpiration(opened,expiration){
 if(!expiration)return null;
 const end=new Date(expiration+'T12:00:00');
 const start=new Date((opened||new Date().toISOString().slice(0,10))+'T12:00:00');
 if(Number.isNaN(end.getTime())||Number.isNaN(start.getTime()))return null;
 const days=(end-start)/86400000;return days>0?days:null;
}
/* cc99: single source for covered call income in CAD (landing + Covered Calls page). USD calls carry premium_received.total_cad, the same CAD amount booked in the P&L tracker. */
function premiumCadBooked(pos){const r=pos&&pos.premium_received;if(r&&typeof r==='object'&&r.total_cad!=null&&Number.isFinite(Number(r.total_cad)))return Number(r.total_cad);return premiumTotal(pos);}
function premiumToCad(pos,fx){
 const t=premiumTotal(pos);if(t==null)return null;
 return (String(pos.currency||'CAD').toUpperCase()==='USD')?t*Number(fx||1):t;
}
function ccYieldMap(holdings,positions,fx){
 const map=new Map();
 const open=(positions||[]).filter(p=>String(p.status||'').toLowerCase()==='open');
 for(const h of holdings){
  const matches=open.filter(p=>normalizeTicker(p.underlying)===normalizeTicker(h.symbol));
  if(!matches.length){map.set(h.symbol,null);continue}
  const valueCad=Number(h.value_cad??h.reference_capital_cad??h.planned_capital_native);
  if(!valueCad){map.set(h.symbol,null);continue}
  let sum=0,ok=false;
  for(const p of matches){
   const premCad=premiumToCad(p,fx);const days=daysToExpiration(p.opened_date,p.expiration);
   if(premCad==null||days==null)continue;
   sum+=(premCad/valueCad)*(365/days);ok=true;
  }
  map.set(h.symbol,ok?sum:null);
 }
 return map;
}
function formatCcYield(frac){
 if(frac==null||Number.isNaN(frac))return '—';
 return (frac*100).toFixed(1)+'%';
}
function formatDivYield(h){
 const rate=Number(h.annual_rate_native), px=Number(h.reference_price_native);
 if(!Number.isFinite(rate)||!Number.isFinite(px)||px===0)return '—';
 return ((rate/px)*100).toFixed(2)+'%';
}
function formatShares(n){
 if(n==null||Number.isNaN(Number(n)))return '—';
 const v=Number(n);
 if(Number.isInteger(v)||Math.abs(v-Math.round(v))<1e-9)return Math.round(v).toLocaleString('en-CA')+' sh';
 return v.toLocaleString('en-CA',{minimumFractionDigits:2,maximumFractionDigits:2})+' sh';
}
function placeCoveredCallIncome(){
  // cc235: desktop/laptop — lift the covered-call income summary into the page-title row (compact, no box).
  try{
   const host0=document.querySelector('#native-covered-calls');
   const inc=document.querySelector('#native-covered-calls > .cc-income')||document.querySelector('#covered-calls .slide-heading > .cc-income');if(!inc)return; // prefer the freshly rendered copy
   const heading=document.querySelector('#covered-calls .slide-heading');
   const host=host0;if(!heading||!host)return;
   const desk=window.matchMedia('(min-width:1024px)').matches;
   heading.querySelectorAll(':scope > .cc-income').forEach(x=>{if(x!==inc)x.remove();}); // drop a stale copy left from an earlier render
   if(desk){if(inc.parentElement!==heading)heading.appendChild(inc);}
   else if(inc.parentElement!==host)host.insertBefore(inc,host.firstChild);
  }catch(e){}
 }
// cc234: desktop Dividends — move the Annual gross / Net reinvestable totals into the top heading row (right of Next payment); mobile gets them back.
function placeDividendTotals(){
 try{
  const totals=document.querySelector('#dividends .income-totals');if(!totals)return;
  const heading=document.querySelector('#dividends .dividends-heading');
  const host=document.querySelector('#native-monthly');if(!heading||!host)return;
  const desk=window.matchMedia('(min-width:1024px)').matches;
  if(desk){if(totals.parentElement!==heading)heading.appendChild(totals);}
  else if(totals.parentElement!==host)host.insertBefore(totals,host.firstChild);
 }catch(e){}
}
window.matchMedia('(min-width:1024px)').addEventListener?.('change',placeDividendTotals);
window.matchMedia('(min-width:1024px)').addEventListener?.('change',()=>{try{placeCoveredCallIncome();ccStrikeNoteAlign();}catch(e){}});
// Desktop: full labelled viewBox. Mobile: taller labelled viewBox for top-N tickers (not ring crop).
function spreadDesktopDonutLabels(){
  try{
    if(window.matchMedia('(min-width:1024px)').matches===false)return;
    const svg=document.querySelector('#native-holdings .native-donut');
    if(!svg)return;
    const orig=(svg.dataset.fullOrig||svg.dataset.full||'').trim();
    if(!orig)return;
    if(!svg.dataset.fullOrig)svg.dataset.fullOrig=orig;
    const parts=orig.split(/\s+/).map(Number);
    if(parts.length!==4||parts.some(n=>!Number.isFinite(n)))return;
    const [ox,oy,ow,oh]=parts;
    const rect=svg.getBoundingClientRect();
    if(rect.width<2||rect.height<2||oh<2)return;
    // cc222: keep the authored viewBox so the ring stays centered in the pie
    // cell; do not stretch labels out to the covered-calls chip edges.
    svg.setAttribute('viewBox', orig);
    const group=svg.querySelector('.donut-labels');
    if(!group)return;
    group.removeAttribute('transform');
    const texts=[...group.querySelectorAll('.donut-ticker')];
    const lines=[...group.querySelectorAll('.donut-leader')];
    texts.forEach(t=>{
      if(!t.hasAttribute('data-orig-x'))t.setAttribute('data-orig-x',t.getAttribute('x')||'0');
      t.setAttribute('x',t.getAttribute('data-orig-x'));
    });
    lines.forEach(p=>{
      if(!p.hasAttribute('data-orig-points'))p.setAttribute('data-orig-points',p.getAttribute('points')||'');
      p.setAttribute('points',p.getAttribute('data-orig-points'));
    });
    const cx=ox+ow/2,cy=oy+oh/2,baseR=160,baseSw=46,baseOuter=baseR+baseSw/2,baseInner=baseR-baseSw/2;
    const yPx=oh/rect.height;
    const screenScale=Math.min(rect.width/ow,rect.height/oh);
    const vbAspect=ow/oh,recAspect=rect.width/rect.height;
    let origX=rect.x,origY=rect.y;
    if(recAspect>vbAspect)origX=rect.x+(rect.width-ow*screenScale)/2;
    else origY=rect.y+(rect.height-oh*screenScale)/2;
    const cyScreen=origY+(cy-oy)*screenScale;
    const PAD=12,TARGET_GAP=20,LEFT_PAD=20;
    const ccEl=document.querySelector('#holdings-page .cc-landing-tracker, #native-holdings .cc-landing-tracker');
    const table=document.querySelector('#holdings-page .holdings-table-panel, #native-holdings .holdings-table-panel');
    const status=[...document.querySelectorAll('button,a,summary,.chip')].find(e=>/dollar details|data status/i.test(e.textContent||''));
    let ccR=ccEl&&ccEl.getBoundingClientRect();
    // cc256: laptop 1320-1699px — the covered-calls card is moved (fixed) into the top-right band, so size the pie from
    // where the card used to sit: full grid width, top at the collapsed grid's bottom edge, same height.
    if(ccEl&&ccR&&window.matchMedia('(min-width:1320px) and (max-width:1699.98px)').matches){
      const nhEl=document.querySelector('#native-holdings');
      if(nhEl){const nR=nhEl.getBoundingClientRect(),hC=ccEl.offsetHeight;ccR={left:nR.left,right:nR.right,top:nR.bottom,bottom:nR.bottom+hC,width:nR.width,height:hC};}
    }
    const tR=table&&table.getBoundingClientRect();
    const stR=status&&status.getBoundingClientRect();
    let sMax=3;
    if(ccR)sMax=Math.min(sMax,(cyScreen-(ccR.bottom+PAD))/(baseOuter*screenScale));
    const bottomLimit=stR?stR.top-PAD:(rect.bottom-6);
    sMax=Math.min(sMax,(bottomLimit-cyScreen)/(baseOuter*screenScale));
    const lefts0=texts.filter(t=>(t.getAttribute('text-anchor')||'')==='end');
    const rights0=texts.filter(t=>(t.getAttribute('text-anchor')||'')==='start');
    const maxW=els=>els.length?Math.max(...els.map(t=>t.getBoundingClientRect().width)):0;
    const leftW=maxW(lefts0),rightW=maxW(rights0);
    const leaderPx=14;
    if(tR&&ccR){
      const maxGroup=(tR.left-TARGET_GAP)-(ccR.left+LEFT_PAD);
      const ringMax=maxGroup-leftW-rightW-2*leaderPx;
      if(ringMax>40)sMax=Math.min(sMax,ringMax/(2*baseOuter*screenScale));
    }
    // cc224: grow as large as the column and vertical clearances allow (no 1.3 cap).
    // The +$440 CAD tag moves into the hole so it no longer caps ring height.
    const s=Math.max(1,sMax);
    svg.dataset.donutScale=String(s);
    const tf=`translate(${cx} ${cy}) scale(${s}) translate(${-cx} ${-cy})`;
    const deskRot=+svg.dataset.deskRot||0;
    [...svg.children].filter(e=>e.tagName.toLowerCase()==='circle').forEach(c=>{
      if(!c.hasAttribute('data-orig-tf'))c.setAttribute('data-orig-tf',c.getAttribute('transform')||'');
      const base=c.getAttribute('data-orig-tf');
      c.setAttribute('transform',tf+(deskRot?` rotate(${deskRot} ${cx} ${cy})`:'')+(base?' '+base:''));
    });
    svg.querySelectorAll('.donut-center-value, .donut-center-label, .donut-center-asof').forEach(t=>{
      if(!t.hasAttribute('data-orig-tf'))t.setAttribute('data-orig-tf',t.getAttribute('transform')||'');
      const base=t.getAttribute('data-orig-tf');
      t.setAttribute('transform',tf+(base?' '+base:''));
    });
    const outer=baseOuter*s;
    const gapVB=Math.max(14,leaderPx*yPx);
    const stubVB=Math.max(6,8*yPx);
    const inset=outer+gapVB;
    texts.forEach(t=>{
      const line=t.previousElementSibling;
      const origPts=(line&&(line.getAttribute('data-orig-points')||line.getAttribute('points'))||'').trim();
      const pts=origPts.split(/\s+/).filter(Boolean).map(v=>v.split(',').map(Number));
      if(!pts.length||!Number.isFinite(pts[0][0]))return;
      const side=(t.getAttribute('text-anchor')||'')==='end'?'left':'right';
      const sign=side==='right'?1:-1;
      const y=+t.getAttribute('y')||pts[pts.length-1][1];
      const a=Math.atan2(pts[0][1]-cy,pts[0][0]-cx);
      const p0=[cx+outer*Math.cos(a),cy+outer*Math.sin(a)];
      const p1=[cx+(outer+stubVB)*Math.cos(a),cy+(outer+stubVB)*Math.sin(a)];
      const xLabel=cx+sign*inset;
      const p2=[cx+sign*(outer+stubVB),y];
      const p3=[xLabel,y];
      t.setAttribute('x',xLabel.toFixed(3));
      if(line&&line.classList.contains('donut-leader')){
        line.setAttribute('points',[p0,p1,p2,p3].map(pt=>pt.map(n=>n.toFixed(3)).join(',')).join(' '));
      }
    });
    const lefts2=texts.filter(t=>(t.getAttribute('text-anchor')||'')==='end');
    const rights2=texts.filter(t=>(t.getAttribute('text-anchor')||'')==='start');
    const ctm2=svg.getScreenCTM();
    if(table&&lefts2.length&&rights2.length&&ctm2){
      const tL=table.getBoundingClientRect().left;
      const rightEdge=Math.max(...rights2.map(t=>t.getBoundingClientRect().right));
      let dxPx=(tL-TARGET_GAP)-rightEdge;
      const colLeft=(ccEl||svg).getBoundingClientRect().left;
      const leftEdge=Math.min(...lefts2.map(t=>t.getBoundingClientRect().left));
      const minLeft=colLeft+LEFT_PAD;
      if(leftEdge+dxPx<minLeft)dxPx=minLeft-leftEdge;
      if(Math.abs(dxPx)>=0.5){
        const p0=svg.createSVGPoint();p0.x=0;p0.y=0;
        const p1=svg.createSVGPoint();p1.x=dxPx;p1.y=0;
        const inv=ctm2.inverse();
        const dxUser=p1.matrixTransform(inv).x-p0.matrixTransform(inv).x;
        // cc235: no horizontal shift toward The Machine — keep the donut centred in its column.
        dxUser=0;
        const prepend=el=>{
          const cur=el.getAttribute('transform')||'';
          el.setAttribute('transform',`translate(${dxUser} 0)`+(cur?' '+cur:''));
        };
        [...svg.children].filter(e=>e.tagName.toLowerCase()==='circle').forEach(prepend);
        svg.querySelectorAll('.donut-center-value, .donut-center-label, .donut-center-asof').forEach(prepend);
        group.setAttribute('transform',`translate(${dxUser} 0)`);
      }
    }
    try{if(typeof paintFxBadge==='function')paintFxBadge();}catch(e){}
  }catch(e){}
}

// cc264: Holdings - centre the pie's full visual block (ring + left/right ticker labels) between the left edge of the
// content area and the left edge of The Machine (desktop/laptop only). The details button follows by the same shift.
function centerDesktopDonut(){
 if(!window.matchMedia('(min-width:1024px)').matches)return;
 const svg=document.querySelector('#native-holdings .native-donut');if(!svg)return;
 const status=[...document.querySelectorAll('#holdings-page .slide-actions button')].find(e=>/dollar details|data status/i.test(e.textContent||''));
 svg.style.translate='';if(status)status.style.translate='';
 const group=svg.querySelector('.donut-labels');if(!group)return;
 const sr=svg.getBoundingClientRect();if(sr.width<2)return;
 let L=Infinity,R=-Infinity;
 group.querySelectorAll('text,polyline,line,path').forEach(e=>{const r=e.getBoundingClientRect();if(r.width||r.height){L=Math.min(L,r.left);R=Math.max(R,r.right);}});
 svg.querySelectorAll('circle').forEach(c=>{const r=c.getBoundingClientRect();if(r.width>50){L=Math.min(L,r.left);R=Math.max(R,r.right);}});
 if(!isFinite(L)||!isFinite(R))return;
 const table=document.querySelector('#native-holdings .holdings-table-panel');
 const right=table?table.getBoundingClientRect().left:sr.right;
 const left=sr.left;
 if(!(right>left))return;
 let dx=((left+right)/2)-((L+R)/2);
 const M=6;
 if(L+dx<left+M)dx=(left+M)-L;
 if(R+dx>right-M)dx=(right-M)-R;
 // cc264: desktop >=1700px - nudge the pie a bit further left for a slightly more generous gap toward The Machine.
 if(window.matchMedia('(min-width:1700px)').matches){dx-=16; if(L+dx<8)dx=8-L;}
 if(Math.abs(dx)<0.5)return;
 dx=Math.round(dx*10)/10;
 svg.style.translate=dx+'px 0';
 if(status&&status.getBoundingClientRect().width)status.style.translate=dx+'px 0';
}
function fitDonut(){const svg=document.querySelector('#native-holdings .native-donut');if(!svg)return;
 if(MOBILE.matches){if(svg.dataset.mobile)svg.setAttribute('viewBox',svg.dataset.mobile);svg.querySelectorAll('[data-orig-tf]').forEach(e=>{const b=e.getAttribute('data-orig-tf');if(b)e.setAttribute('transform',b);else e.removeAttribute('transform');});} // cc234: drop the desktop scale/rotation when narrowing to mobile
 else{
  const orig=svg.dataset.fullOrig||svg.dataset.full;
  if(orig)svg.setAttribute('viewBox',orig);
  try{spreadDesktopDonutLabels();}catch(e){}
  try{centerDesktopDonut();}catch(e){}
 }
}
MOBILE.addEventListener?.('change',fitDonut);
async function renderDesktop(s){
 const palette=DONUT_PALETTE;
 try{s=applyLiveHoldingsToState(s,lastGoodPnl(null));}catch(e){}
 LAST_STATE=s;
 const sorted=[...s.holdings].sort((a,b)=>b.weight_cad-a.weight_cad),pie=allocationLabelGeometry(sorted),mobilePie=mobileAllocationLabelGeometry(sorted,pie),circumference=2*Math.PI*pie.radius;let offset=0;
 const liveSrc=lastGoodPnl(null);
 const liveTotal=preferredLiveTotal(liveSrc);
 const donutTotalText=liveTotal!=null?money(liveTotal):'—';
 const donutAsOf=liveAsOfText(liveSrc);
 try{if(!COVERED_CALLS._loaded){const r=await fetch('/data/covered-calls.json',{cache:'no-store'});if(r.ok){COVERED_CALLS=await r.json();COVERED_CALLS._loaded=true;renderCoveredCalls(COVERED_CALLS)}}}catch(e){}
  const arcs=sorted.map((h,i)=>{const percent=h.weight_cad*100,arc=`<circle cx="${pie.cx}" cy="${pie.cy}" r="${pie.radius}" fill="none" stroke="${palette[i%palette.length]}" stroke-width="46" stroke-dasharray="${h.weight_cad*circumference} ${circumference*(1-h.weight_cad)}" stroke-dashoffset="${-offset*circumference/100}" transform="rotate(-90 ${pie.cx} ${pie.cy})"><title>${esc(h.symbol)} · ${percent.toFixed(2)}%</title></circle>`;offset+=percent;return arc}).join('');
 const deskLabels=pie.labels.map(label=>donutLabelLink(sorted,label,`<polyline class="donut-leader" points="${label.points.map(point=>point.map(n=>n.toFixed(3)).join(',')).join(' ')}"/><text class="donut-ticker" x="${label.x}" y="${label.y}" text-anchor="${label.side==='right'?'start':'end'}" dominant-baseline="middle">${esc(label.ticker)}</text>`)).join('');
 const mobLabels=mobilePie.labels.map(label=>donutLabelLink(sorted,label,`<polyline class="donut-leader" points="${label.points.map(point=>point.map(n=>n.toFixed(3)).join(',')).join(' ')}"/><text class="donut-ticker-mobile" x="${label.x}" y="${label.y}" text-anchor="${label.side==='right'?'start':'end'}" dominant-baseline="middle" font-size="28">${esc(label.ticker)}</text>`)).join('');
  const n=sorted.length;
 $('native-holdings').innerHTML=`<section class="native-panel allocation-overview" data-scroll-region tabindex="0" aria-label="Allocation overview"><div class="daily-pnl-strip" id="daily-pnl-strip" aria-live="polite"><span class="daily-pnl-label">Daily PNL</span><span class="daily-pnl-face" aria-hidden="true"></span><span class="daily-pnl-value">—</span><span class="daily-pnl-since" hidden></span><span class="daily-pnl-meta"></span></div><div class="daily-pnl-hot" id="daily-pnl-hot" hidden></div><div class="index-strip" id="index-strip" hidden></div><svg class="native-donut" viewBox="0 0 ${pie.width} ${pie.height}" data-full="0 0 ${pie.width} ${pie.height}" data-desk-rot="${pie.rotDeg.toFixed(3)}" data-mobile="${mobilePie.viewBox}" role="img" aria-label="Capital-weighted allocation across ${n} holdings, with outside ticker labels and leader lines">${arcs}<g class="donut-labels" aria-hidden="true">${deskLabels}</g><g class="donut-labels-mobile" aria-hidden="true">${mobLabels}</g><text class="donut-center-value" x="${pie.cx}" y="${pie.cy-5}" text-anchor="middle" fill="#e1f3e6" font-size="34" font-weight="600">${donutTotalText}</text><text class="donut-center-label" x="${pie.cx}" y="${pie.cy+30}" text-anchor="middle" fill="#8cbca0" font-size="20">CAD HOLDINGS</text><text class="donut-center-asof" x="${pie.cx}" y="${pie.cy+48}" text-anchor="middle" fill="#8cbca0" font-size="11">${esc(donutAsOf)}</text></svg><div class="div-landing-earned" id="div-landing-earned" hidden></div><div class="cc-landing-tracker cc-landing-tracker-mob" id="cc-landing-tracker-mob" hidden></div><ul class="donut-legend" aria-label="Allocation legend">${sorted.map((h,i)=>`<li><i style="background:${palette[i%palette.length]}"></i><b>${esc(h.symbol.replace(/\.TO$/,'').replace('CRT-UN','CRT.UN'))}</b><span data-weight-symbol="${esc(displayTicker(h.symbol))}">${(h.weight_cad*100).toFixed(1)}%</span></li>`).join('')}</ul><p class="native-summary"><strong><a class="holdings-jump" href="#the-machine">${n} holdings</a></strong> · Actual TFSA positions</p><p>Native C$ / US$ allocations.<br>CAD weights use FX <span id="fx-rate-value">${(Number(s.valuation.fx_cad_per_usd)>0?Number(s.valuation.fx_cad_per_usd):FX_FALLBACK).toFixed(4)}</span>.</p></section><section class="native-panel holdings-table-panel"><div class="knight-anim" id="knight-anim" aria-hidden="true" hidden></div><div class="native-table-heading" id="the-machine"><h3>The Machine</h3><span class="machine-since">Since November 9, 2026</span><span class="machine-count">${n} holdings · CAD weights</span></div><div class="native-scroll" data-scroll-region tabindex="0" aria-label="Scroll all ${n} holdings in the machine"><table class="allocation-table"><thead><tr><th scope="col">Ticker</th><th scope="col" class="all-time-col"><span class="all-time-head all-time-head-desk" title="All-time P&amp;L versus book cost"><span class="all-time-line">All-time</span><span class="all-time-line">P&amp;L</span></span><span class="all-time-head all-time-head-mob"><span class="all-time-line">all-time</span><span class="all-time-line">P&amp;L</span></span></th><th scope="col" class="day-pct-col"><span class="day-pct-head day-pct-head-desk" title="Daily P&amp;L (%)"><span class="day-pct-line">Daily</span><span class="day-pct-line">P&amp;L</span></span><span class="day-pct-head day-pct-head-mob"><span class="day-pct-line">daily</span><span class="day-pct-line">percent</span></span></th><th scope="col">Business</th><th scope="col">Shares</th><th scope="col">Native capital</th><th scope="col">Weight</th><th scope="col" title="Annual dividend rate ÷ Nov 9, 2026 price.">Div yield</th></tr></thead><tbody>${sorted.map((h,i)=>`<tr><th scope="row" data-hot-symbol="${esc(displayTicker(h.symbol))}"><span class="ticker-dot" style="background:${palette[i%palette.length]}"></span><span class="ticker-main"><span class="ticker-sym">${saNameLink(h,displayTicker(h.symbol),"sa-link")}</span><span class="ticker-px" data-ticker-px-symbol="${esc(displayTicker(h.symbol))}"></span></span></th><td class="all-time-pnl" data-all-time-symbol="${esc(displayTicker(h.symbol))}" data-label="All-time P&amp;L"></td><td class="day-pct" data-day-pct-symbol="${esc(displayTicker(h.symbol))}" data-label="Daily percent" role="button" tabindex="0"></td><td class="business-name">${saNameLink(h,h.name,"sa-link")}</td><td class="shares-cell" data-label="Shares">${formatShares(h.shares??h.starting_shares_theoretical)}</td><td data-label="Native capital">${money(h.planned_capital_native,h.currency)}</td><td class="weight-cell" data-label="Weight" data-weight-symbol="${esc(displayTicker(h.symbol))}">${(h.weight_cad*100).toFixed(2)}%</td><td class="div-yield" data-label="Div yield">${formatDivYield(h)}</td></tr>`).join('')}</tbody></table></div><p class="fine div-yield-note">Shares = Actual Wealthsimple TFSA quantity. Div yield = Annual dividend rate ÷ Nov 9, 2026 price.</p><div class="portfolio-additions" id="portfolio-additions" hidden></div></section>`;
 fitDonut(); loadDailyPnl(); try{paintLandingCcTracker();}catch(e){} try{paintLandingDivEarned();}catch(e){} try{loadPortfolioAdditions();}catch(e){}
 // Keep every visible holdings-count label in sync with the published model.
 const hc=(s.holdings||[]).length || (s.valuation&&s.valuation.holding_count) || 0;
 document.querySelectorAll('[data-holdings-count]').forEach(el=>{el.textContent=String(hc)});
 const disc=$('persistent-disclosure');
 if(disc) disc.innerHTML=`<span data-holdings-count>${hc}</span> holdings · Wealthsimple TFSA · <a class="ws-invite" href="https://wealthsimple.com/invite/55CG9A/active-trader" target="_blank" rel="noopener"><u>Build your portfolio today</u> 🔗</a> with Wealthsimple`;
 const line=$('holdings-count-line');
 if(line) line.innerHTML=`<a class="holdings-jump" href="#the-machine"><span data-holdings-count>${hc}</span> holdings</a>. Every dollar at work.`;

 const gross=MODEL_DISPLAY.monthly.reduce((a,r)=>a+r[1],0),net=MODEL_DISPLAY.monthly.reduce((a,r)=>a+r[2],0),maxNet=Math.max(...MODEL_DISPLAY.monthly.map(r=>r[2]));
 const fx=effectiveFx({fx_cad_per_usd:s.valuation.fx_cad_per_usd});
 const monthNames=['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
 // cc258: current calendar month (1-12) in America/Vancouver, for the red "We are here" arrow on the monthly chart.
 const hereMonth=(()=>{try{const p=new Intl.DateTimeFormat('en-CA',{timeZone:'America/Vancouver',month:'numeric'}).formatToParts(new Date()).find(x=>x.type==='month');const n=p?parseInt(p.value,10):NaN;return n>=1&&n<=12?n:new Date().getMonth()+1;}catch(e){return new Date().getMonth()+1;}})();
 const payerPalette=['#00dca6','#49ffd0','#0daa96','#7af5be','#29b9c8','#52d878','#a6dc63','#73bcac','#1bdbb4','#74f3df','#97c7a0','#40f1bc','#2ee6a8','#68c9ff','#9dffb0','#3ad1c2'];
 // Per-month CAD gross by ticker from published holdings (annual_rate × shares / pay-count; USD×FX).
 const monthStacks=monthNames.map((name,mi)=>{
  const month=mi+1; const parts=[];
  for(const h of (s.holdings||[])){
   const pays=String(h.pay_months||'').split(',').map(x=>parseInt(x,10)).filter(Boolean);
   if(!pays.includes(month)) continue;
   const shares=Number(h.shares??h.starting_shares_theoretical)||0;
   const rate=dividendRateNative(h,fx);
   let cad=(rate*shares)/pays.length;
   if(h.currency==='USD') cad*=fx;
   const ticker=String(h.symbol||'').replace(/\.TO$/,'').replace('CRT-UN','CRT.UN');
   if(cad>0) parts.push({ticker,cad,ccy:h.currency});
  }
  parts.sort((a,b)=>b.cad-a.cad);
  const grossM=parts.reduce((a,p)=>a+p.cad,0);
  const netM=MODEL_DISPLAY.monthly[mi]?.[2]??grossM;
  return {name,month,parts,gross:grossM,net:netM};
 });
 const maxGross=Math.max(...monthStacks.map(m=>m.gross),1);
 const peakMonths=new Set([...monthStacks].sort((a,b)=>b.gross-a.gross).slice(0,4).map(m=>m.month));
 function moneyShort(n){return 'C$'+Number(n).toLocaleString('en-CA',{minimumFractionDigits:0,maximumFractionDigits:0});}
 function moneyFull(n){return money(n);}
 const monthlyHost=$('native-monthly');
 if(monthlyHost){
  if(MOBILE.matches){
   monthlyHost.innerHTML=`<div class="income-totals"><div><span>Annual gross</span><strong>${money(gross)}</strong></div><div><span>Net reinvestable</span><strong>${money(net)}</strong></div></div><div class="monthly-bars"><p class="month-click-hint">click for more information</p>${MODEL_DISPLAY.monthly.map((r,mi)=>{const ms=monthStacks[mi],open=MONTH_DETAIL_OPEN.has(ms.month);return `<div class="monthly-item${open?' open':''}"><button type="button" class="monthly-row month-toggle" data-month="${ms.month}" aria-expanded="${open}" aria-controls="month-payers-${ms.month}"><span class="m-name"><span class="m-link">${esc(r[0])}</span><span class="m-chev" aria-hidden="true">&#9662;</span></span><div class="monthly-track"><span style="width:${r[2]/maxNet*100}%"></span></div><strong>${money(r[2])}</strong>${mi===hereMonth-1?`<span class="m-here" aria-label="We are here: ${esc(r[0])}"><span class="m-here-arrow" aria-hidden="true">&#9664;</span><span class="m-here-txt" aria-hidden="true">We are<br>here</span></span>`:''}</button><div class="monthly-payers" id="month-payers-${ms.month}"${open?'':' hidden'}><span class="mp-label">${esc(r[0])} payers:</span> ${ms.parts.map(p=>tkLink(p.ticker,p.ccy)).join(' · ')}</div></div>`;}).join('')}</div><p class="native-note income-footnote">Net modeled C$ · indicated rates · not receipts</p>`;
  }else{
   // Bars stay in a stretch-filled SVG (preserveAspectRatio=none). Dollar/month labels are
   // HTML overlays so they are never distorted by non-uniform SVG scaling.
   const chartH=420, chartW=920, padL=8, padR=8, padT=48, padB=30;
   const plotW=chartW-padL-padR, plotH=chartH-padT-padB;
   const gap=10, barW=(plotW-gap*11)/12;
   const barScale=0.90; // leave headroom above the tallest bar for crisp HTML labels
   let bars='', labels='';
   monthStacks.forEach((m,i)=>{
    const x=padL+i*(barW+gap);
    const h=Math.max(2,(m.gross/maxGross)*plotH*barScale);
    const y=padT+plotH-h;
    let yCursor=padT+plotH;
    const segs=m.parts.map((p,pi)=>{
     const segH=Math.max(0.5,(p.cad/maxGross)*plotH*barScale);
     yCursor-=segH;
     const color=payerPalette[pi%payerPalette.length];
     return `<rect class="pay-seg" x="${x.toFixed(2)}" y="${yCursor.toFixed(2)}" width="${barW.toFixed(2)}" height="${segH.toFixed(2)}" fill="${color}" rx="1"></rect>`;
    }).join('');
    const peak=peakMonths.has(m.month);
    const centerPct=((x+barW/2)/chartW)*100;
    const topPct=(y/chartH)*100;
    const monthTopPct=((padT+plotH+16)/chartH)*100;
    bars+=`<g class="month-bar${peak?' peak':''}">${segs}</g>`;
    labels+=`<span class="bar-val${peak?' peak':''}" style="left:${centerPct.toFixed(3)}%;top:${topPct.toFixed(3)}%">${moneyShort(m.net)}</span><span class="bar-month" style="left:${centerPct.toFixed(3)}%;top:${monthTopPct.toFixed(3)}%">${esc(m.name)}</span>${m.month===hereMonth?`<span class="bar-here" style="left:${centerPct.toFixed(3)}%;top:${topPct.toFixed(3)}%" aria-label="We are here: ${esc(m.name)}"><span class="bar-here-txt">We are here</span><span class="bar-here-arrow" aria-hidden="true">&#9660;</span></span>`:''}`;
   });
   const payersStrip=monthStacks.map(m=>`<div class="pay-when-row${MONTH_DETAIL_OPEN.has(m.month)?' open':''}" data-month="${m.month}"${MONTH_DETAIL_OPEN.has(m.month)?'':' hidden'}><span class="pay-when-m">${m.name}</span><span class="pay-when-tickers">${m.parts.map(p=>tkLink(p.ticker,p.ccy)).join(' · ')}</span></div>`).join('');
   const monthHits=monthStacks.map((m,i)=>{const x=padL+i*(barW+gap);const l=i===0?0:x-gap/2,rr=i===11?chartW:x+barW+gap/2;const open=MONTH_DETAIL_OPEN.has(m.month);return `<button type="button" class="month-hit${open?' open':''}" data-month="${m.month}" style="left:${(l/chartW*100).toFixed(3)}%;width:${((rr-l)/chartW*100).toFixed(3)}%" aria-expanded="${open}" aria-label="${esc(m.name)}: show or hide who pays"></button>`;}).join('');
   monthlyHost.innerHTML=`<div class="income-totals"><div><span>Annual gross</span><strong>${money(gross)}</strong></div><div><span>Net reinvestable</span><strong>${money(net)}</strong></div></div><div class="income-chart-wrap"><svg class="income-barchart" viewBox="0 0 ${chartW} ${chartH}" preserveAspectRatio="none" role="img" aria-label="Monthly net dividend calendar from current holdings">${bars}</svg><div class="income-chart-labels" aria-hidden="true">${labels}</div><p class="month-click-hint" aria-hidden="true">click for more information</p><div class="month-hits">${monthHits}</div></div><div class="pay-when" aria-label="Who pays when"${MONTH_DETAIL_OPEN.size?'':' hidden'}><div class="pay-when-head">Who pays when</div><div class="pay-when-grid">${payersStrip}</div></div><p class="native-note income-footnote">Bars = indicated monthly CAD (stacked by payer) · labels show net reinvestable · not receipts</p>`;
  }
 }
 // cc264: Dividends monthly chart - ticker lists collapsed by default; clicking a whole month bar/column (desktop/laptop) or month row (mobile) toggles that month's payers.
 if(monthlyHost&&!monthlyHost.dataset.monthToggleBound){
  monthlyHost.dataset.monthToggleBound='1';
  monthlyHost.addEventListener('click',e=>{
   const t=e.target&&e.target.closest?e.target.closest('.month-hit,.month-toggle'):null;
   if(!t||!monthlyHost.contains(t)) return;
   const m=parseInt(t.dataset.month,10); if(!m) return;
   const open=!MONTH_DETAIL_OPEN.has(m);
   if(open) MONTH_DETAIL_OPEN.add(m); else MONTH_DETAIL_OPEN.delete(m);
   monthlyHost.querySelectorAll(`[data-month="${m}"]`).forEach(el=>{el.classList.toggle('open',open);if(el.matches('.month-hit,.month-toggle'))el.setAttribute('aria-expanded',String(open));});
   const ml=monthlyHost.querySelector(`#month-payers-${m}`); if(ml) ml.hidden=!open;
   const pr=monthlyHost.querySelector(`.pay-when-row[data-month="${m}"]`); if(pr) pr.hidden=!open;
   const pw=monthlyHost.querySelector('.pay-when'); if(pw) pw.hidden=MONTH_DETAIL_OPEN.size===0;
  });
 }

 try{placeDividendTotals();}catch(e){}
 const colors={Bearish:'#8bb4a2',Neutral:'#20ed87',Bullish:'#32d2e7'},start=s.valuation.reference_total_cad,low=80000,high=220000,L=70,R=610,T=14,B=250;
 const y=v=>T+(high-v)/(high-low)*(B-T),x=i=>L+i/60*(R-L);
 let svg=`<svg class="native-linechart" viewBox="0 0 630 280" preserveAspectRatio="none" role="img" aria-label="Hypothetical five-year compounding scenarios in Canadian dollars">`;
 for(let value=80000;value<=220000;value+=40000)svg+=`<line x1="${L}" y1="${y(value)}" x2="${R}" y2="${y(value)}" stroke="#244331"/><text x="62" y="${y(value)+4}" text-anchor="end" fill="#8cbca0" font-size="16">C$${value/1000}k</text>`;
 for(let year=0;year<=5;year++)svg+=`<text x="${x(year*12)}" y="272" text-anchor="${year===5?'end':'middle'}" fill="#8cbca0" font-size="15">${year===0?'Start':'Y'+year}</text>`;
 for(const [name,path] of Object.entries(MODEL_DISPLAY.paths)){const values=[start,...path];svg+=`<polyline points="${values.map((v,i)=>`${x(i)},${y(v)}`).join(' ')}" fill="none" stroke="${colors[name]}" stroke-width="2.8"/>`}
 svg+='</svg>';
 const pathsHost=$('native-paths'); if(pathsHost) pathsHost.innerHTML=`<div class="path-legend">${Object.entries(colors).map(([n,c])=>`<span><i style="background:${c}"></i>${n}</span>`).join('')}</div><div class="path-chart-wrap">${svg}</div><div class="path-outcomes">${['Bearish','Neutral','Bullish'].map(name=>{const a=MODEL_DISPLAY.annual.find(r=>r[0]===name&&r[1]===5);return `<div><span style="color:${colors[name]}">${name}</span><strong>${money(a[4])}</strong><small>${(a[5]*100).toFixed(0)}%</small></div>`}).join('')}</div><p class="native-note">Illustrative · not predictions</p>`;
 renderAnnual('Neutral');
}
function renderAnnual(scenario){
 const rows=MODEL_DISPLAY.annual.filter(r=>r[0]===scenario);
 const annualHost=$('native-annual'); if(annualHost) annualHost.innerHTML=`<div class="scenario-tabs" aria-label="Projection scenarios">${['Bearish','Neutral','Bullish'].map(name=>`<button data-scenario="${name}" aria-pressed="${name===scenario}">${name}</button>`).join('')}</div><table class="annual-table"><thead><tr><th scope="col">Yr</th><th scope="col">Gross</th><th scope="col">Net</th><th scope="col">Portfolio</th><th scope="col">Gain</th></tr></thead><tbody>${rows.map(r=>`<tr><th scope="row">${r[1]}</th><td>${money(r[2])}</td><td>${money(r[3])}</td><td>${money(r[4])}</td><td>${r[5]>=0?'+':''}${(r[5]*100).toFixed(0)}%</td></tr>`).join('')}</tbody></table><div class="annual-result"><span>Year 5</span><strong>${money(rows[4][4])}</strong><span>${(rows[4][5]*100).toFixed(0)}% model gain</span></div>`;
 document.querySelectorAll('[data-scenario]').forEach(button=>button.addEventListener('click',()=>renderAnnual(button.dataset.scenario)));
}
// NYSE early closes at 13:00 ET (day after Thanksgiving + Christmas Eve when it is a trading day).
// TSX has no Black Friday early close and stays 09:30–16:00 ET; NYSE is primary for this close clock.
const NYSE_EARLY_CLOSES=new Set(['2026-11-27','2026-12-24','2027-11-26']);
function etYmd(ms){
 const parts=new Intl.DateTimeFormat('en-CA',{timeZone:'America/New_York',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(new Date(ms));
 const g=t=>parts.find(p=>p.type===t)?.value;
 return `${g('year')}-${g('month')}-${g('day')}`;
}
function sessionCloseMs(openMs){
 // Regular: 09:30→16:00 = 6.5h; early close: 09:30→13:00 = 3.5h. Open stamps already encode ET/DST.
 return openMs+(NYSE_EARLY_CLOSES.has(etYmd(openMs))?3.5:6.5)*3600*1000;
}
function findNextOpen(now){
 if(now<OPEN_CALENDAR.start||now>OPEN_CALENDAR.end)return null;
 let low=0,high=OPEN_CALENDAR.sessions.length;
 while(low<high){const mid=(low+high)>>1;if(OPEN_CALENDAR.sessions[mid][0]<=now)low=mid+1;else high=mid}
 return OPEN_CALENDAR.sessions[low]||null;
}
function findCurrentClose(now){
 if(now<OPEN_CALENDAR.start||now>OPEN_CALENDAR.end)return null;
 let low=0,high=OPEN_CALENDAR.sessions.length;
 while(low<high){const mid=(low+high)>>1;if(OPEN_CALENDAR.sessions[mid][0]<=now)low=mid+1;else high=mid}
 const idx=low-1; if(idx<0)return null;
 const sess=OPEN_CALENDAR.sessions[idx], close=sessionCloseMs(sess[0]);
 if(now<sess[0]||now>=close)return null;
 return [close,sess[1]];
}
function findSessionOnYmd(ymd){
 const ss=OPEN_CALENDAR&&OPEN_CALENDAR.sessions;
 if(!ss)return null;
 for(const s of ss){ if(etYmd(s[0])===ymd) return s; }
 return null;
}
// US cash-session holiday names for TSX-open / NYSE-closed days only.
const US_HOLIDAY_NAMES={
 '2026-01-19':'MLK Day',
 '2026-05-25':'Memorial Day',
 '2026-06-19':'Juneteenth',
 '2026-07-03':'Independence Day',
 '2026-11-26':'Thanksgiving'
};
// TSX closures on NYSE-open days (OPEN_CALENDAR session "NYSE"). Names from the
// official TMX 2026–2027 holiday calendars (tsx.com calendars / Schedule for 2026–2027).
const CAN_HOLIDAY_NAMES={
 '2026-05-18':'Victoria Day',
 '2026-07-01':'Canada Day',
 '2026-08-03':'Civic Holiday',
 '2026-10-12':'Thanksgiving',
 '2026-12-28':'Boxing Day',
 '2027-05-24':'Victoria Day',
 '2027-07-01':'Canada Day',
 '2027-08-02':'Civic Holiday',
 '2027-10-11':'Thanksgiving',
 '2027-12-27':'Christmas',
 '2027-12-28':'Boxing Day'
};
// Weekdays both markets are closed (no OPEN_CALENDAR session). Weekends are omitted.
// Shared names from official TMX and NYSE 2026–2027 calendars; when the official
// names differ, both are shown.
const SHARED_HOLIDAY_NAMES={
 '2026-01-01':"New Year's Day",
 '2026-02-16':'Family Day and Washington\'s Birthday',
 '2026-04-03':'Good Friday',
 '2026-09-07':'Labor Day / Labour Day',
 '2026-12-25':'Christmas',
 '2027-01-01':"New Year's Day",
 '2027-02-15':'Family Day and Washington\'s Birthday',
 '2027-03-26':'Good Friday',
 '2027-09-06':'Labor Day / Labour Day'
};
function holidayChartHtml(){
 return '<span class="us-holiday-chart" aria-hidden="true"><span class="us-holiday-chart-icon">📈</span><span class="us-holiday-chart-x">❌</span></span>';
}
function placeUsEarlyNote(){
  const note=document.getElementById('us-early-note');
  if(!note||note.hidden)return;
  const header=document.querySelector('.site-header');
  const stack=document.querySelector('.header-market-stack');
  if(!header||!stack)return;
  // Sit to the right of the 'Best performer' line and the SFF vs Indices row, vertically centred on them.
  const rows=['daily-pnl-hot-header','index-strip-header'].map(id=>document.getElementById(id)).filter(e=>e&&!e.hidden&&e.offsetParent);
  const off=!rows.length;note.classList.toggle('is-off',off);if(off)return; // cc159: off on pages without the Daily PNL stack
  const rr=rows.map(e=>e.getBoundingClientRect());
  const hr=header.getBoundingClientRect();
  const right=Math.max(...rr.map(r=>r.right)),top=Math.min(...rr.map(r=>r.top)),bottom=Math.max(...rr.map(r=>r.bottom));
  const left=right+24,maxW=Math.max(0,hr.right-16-left);
  note.style.left=Math.round(left-hr.left)+'px';
  note.style.maxWidth=Math.round(maxW)+'px';
  note.style.top=Math.round(top-hr.top+(bottom-top-note.offsetHeight)/2)+'px';
}
function paintUsEarlyNote(html){
  const header=document.querySelector('.site-header');
  if(!header)return;
  let note=document.getElementById('us-early-note');
  if(html&&!note){
    note=document.createElement('div');note.id='us-early-note';note.className='us-early-note';
    header.appendChild(note);
  }
  if(!note)return;
  if(!html){note.hidden=true;return;}
  note.hidden=false;
  if(note.innerHTML!==html)note.innerHTML=html;
  placeUsEarlyNote();
}
function paintUsHolidayNote(){
 const el=document.querySelector('.us-holiday-note');
 if(!el)return;
 const now=clockNow();
 const ymd=etYmd(now);
 const sess=findSessionOnYmd(ymd);
 const chart=holidayChartHtml();
 // cc155: NYSE early-close days — after the 13:00 ET NYSE close, same line style as the holiday notes.
 if(sess&&/NYSE/.test(String(sess[1]||''))&&NYSE_EARLY_CLOSES.has(ymd)&&now>=sessionCloseMs(sess[0])){
  const html='<span class="us-holiday-flag" aria-hidden="true">🇺🇸</span> '+chart+' US markets closed early today';
  // cc157: on desktop the early-close line moves beside the Daily PNL stack (larger); mobile keeps it here.
  const desk=window.matchMedia('(min-width:1024px)').matches;
  el.hidden=desk;
  if(el.innerHTML!==html)el.innerHTML=html;
  paintUsEarlyNote(desk?html:'');
  return;
 }
 paintUsEarlyNote('');
 if(sess&&sess[1]==='TSX'){
  const name=US_HOLIDAY_NAMES[ymd];
  if(!name){el.hidden=true;el.replaceChildren();return;}
  const turkey=name==='Thanksgiving'?' <span class="us-holiday-turkey" aria-hidden="true">🦃</span>':'';
  el.hidden=false;
  el.innerHTML='<span class="us-holiday-flag" aria-hidden="true">🇺🇸</span> <span class="us-holiday-chart" aria-hidden="true"><span class="us-holiday-chart-icon">📈</span><span class="us-holiday-chart-x">❌</span></span> US markets closed today for '+name+turkey;
  return;
 }
 if(sess&&sess[1]==='NYSE'){
  const name=CAN_HOLIDAY_NAMES[ymd];
  if(!name){el.hidden=true;el.replaceChildren();return;}
  el.hidden=false;
  el.innerHTML='<span class="us-holiday-flag" aria-hidden="true">🇨🇦</span> '+chart+' Canadian markets closed today for '+name;
  return;
 }
 if(!sess){
  const name=SHARED_HOLIDAY_NAMES[ymd];
  if(!name){el.hidden=true;el.replaceChildren();return;}
  el.hidden=false;
  el.innerHTML='<span class="us-holiday-flag" aria-hidden="true">🇺🇸🇨🇦</span> '+chart+' US and Canadian markets closed today for '+name;
  return;
 }
 el.hidden=true;el.replaceChildren();
}

function formatCountdown(ms){const total=Math.max(0,Math.ceil(ms/1000)),days=Math.floor(total/86400),pad=n=>String(n).padStart(2,'0');return `${days?days+'d ':''}${pad(Math.floor(total/3600)%24)}:${pad(Math.floor(total/60)%60)}:${pad(total%60)}`}
function setText(id,value){const el=$(id); if(el) el.textContent=value}
function clockNow(){
 // ?now= ISO override is localhost/127.0.0.1 only — ignored on the live site.
 try{
  const host=location.hostname;
  if(host!=='localhost'&&host!=='127.0.0.1')return Date.now();
  const raw=new URLSearchParams(location.search).get('now');
  if(!raw)return Date.now();
  const t=Date.parse(raw);
  return Number.isFinite(t)?t:Date.now();
 }catch(e){return Date.now()}
}
(()=>{
 const dateFormat=new Intl.DateTimeFormat('en-CA',{timeZone:'America/New_York',weekday:'short',month:'short',day:'numeric',hour:'2-digit',minute:'2-digit',hourCycle:'h23',timeZoneName:'short'});
 let lastOpen=null, lastClose=null;
 function tick(){
  const now=clockNow(), next=findNextOpen(now), close=findCurrentClose(now);
  setText('open-market-label', next?`NEXT OPEN · ${next[1]}`:'SCHEDULE UNAVAILABLE');
  setText('open-countdown', next?formatCountdown(next[0]-now):'—');
  if((next?.[0]??null)!==lastOpen){
   lastOpen=next?.[0]??null;
   setText('open-at', next?dateFormat.format(new Date(next[0])):'Calendar covers 2026–2027');
  }
  if(!next) setText('open-at','Calendar covers 2026–2027');

  const closeEl=$('close-clock');
  if(closeEl){
   if(close){
    closeEl.hidden=false;
    setText('close-market-label', `MARKET CLOSES · ${close[1]}`);
    setText('close-countdown', formatCountdown(close[0]-now));
    if(close[0]!==lastClose){
     lastClose=close[0];
     setText('close-at', dateFormat.format(new Date(close[0])));
    }
   }else{
    closeEl.hidden=true;
    lastClose=null;
    setText('close-countdown','--:--:--');
    setText('close-at','');
   }
  }
  setTimeout(tick,1000);
 }
 paintUsHolidayNote();
 // cc155: repaint the market note each minute so the early-close line appears at 13:00 ET without a reload.
 setInterval(()=>{try{paintUsHolidayNote();}catch(e){}},60000);
 window.addEventListener('resize',()=>{try{paintUsHolidayNote();}catch(e){}});
 window.addEventListener('load',()=>{try{placeUsEarlyNote();}catch(e){}});
 // cc159: keep the desktop notes tied to the Holdings-page stack as pages change
 setInterval(()=>{try{placeUsEarlyNote();}catch(e){}try{if(typeof placeCaSessionNote==='function')placeCaSessionNote();}catch(e){}},700);
 tick();
})();
// Subtle descending SAUL FINANCE streams, adapted from the approved Matrix graphics.
(()=>{
 const canvas=$('matrix-rain');if(!canvas?.getContext)return;const ctx=canvas.getContext('2d');if(!ctx)return;
 const reduced=window.matchMedia('(prefers-reduced-motion: reduce)');let width=0,height=0,columns=0,raf=null,last=0,resizeTimer;
 // cc225: punchCar clears a padded rectangle of the car box out of the rain canvas
 const MOBQ=window.matchMedia('(max-width:1023.98px)');
 function punchCar(){try{const car=document.querySelector('.site-header .brand-jaguar-img');if(!car)return;const r=car.getBoundingClientRect();if(!r.width)return;
  if(MOBQ.matches){ // cc226 (mobile only): clear the rain in the car's real silhouette (alpha-built, holes filled, ~1.5px dilated), not a rectangle
   const S=window.__sffCarSil;if(S&&S.ready&&S.canvas){const q=S.padCss;ctx.save();ctx.globalCompositeOperation='destination-out';ctx.drawImage(S.canvas,r.left-q,r.top-q,r.width+q*2,r.height+q*2);ctx.restore();}
   const sd=document.querySelector('div.rain');if(sd&&sd.style.clipPath)sd.style.clipPath='';return;}
  const pad=6;let px=r.left-pad,py=r.top-pad,pw=r.width+pad*2,ph=r.height+pad*2;
  // cc227: clip the punched rect above the header-road stroke so the continuous green line is not erased under the car
  const hd=document.querySelector('.site-header');if(hd){const cap=hd.getBoundingClientRect().bottom-1.625;if(py+ph>cap)ph=Math.max(0,cap-py);}
  ctx.save();ctx.globalCompositeOperation='destination-out';ctx.fillStyle='#000';ctx.fillRect(px,py,pw,ph);ctx.restore();const side=document.querySelector('div.rain');if(side){const sr=side.getBoundingClientRect(),cut=Math.ceil(sr.right-(r.left-pad)+1);side.style.clipPath=cut>0?'inset(0 '+cut+'px 0 0)':'';}}catch(e){}}
 function size(){const ratio=Math.min(window.devicePixelRatio||1,1.5);width=window.innerWidth;height=window.innerHeight;canvas.width=Math.round(width*ratio);canvas.height=Math.round(height*ratio);ctx.setTransform(ratio,0,0,ratio,0,0);columns=Math.min(width<700?14:42,Math.ceil(width/36));draw(0)}
 function draw(time){ctx.clearRect(0,0,width,height);ctx.font='14px ui-monospace, monospace';ctx.textAlign='center';const letters='SAULFINANCE';
  for(let c=0;c<columns;c++){const x=(c+.5)*width/columns,period=height+460,speed=23+(c%4)*7,head=((time/1000*speed+c*91)%period)-40;
   for(let k=0;k<25;k++){const y=head-432+k*18;if(y<0||y>height)continue;ctx.fillStyle=k===24?'rgba(119,255,168,.65)':`rgba(30,170,78,${.1+k/100})`;ctx.fillText(letters[k%letters.length],x,y)}
  }
  punchCar();
 }
 function frame(time){raf=null;if(document.hidden||reduced.matches)return;if(time-last>=80){draw(time);last=time}raf=requestAnimationFrame(frame)}
 function restart(){if(raf!==null)cancelAnimationFrame(raf);raf=null;if(reduced.matches){draw(0);return}if(!document.hidden)raf=requestAnimationFrame(frame)}
 window.addEventListener('resize',()=>{clearTimeout(resizeTimer);resizeTimer=setTimeout(()=>{size();restart()},150)});document.addEventListener('visibilitychange',restart);reduced.addEventListener('change',restart);size();restart();
})();


// Covered calls page: load data/covered-calls.json; empty positions show intentional empty state.
let COVERED_CALLS={updated_at:null,positions:[]};
function premiumTotal(pos){
  if(pos.premium_received==null)return null;
  if(typeof pos.premium_received==='number')return pos.premium_received;
  if(pos.premium_received.total!=null)return Number(pos.premium_received.total);
  if(pos.premium_received.per_share!=null){
    const shares=pos.shares_covered??((pos.contracts||0)*100);
    return Number(pos.premium_received.per_share)*shares;
  }
  return null;
}
// cc159: per-date premium ledger for a covered call, from covered-calls.json only (original sale + any rolls' net credits).
function ccPremiumLedger(pos){
  const cur=String(pos&&pos.currency||'CAD').toUpperCase();
  const total=premiumTotal(pos);
  if(total==null||!Number.isFinite(total))return null;
  const rec=pos.premium_received&&typeof pos.premium_received==='object'?pos.premium_received:{};
  const totalCad=rec.total_cad!=null&&Number.isFinite(Number(rec.total_cad))?Number(rec.total_cad):null;
  const rolls=(Array.isArray(pos.rolls)?pos.rolls:[]).filter(r=>r&&r.net_credit!=null&&Number.isFinite(Number(r.net_credit)));
  const rollNative=rolls.reduce((a,r)=>a+Number(r.net_credit),0);
  const rollCadOk=rolls.every(r=>r.net_credit_cad!=null&&Number.isFinite(Number(r.net_credit_cad)));
  const rollCad=rolls.reduce((a,r)=>a+Number(r.net_credit_cad||0),0);
  const round=n=>Math.round(n*100)/100;
  const rows=[{date:pos.opened_date||null,label:'Sold to open',native:round(total-rollNative),cad:cur==='CAD'?null:(totalCad!=null&&rollCadOk?round(totalCad-rollCad):null)}];
  for(const r of rolls){
    const to=r.to_expiration?formatShortDate(r.to_expiration):'';
    rows.push({date:r.date||null,label:'Rolled'+(to?' to '+to:'')+(r.strike!=null?' $'+Number(r.strike)+' call':'')+' · net credit',native:Number(r.net_credit),cad:cur==='CAD'?null:(r.net_credit_cad!=null?Number(r.net_credit_cad):null)});
  }
  return {cur,rows,total,totalCad:cur==='CAD'?null:totalCad};
}
function ccPremiumLedgerHtml(pos){
  const L=ccPremiumLedger(pos);if(!L)return '';
  const amt=(n,c)=>esc(moneySigned(n,c));
  const row=r=>`<li class="cc-prem-row"><span class="cc-prem-date">${r.date?esc(formatShortDate(r.date)):'date not recorded'}</span><span class="cc-prem-what">${esc(r.label)}</span><span class="cc-prem-amt cc-green">${amt(r.native,L.cur)}</span>${L.cur==='CAD'?'':`<span class="cc-prem-cad">${r.cad==null?'—':esc(money(r.cad,'CAD'))}</span>`}</li>`;
  const tot=`<li class="cc-prem-row cc-prem-total"><span class="cc-prem-date">Total</span><span class="cc-prem-what">${L.rows.length} premium${L.rows.length===1?'':'s'}</span><span class="cc-prem-amt cc-green">${amt(L.total,L.cur)}</span>${L.cur==='CAD'?'':`<span class="cc-prem-cad">${L.totalCad==null?'—':esc(money(L.totalCad,'CAD'))}</span>`}</li>`;
  return `<ul class="cc-prem-ledger" aria-label="Premiums collected by date">${L.rows.map(row).join('')}${L.rows.length>1?tot:''}</ul>`;
}
function formatShortDate(s){
  if(!s)return '—';
  const d=new Date(s+'T12:00:00');
  if(Number.isNaN(d.getTime()))return esc(s);
  return d.toLocaleDateString('en-CA',{year:'numeric',month:'short',day:'numeric'});
}
function premiumPerShare(pos){
  if(!pos)return null;
  const rec=pos.premium_received;
  if(rec&&typeof rec==='object'&&rec.per_share!=null){
    const n=Number(rec.per_share);
    return Number.isFinite(n)?n:null;
  }
  const total=premiumTotal(pos);
  const shares=Number(pos.shares_covered??((pos.contracts||0)*100));
  if(total==null||!shares)return null;
  return total/shares;
}
function moneySigned(n,c){
  if(n==null||!Number.isFinite(Number(n)))return '—';
  const v=Number(n);
  const s=money(Math.abs(v),c||'CAD');
  if(!s||s==='Unavailable')return '—';
  return (v>0?'+':v<0?'−':'')+s;
}
function moneyPerShare(n,c){
  if(n==null||!Number.isFinite(Number(n)))return '—';
  const cur=(String(c||'CAD').toUpperCase()==='USD')?'US$':'C$';
  return cur+Number(n).toLocaleString('en-CA',{minimumFractionDigits:2,maximumFractionDigits:4});
}
function todayISOInZone(tz){
  try{
    const parts=new Intl.DateTimeFormat('en-CA',{timeZone:tz||'America/Toronto',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(new Date());
    const g=k=>(parts.find(p=>p.type===k)||{}).value;
    const y=g('year'),m=g('month'),d=g('day');
    if(!y||!m||!d)return null;
    return y+'-'+m+'-'+d;
  }catch(e){return new Date().toISOString().slice(0,10);}
}
function daysRemainingToExpiry(expiration){
  if(!expiration)return null;
  const exp=String(expiration).slice(0,10);
  const today=todayISOInZone('America/Toronto');
  if(!today||!/^\d{4}-\d{2}-\d{2}$/.test(exp))return null;
  const a=Date.parse(today+'T12:00:00Z'), b=Date.parse(exp+'T12:00:00Z');
  if(!Number.isFinite(a)||!Number.isFinite(b))return null;
  return Math.round((b-a)/86400000);
}
function liveUnderlyingPrice(ticker){
  try{
    const src=typeof lastGoodPnl==='function'?lastGoodPnl(null):null;
    const rows=src&&Array.isArray(src.holdings_price_native)?src.holdings_price_native:[];
    const want=normalizeTicker(ticker);
    if(!want)return null;
    for(const r of rows){
      if(!r||normalizeTicker(r.symbol)!==want)continue;
      const px=r.price!=null?Number(r.price):NaN;
      if(Number.isFinite(px)&&px>0)return {price:px,currency:r.currency||'CAD'};
    }
  }catch(e){}
  return null;
}
function callMoneyness(price,strike){
  const px=Number(price), k=Number(strike);
  if(!Number.isFinite(px)||!Number.isFinite(k)||k===0)return null;
  const dist=((px-k)/k)*100;
  let side='ATM';
  if(px>k)side='ITM';
  else if(px<k)side='OTM';
  return {side,dist,label:side+' '+Math.abs(dist).toFixed(1)+'%'};
}
function tickerDotColor(sym){
  try{
    const holdings=(typeof LAST_STATE!=='undefined'&&LAST_STATE&&Array.isArray(LAST_STATE.holdings))?LAST_STATE.holdings:[];
    const sorted=[...holdings].sort((a,b)=>(b.weight_cad||0)-(a.weight_cad||0));
    const i=sorted.findIndex(h=>normalizeTicker(h.symbol)===normalizeTicker(sym));
    const palette=(typeof DONUT_PALETTE!=='undefined')?DONUT_PALETTE:['#00dca6'];
    return palette[(i>=0?i:0)%palette.length];
  }catch(e){return '#00dca6';}
}
function formatApproxDate(s,approx){
  const label=formatShortDate(s);
  if(!label||label==='—')return '—';
  return approx?('~'+label):label;
}
function formatApproxMoney(n,c,approx){
  if(n==null||!Number.isFinite(Number(n)))return '—';
  const cur=(String(c||'CAD').toUpperCase()==='USD')?'US$':'C$';
  const s=Number(n).toLocaleString('en-CA',{minimumFractionDigits:2,maximumFractionDigits:4});
  return (approx?'~':'')+cur+s;
}
function exDivInfo(pos){
  if(!pos)return null;
  const ex=pos.ex_dividend_date?String(pos.ex_dividend_date).slice(0,10):'';
  const exp=pos.expiration?String(pos.expiration).slice(0,10):'';
  if(!ex||!/^\d{4}-\d{2}-\d{2}$/.test(ex))return null;
  const amt=pos.ex_dividend_amount!=null?Number(pos.ex_dividend_amount):NaN;
  const info={
    date:ex,
    amount:Number.isFinite(amt)?amt:null,
    currency:pos.currency||'CAD',
    dateApprox:!!pos.ex_dividend_date_approximate,
    amountApprox:!!pos.ex_dividend_amount_approximate
  };
  const today=todayISOInZone('America/Toronto')||'';
  if(exp&&ex>exp)info.kind='after_expiry';
  else if(today&&ex<=today)info.kind='already_ex';
  else info.kind='before_expiry';
  return info;
}
function exDivLabel(info){
  if(!info)return 'Ex-div before expiry';
  if(info.kind==='after_expiry')return 'Next ex-div after expiry';
  if(info.kind==='already_ex')return 'Ex-div before expiry';
  return 'Ex-div before expiry';
}
function exDivText(info){
  if(!info)return '—';
  const d=formatApproxDate(info.date,info.dateApprox);
  const a=info.amount!=null?formatApproxMoney(info.amount,info.currency,info.amountApprox):'';
  const bit=a?(d+' · '+a):d;
  if(info.kind==='after_expiry')return bit;
  if(info.kind==='already_ex')return 'None before expiry · went ex '+bit;
  return bit;
}

function isPublicCcUnderlying(sym){
  const t=normalizeTicker(sym);
  return !!t && t!=='CTGO' && t!=='VGFCQ';
}
function isOpenCoveredCall(p){
  if(!p)return false;
  if(String(p.status||'').toLowerCase()!=='open')return false;
  if(!isPublicCcUnderlying(p.underlying||p.symbol||''))return false;
  const days=daysRemainingToExpiry(p.expiration);
  if(days==null)return true;
  return days>=0;
}
function coveredCallSummary(data){
  try{
    if(!data||data._failed)return null;
    const positions=Array.isArray(data.positions)?data.positions:[];
    const open=positions.filter(isOpenCoveredCall).sort(ccExpiryTickerCompare); // cc253: chip tickers follow expiry order
    const currency='CAD';
    let sum=0;
    for(const p of open){
      const t=premiumCadBooked(p);
      if(t!=null&&Number.isFinite(Number(t)))sum+=Number(t);
    }
    const tickers=open.map(p=>displayTicker(p.underlying||'')).filter(Boolean);
    // cc250: all-time premium kept = every public covered call in covered-calls.json (open + expired_otm + assigned + legacy closed/expired), in booked CAD.
    let allTime=0, closedKept=0, assignedN=0;
    for(const p of positions){
      if(!p||!isPublicCcUnderlying(p.underlying||p.symbol||''))continue;
      const st=String(p.status||'').toLowerCase();
      const t=premiumCadBooked(p);
      if(t==null||!Number.isFinite(Number(t)))continue;
      allTime+=Number(t);
      if(st!=='open'){closedKept+=Number(t); if(st==='assigned')assignedN++;}
    }
    return {count:open.length,income:sum,currency,tickers,allTime,closedKept,assigned:assignedN};
  }catch(e){return null;}
}
const COVERED_CALL_EXPLAINER_URL='https://www.youtube.com/watch?v=RORX9vVRoP8';
function youtubePlayMarkSvg(){
  // Official YouTube play-button mark, inline (no external fetch). 15px tall.
  return '<svg class="cc-yt-mark" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 28 20" width="21" height="15" aria-hidden="true" focusable="false"><path fill="#FF0000" d="M27.432 3.123A3.516 3.516 0 0 0 24.958.65C22.754 0 14 0 14 0S5.246 0 3.042.65A3.516 3.516 0 0 0 .568 3.123 36.83 36.83 0 0 0 0 10a36.83 36.83 0 0 0 .568 6.877 3.516 3.516 0 0 0 2.474 2.473C5.246 20 14 20 14 20s8.754 0 10.958-.65a3.516 3.516 0 0 0 2.474-2.473A36.83 36.83 0 0 0 28 10a36.83 36.83 0 0 0-.568-6.877Z"/><path fill="#FFF" d="M11.2 14.286V5.714L18.4 10z"/></svg>';
}
function coveredCallExplainerLink(cls){
  try{
    const url=COVERED_CALL_EXPLAINER_URL;
    if(!url)return '';
    return `<a class="${esc(cls||'cc-landing-learn')}" href="${esc(url)}" target="_blank" rel="noopener noreferrer" aria-label="Learn how CC's work in 2 min, YouTube video"><span class="cc-learn-text">Learn how CC's work in 2 min</span>${youtubePlayMarkSvg()}</a>`;
  }catch(e){return '';}
}
function ccIncomeSplitText(sum){
  // cc250: secondary line under the all-time covered-call premium total, e.g. "C$80.20 open · C$54.88 kept from expired".
  if(!sum||sum.allTime==null)return '';
  const r=n=>Math.round(Number(n)*100)/100;
  const keptLabel=sum.assigned>0?'kept from expired/assigned':'kept from expired';
  return money(r(sum.income),'CAD')+' open · '+money(r(sum.closedKept),'CAD')+' '+keptLabel;
}
function landingCcTrackerHtml(sum){
  if(!sum)return '';
  const income=moneySigned(sum.allTime!=null?sum.allTime:sum.income,sum.currency);
  const countLabel=String(sum.count)+' open';
  const split=ccIncomeSplitText(sum);
  const tickers=(sum.tickers||[]).map(t=>`<a class="cc-landing-tkr" href="#covered-calls">${esc(t)}</a>`).join('<span class="cc-landing-sep"> · </span>');
  const learn=coveredCallExplainerLink('cc-landing-learn');
  return `<div class="cc-landing-body"><span class="cc-landing-kicker">Covered calls</span><strong class="cc-landing-income">${income}</strong><span class="cc-landing-count">${esc(countLabel)}</span>${split?`<span class="cc-landing-split">${esc(split)}</span>`:''}${tickers?`<span class="cc-landing-tickers">${tickers}</span>`:''}</div><div class="cc-landing-links"><a class="cc-landing-more" href="#covered-calls">see covered calls →</a></div>${learn}`;
}
let landingCcNavBound=false;
function bindLandingCcNav(){
  if(landingCcNavBound)return;
  landingCcNavBound=true;
  document.addEventListener('click',e=>{
    try{
      const host=e.target&&e.target.closest&&e.target.closest('.cc-landing-tracker');
      if(!host||host.hidden)return;
      if(e.target.closest('a'))return;
      e.preventDefault();
      const btn=document.querySelector('.topnav [aria-controls="covered-calls"]');
      if(btn)btn.click();
      else location.hash='#covered-calls';
    }catch(err){}
  });
}
function layoutSectorsMobile(){
  try{
    const note=$('sector-note');
    const rows=$('sector-rows');
    const slide=document.getElementById('sectors');
    if(!note||!slide)return;
    const desktop=window.matchMedia('(min-width:1024px)').matches;
    if(desktop){
      if(rows&&note.nextElementSibling!==rows){
        rows.parentNode.insertBefore(note,rows);
      }
    }else if(slide.lastElementChild!==note){
      slide.appendChild(note);
    }
  }catch(e){}
}
function clearLandingCcLearnFit(learn){
  if(!learn||!learn.style)return;
  learn.style.fontSize='';
  learn.style.transform='';
  learn.style.marginRight='';
  learn.style.transformOrigin='';
  learn.style.width='';
  const text=learn.querySelector('.cc-learn-text');
  if(text&&text.style){
    text.style.fontSize='';
    text.style.transform='';
    text.style.marginRight='';
    text.style.transformOrigin='';
    text.style.display='';
    text.style.width='';
  }
}
function fitMobileChipLearn(learn,count,body){
  if(!learn||!count||!body)return;
  clearLandingCcLearnFit(learn);
  const text=learn.querySelector('.cc-learn-text')||learn;
  const mark=learn.querySelector('.cc-yt-mark');
  const gap=parseFloat(getComputedStyle(body).columnGap);
  const avail=body.getBoundingClientRect().right-count.getBoundingClientRect().right-(Number.isFinite(gap)?gap:8);
  if(!(avail>0))return;
  const learnGap=parseFloat(getComputedStyle(learn).columnGap||getComputedStyle(learn).gap);
  const markW=(mark?mark.getBoundingClientRect().width:0)+(mark?(Number.isFinite(learnGap)?learnGap:3):0);
  let fitted=false;
  for(const s of [9,8,7.5,7,6.5,6]){
    learn.style.fontSize=s+'px';
    if(text.getBoundingClientRect().width+markW<=avail+0.5){fitted=true;break;}
  }
  if(!fitted){
    const need=text.getBoundingClientRect().width||1;
    const scale=Math.max(0.5,(avail-markW)/need);
    text.style.display='inline-block';
    text.style.transformOrigin='left center';
    text.style.transform='scale('+scale+')';
    // Shrink only the text box so the inline YouTube mark can sit beside the label.
    const visual=need*scale;
    text.style.marginRight=(visual-need)+'px';
  }
}
function nasdaqIndexLastEl(){
  const preferred=document.querySelector('.header-market-stack .index-strip, .index-strip-header');
  const strips=[preferred,...document.querySelectorAll('.index-strip')].filter(Boolean);
  const seen=new Set();
  for(const strip of strips){
    if(seen.has(strip))continue;
    seen.add(strip);
    const cs=getComputedStyle(strip);
    const b=strip.getBoundingClientRect();
    if(strip.hidden||cs.display==='none'||b.width<2||b.height<2)continue;
    const item=[...strip.querySelectorAll('.index-item')].find(it=>/^nasdaq$/i.test((it.querySelector('.index-label')?.textContent||'').trim()));
    const last=item&&item.querySelector('.index-last');
    if(last)return last;
  }
  return null;
}
function placeLandingCcLearn(){
  try{
    const hosts=[...document.querySelectorAll('#holdings-page .cc-landing-tracker, #native-holdings .cc-landing-tracker')];
    if(!window.matchMedia('(min-width:1024px)').matches){
      hosts.forEach(h=>{if(h&&h.style)h.style.removeProperty('--cc-learn-mid');});
      const host=hosts.find(h=>h&&!h.hidden)||hosts[0];
      const inChip=host?host.querySelector('.cc-landing-learn'):null;
      const outside=[...document.querySelectorAll('#holdings-page .cc-landing-learn, #native-holdings .cc-landing-learn, .cc-learn-below-pie')].filter(a=>!host||!host.contains(a));
      let learn=inChip||outside[0]||null;
      if(inChip)outside.forEach(a=>a.remove());
      else outside.slice(1).forEach(a=>a.remove());
      if(learn){
        learn.classList.remove('cc-learn-below-pie');
        const count=host?host.querySelector('.cc-landing-count'):null;
        const body=host?host.querySelector('.cc-landing-body'):null;
        if(count&&learn.previousElementSibling!==count)count.after(learn);
        fitMobileChipLearn(learn,count,body);
      }
      return;
    }
    for(const host of hosts){
      if(!host||host.hidden)continue;
      let learn=host.querySelector('.cc-landing-learn');
      if(!learn){
        learn=document.querySelector('#holdings-page .cc-landing-learn, #native-holdings .cc-landing-learn, .cc-learn-below-pie');
        if(learn&&!host.contains(learn))host.appendChild(learn);
      }
      if(!learn)continue;
      learn.classList.remove('cc-learn-below-pie');
      clearLandingCcLearnFit(learn);
      if(host.style)host.style.removeProperty('--cc-learn-mid');
      const tickers=host.querySelector('.cc-landing-tickers');
      const links=host.querySelector('.cc-landing-links');
      const more=host.querySelector('.cc-landing-more');
      const padBox=()=>{
        const hr=host.getBoundingClientRect();
        const cs=getComputedStyle(host);
        return {
          left:hr.left+parseFloat(cs.paddingLeft||0),
          right:hr.right-parseFloat(cs.paddingRight||0),
          top:hr.top+parseFloat(cs.paddingTop||0),
          bottom:hr.bottom-parseFloat(cs.paddingBottom||0)
        };
      };
      const inside=()=>{
        const lr=learn.getBoundingClientRect();
        const box=padBox();
        return lr.right<=box.right+0.5 && lr.left>=box.left-0.5 && lr.bottom<=box.bottom+0.5;
      };
      const onTickerRow=()=>{
        if(!tickers)return false;
        const lr=learn.getBoundingClientRect();
        const tr=tickers.getBoundingClientRect();
        return Math.abs(lr.top-tr.top)<12 && inside();
      };
      if(tickers && learn.previousElementSibling!==tickers) tickers.after(learn);
      else if(!tickers && more && learn.previousElementSibling!==more) more.after(learn);
      learn.style.fontSize='';
      if(tickers && !onTickerRow()){
        for(const s of [11,10,9.5,9,8.5,8]){
          learn.style.fontSize=s+'px';
          if(onTickerRow())break;
        }
      }
      if(tickers && !onTickerRow() && (more||links)){
        learn.style.fontSize='';
        if(more) more.after(learn);
        else links.appendChild(learn);
        if(!inside()){
          for(const s of [11,10,9,8]){
            learn.style.fontSize=s+'px';
            if(inside())break;
          }
        }
      }
    }
  }catch(e){}
}
function paintLandingCcTracker(data){
  try{
    bindLandingCcNav();
    const hosts=[...document.querySelectorAll('.cc-landing-tracker')];
    if(!hosts.length)return;
    const src=data!==undefined?data:(typeof COVERED_CALLS!=='undefined'?COVERED_CALLS:null);
    const ok=!!(src&&src._loaded&&!src._failed);
    const sum=ok?coveredCallSummary(src):null;
    for(const host of hosts){
      if(!host)continue;
      if(!sum){host.hidden=true;host.innerHTML='';continue;}
      host.innerHTML=landingCcTrackerHtml(sum);
      host.hidden=false;
      host.classList.toggle('has-more',!!host.querySelector('.cc-landing-more'));
    }
    placeLandingCcLearn();
  }catch(e){
    try{document.querySelectorAll('.cc-landing-tracker').forEach(el=>{if(el)el.hidden=true;});}catch(e2){}
  }
}
let _divLandingNavBound=false;
function bindLandingDivNav(){
  if(_divLandingNavBound)return;
  _divLandingNavBound=true;
  document.addEventListener('click',e=>{
    try{
      const a=e.target&&e.target.closest&&e.target.closest('#div-landing-earned a.cc-landing-more');
      if(!a)return;
      e.preventDefault();
      const btn=document.querySelector('.topnav [aria-controls="dividends"]');
      if(btn)btn.click();
      else location.hash='#dividends';
    }catch(err){}
  });
}
function cssEase(t){
  // CSS ease: cubic-bezier(0.25, 0.1, 0.25, 1)
  const cx=3*0.25, bx=3*(0.25-0.25)-cx, ax=1-cx-bx;
  const cy=3*0.1, by=3*(1-0.1)-cy, ay=1-cy-by;
  let s=t;
  for(let i=0;i<8;i++){
    const x=((ax*s+bx)*s+cx)*s-t;
    const d=(3*ax*s+2*bx)*s+cx;
    if(Math.abs(d)<1e-6)break;
    s-=x/d;
  }
  s=Math.max(0,Math.min(1,s));
  return ((ay*s+by)*s+cy)*s;
}
let _divEarnedCountDone=false;
let _divEarnedRaf=0;
function startDivEarnedCountUp(el,income,total){
  if(_divEarnedRaf){cancelAnimationFrame(_divEarnedRaf);_divEarnedRaf=0;}
  const reduce=typeof window!=='undefined'&&window.matchMedia&&window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if(reduce||total==null||!(total>0)||_divEarnedCountDone){
    income.textContent=total==null?'—':moneySigned(total,'CAD');
    if(total!=null)_divEarnedCountDone=true;
    return;
  }
  el.dataset.divEarnedTarget=String(total);
  income.textContent=moneySigned(0,'CAD');
  const t0=performance.now();
  const dur=1200;
  const tick=(now)=>{
    const target=Number(el.dataset.divEarnedTarget);
    const p=Math.min(1,(now-t0)/dur);
    if(p<1&&Number.isFinite(target)){
      income.textContent=moneySigned(Math.round(target*cssEase(p)*100)/100,'CAD');
      _divEarnedRaf=requestAnimationFrame(tick);
      return;
    }
    _divEarnedRaf=0;
    income.textContent=moneySigned(Number.isFinite(target)?target:total,'CAD');
    _divEarnedCountDone=true;
  };
  _divEarnedRaf=requestAnimationFrame(tick);
}
function paintLandingDivEarned(){
  try{
    bindLandingDivNav();
    const el=$('div-landing-earned');
    if(!el)return;
    if(!dividendLedger||!dividendLedger.loaded){el.hidden=true;el.innerHTML='';return;}
    const entries=(dividendLedger.entries||[]).filter(e=>e&&!PRIVATE_TICKERS.has(displayTicker(e.ticker||e.symbol)));
    if(dividendLedger.failed&&!entries.length){el.hidden=true;el.innerHTML='';return;}
    const cads=entries.map(e=>dividendEntryCad(e));
    const totalOk=cads.length>0&&cads.every(n=>n!=null&&Number.isFinite(n));
    const total=totalOk?Math.round(cads.reduce((s,n)=>s+n,0)*100)/100:(entries.length?null:0);
    const amt=total==null?'—':moneySigned(total,'CAD');
    const up=total==null||total>=0;
    const reduce=typeof window!=='undefined'&&window.matchMedia&&window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    let income=el.querySelector('.cc-landing-income');
    if(!income){
      const startAmt=(!_divEarnedCountDone&&total!=null&&total>0&&!reduce)?moneySigned(0,'CAD'):amt;
      el.innerHTML=`<span class="cc-landing-kicker">Dividends Earned</span><span class="div-landing-figure">${typeof pnlFace==='function'?pnlFace(up):''}<strong class="cc-landing-income">${esc(startAmt)}</strong></span><a class="cc-landing-more" href="#dividends">See Dividends →</a>`;
      income=el.querySelector('.cc-landing-income');
      el.hidden=false;
      if(income) startDivEarnedCountUp(el,income,total);
      return;
    }
    el.hidden=false;
    if(_divEarnedRaf){
      el.dataset.divEarnedTarget=total==null?'':String(total);
      return;
    }
    if(!_divEarnedCountDone&&total!=null&&total>0){
      startDivEarnedCountUp(el,income,total);
      return;
    }
    income.textContent=amt;
  }catch(e){
    try{const el=$('div-landing-earned');if(el)el.hidden=true;}catch(e2){}
  }
}
// cc115: distance from the live underlying price up to the call strike (% of price); colour = how close to action
function ccDistance(price,strike){
  if(!Number.isFinite(Number(price))||!Number.isFinite(Number(strike))||!(Number(price)>0))return {text:'—',cls:'cc-dist-na',title:'Live price unavailable'};
  const pct=(Number(strike)-Number(price))/Number(price)*100;
  const cls=pct>=8?'cc-dist-green':(pct>5?'cc-dist-orange':'cc-dist-red');
  return {text:(pct>=0?'+':'')+pct.toFixed(1)+'%',cls,title:pct>=8?'8%+ below the strike':(pct>5?'5–8% below the strike':'Within 5% of the strike — action needed')};
}
/* cc241: "About to expire OTM" badge — shown only when the call expires within 1 day (today or tomorrow, Pacific,
   same count as the Days left column) AND is out of the money (positive % to strike from the same live price the
   To strike column uses). Computed live on every render / live-price refresh; never hardcoded. */
function ccDaysLeftNum(exp){const m=/^(\d{4})-(\d{2})-(\d{2})/.exec(String(exp||''));if(!m)return null;const t=new Intl.DateTimeFormat('en-CA',{timeZone:'America/Vancouver',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date()).split('-').map(Number);return Math.round((Date.UTC(+m[1],m[2]-1,+m[3])-Date.UTC(t[0],t[1]-1,t[2]))/864e5);}
function ccOtmBadgeQualifies(exp,price,strike){
  const d=ccDaysLeftNum(exp);if(d==null||d<0||d>1)return false;
  const pr=Number(price),st=Number(strike);if(!Number.isFinite(pr)||!(pr>0)||!Number.isFinite(st))return false;
  return st-pr>0;
}
function ccOtmBadgeHtml(p,dist){
  const live=liveUnderlyingPrice(p.underlying);
  const ok=ccOtmBadgeQualifies(p.expiration,live&&live.price,p.strike);
  return `<span class="cc-otm-badge" data-cc-otm-badge${ok?'':' hidden'} title="Expires within 1 day and is out of the money (stock below the strike)"><span class="cc-otm-long">About to expire OTM</span><span class="cc-otm-short">Expiring OTM</span> <span aria-hidden="true">\u{1F389}</span></span>`;
}
function updateCcOtmBadges(){
  document.querySelectorAll('#covered-calls .cc-card [data-cc-otm-badge]').forEach(b=>{
    const c=b.closest('.cc-card');const live=liveUnderlyingPrice(c.getAttribute('data-cc-underlying')||'');
    const ok=ccOtmBadgeQualifies(c.getAttribute('data-cc-expiry'),live&&live.price,c.getAttribute('data-cc-strike'));
    if(b.hidden===ok)b.hidden=!ok;
  });
  positionCcOtmBadges();
}
/* cc241: place the badge in the free space between the Premium text and the To strike text (desktop row), or on the
   "% To strike" line to its right (mobile card). Uses the left edge of the left-most visible text in the To strike block. */
function ccTextRects(el){
  const w=document.createTreeWalker(el,NodeFilter.SHOW_TEXT);const out=[];let n;
  while(n=w.nextNode()){if(!n.textContent.trim())continue;const rg=document.createRange();rg.selectNodeContents(n);const r=rg.getBoundingClientRect();if(r.width&&r.height)out.push(r);}
  return out;
}
function positionCcOtmBadges(){
  document.querySelectorAll('#covered-calls .cc-card').forEach(card=>{
    const b=card.querySelector('[data-cc-otm-badge]');if(!b||b.hidden)return;
    const head=card.querySelector('.cc-card-head');const dist=head&&head.querySelector('[data-cc-field="dist"]');
    if(!head||!dist)return;
    const hr=head.getBoundingClientRect();
    const sums=[...head.querySelectorAll('.cc-sum')];
    const prem=sums.find(s=>/^\s*Premium/.test(s.textContent));
    const dRects=ccTextRects(dist);if(!dRects.length)return;
    const dLeft=Math.min(...dRects.map(r=>r.left));
    b.style.left='';b.style.top='';b.style.maxWidth='';
    const mobile=window.matchMedia('(max-width:1023.98px)').matches;
    let left,right,cy;
    if(mobile||!prem||!prem.getBoundingClientRect().width){
      const dRight=Math.max(...dRects.map(r=>r.right));
      left=dRight+10;right=dist.getBoundingClientRect().right-4;
      const dr=dist.getBoundingClientRect();cy=(dr.top+dr.bottom)/2;
    }else{
      const pRects=ccTextRects(prem);const pRight=pRects.length?Math.max(...pRects.map(r=>r.right)):prem.getBoundingClientRect().right;
      left=pRight+10;right=dLeft-10;
      cy=(hr.top+hr.bottom)/2;
    }
    const avail=right-left;
    b.classList.remove('cc-otm-use-short');
    let bw=b.offsetWidth;
    if(bw>avail){b.classList.add('cc-otm-use-short');bw=b.offsetWidth;}
    if(bw>avail){b.style.visibility='hidden';return;}
    b.style.visibility='';
    const x=left+(avail-bw)/2;
    b.style.left=Math.round(x-hr.left-head.clientLeft)+'px';
    b.style.top=Math.round(cy-hr.top-head.clientTop-b.offsetHeight/2)+'px';
  });
}
window.addEventListener('resize',()=>{try{positionCcOtmBadges();}catch(e){}});
/* cc249: covered-call history (scoreboard + collapsible list) below the open positions.
   Closed statuses in data/covered-calls.json: expired_otm (expired worthless), assigned; legacy closed/expired count as expired worthless.
   Premiums come only from premium_received in that file. CAD and USD are kept separate (never converted). */
const CC_HISTORY_STATUSES=['expired_otm','expired','closed','assigned'];
let CC_HIST_OPEN=false;
function ccHistKind(p){return String(p&&p.status||'').toLowerCase()==='assigned'?'assigned':'expired';}
function ccCallHistoryHtml(history){
  if(!history||!history.length)return '';
  const list=history.slice().sort((a,b)=>String(b.close_date||b.expiration||'').localeCompare(String(a.close_date||a.expiration||''))||String(a.underlying||'').localeCompare(String(b.underlying||'')));
  const won=list.filter(p=>ccHistKind(p)==='expired').length, assigned=list.filter(p=>ccHistKind(p)==='assigned').length;
  const byCur={}; let missing=false;
  for(const p of list){const t=premiumTotal(p);if(t==null||!Number.isFinite(t)){missing=true;continue;}const c=String(p.currency||'CAD').toUpperCase();byCur[c]=(byCur[c]||0)+t;}
  const kept=missing?'—':(Object.keys(byCur).length?Object.keys(byCur).sort((a,b)=>a==='CAD'?-1:b==='CAD'?1:0).map(c=>money(Math.round(byCur[c]*100)/100,c)).join(' + '):'—');
  const denom=won+assigned, win=denom?(Math.round(won/denom*1000)/10).toLocaleString('en-CA',{maximumFractionDigits:1})+'%':'—';
  const sinceDates=list.map(p=>String(p.close_date||p.expiration||'').slice(0,10)).filter(d=>/^\d{4}-\d{2}-\d{2}$/.test(d)).sort();
  const since=sinceDates.length?' <span class="cc-hist-since">since '+esc(formatShortDate(sinceDates[0]))+'</span>':'';
  const score=`<p class="cc-hist-score" aria-label="Covered call history scoreboard"><span><small>Premium kept</small> <b class="cc-green">${esc(kept)}</b></span><span class="cc-xw-wrap"><button type="button" class="cc-xw-help" aria-expanded="false" aria-label="What does expired worthless mean?">?</button><small>Expired worthless</small> <b>${won}</b></span><span><small>Assigned</small> <b>${assigned}</b></span><span><small>Win rate</small> <b>${esc(win)}</b></span>${since}</p>`;
  const rows=list.map(p=>{
    const cur=p.currency||'CAD', tkr=displayTicker(p.underlying||''), prem=premiumTotal(p), k=ccHistKind(p);
    const strike=p.strike==null?'—':'$'+Number(p.strike).toLocaleString('en-CA',{minimumFractionDigits:0,maximumFractionDigits:2});
    const tag=k==='assigned'?'<span class="cc-hist-tag cc-hist-assigned">Assigned</span>':'<span class="cc-hist-tag cc-hist-expired">Expired worthless</span>';
    return `<tr><th scope="row"><span class="cc-hist-tkr">${esc(tkr)}</span> <span class="cc-hist-name">${esc(p.name||'')}</span></th><td data-label="Strike">${esc(strike)} call</td><td data-label="Expiry">${esc(formatShortDate(p.expiration))}</td><td data-label="Premium kept" class="cc-green">${prem==null?'—':esc(money(prem,cur))}</td><td data-label="Status">${tag}</td></tr>`;
  }).join('');
  const open=CC_HIST_OPEN;
  return `<section class="cc-history${open?' is-open':''}" aria-label="Covered call history">${score}<button type="button" class="pa-toggle cc-hist-toggle" aria-expanded="${open}" aria-controls="cc-hist-body"><span class="pa-arrow" aria-hidden="true">▸</span><span class="pa-title">Call history [Expired worthless: ${won}]</span><span class="pa-count">${list.length}</span></button><div class="pa-body cc-hist-body" id="cc-hist-body"${open?'':' hidden'}><div class="pa-scroll"><table class="pa-table cc-hist-table"><thead><tr><th scope="col">Call</th><th scope="col">Strike</th><th scope="col">Expiry</th><th scope="col">Premium kept</th><th scope="col">Status</th></tr></thead><tbody>${rows}</tbody></table></div></div></section>`;
}
// cc253: open covered calls sorted by expiration ascending (soonest first), tiebreak by ticker. Rendering only; JSON order untouched.
function ccExpiryTickerCompare(a,b){
  const ea=String(a.expiration||'9999-12-31'), eb=String(b.expiration||'9999-12-31');
  if(ea!==eb)return ea<eb?-1:1;
  const ta=displayTicker(a.underlying||a.symbol||''), tb=displayTicker(b.underlying||b.symbol||'');
  return ta<tb?-1:ta>tb?1:0;
}
function renderCoveredCalls(data){
  COVERED_CALLS=data||{updated_at:null,positions:[]};COVERED_CALLS._loaded=true;
  try{paintLandingCcTracker(COVERED_CALLS);}catch(e){}
  const host=$('native-covered-calls'); if(!host)return;

  const positions=Array.isArray(COVERED_CALLS.positions)?COVERED_CALLS.positions:[];
  const open=positions.filter(p=>String(p.status||'').toLowerCase()==='open');
  open.sort(ccExpiryTickerCompare); // cc253
  const history=positions.filter(p=>CC_HISTORY_STATUSES.includes(String(p.status||'').toLowerCase())&&isPublicCcUnderlying(p.underlying||p.symbol||''));
  const currencyHint=open[0]?.currency||history[0]?.currency||'CAD';

  if(!open.length&&!history.length){
    const learn=coveredCallExplainerLink('cc-page-learn');
    host.innerHTML=`<div class="cc-empty native-panel" role="status">${learn}<p class="eyebrow">COVERED CALLS</p><h3>No open covered calls yet</h3><p class="muted">Positions will appear here once calls are sold. Eligible 100-share lots: ENB, PPL, CNQ, CU, SOBO, O. CRT.UN (250) has no listed Montréal options.</p></div>`;
    return;
  }

  const premiumSum=open.reduce((a,p)=>{const t=premiumCadBooked(p);return a+(t==null?0:t)},0);
  const ccSum=coveredCallSummary(COVERED_CALLS)||null;
  const allTimeSum=ccSum&&ccSum.allTime!=null?ccSum.allTime:premiumSum;
  const splitText=ccSum?ccIncomeSplitText(ccSum):'';
  const incomeLine=open.map(p=>{
    const tkr=displayTicker(p.underlying||'');
    const strike=p.strike==null?'—':Number(p.strike).toLocaleString('en-CA',{minimumFractionDigits:0,maximumFractionDigits:2});
    const exp=formatShortDate(p.expiration);
    const prem=premiumTotal(p);
    return esc(tkr)+' $'+esc(String(strike))+' '+esc(exp)+' '+(prem==null?'—':moneySigned(prem,p.currency||currencyHint));
  }).join(' · ');

  const cards=open.map(p=>{
    const cur=p.currency||'CAD';
    const tkr=displayTicker(p.underlying||'');
    const name=p.name||tkr;
    const color=tickerDotColor(p.underlying);
    const contracts=p.contracts==null?'—':String(p.contracts);
    const shares=p.shares_covered==null?'—':String(p.shares_covered)+' sh';
    const strike=p.strike==null?null:Number(p.strike);
    const prem=premiumTotal(p);
    const per=premiumPerShare(p);
    const exit=(strike!=null&&per!=null)?strike+per:null;
    const days=daysRemainingToExpiry(p.expiration);
    const daysText=days==null?'—':(days<0?'Expired':(days+' day'+(days===1?'':'s')));
    const live=liveUnderlyingPrice(p.underlying);
    const moneyNess=live&&strike!=null?callMoneyness(live.price,strike):null;
    const ex=exDivInfo(p);
    const exText=exDivText(ex);
    const early=ex&&ex.kind==='before_expiry'&&moneyNess&&moneyNess.side==='ITM';
    const iv=p.iv_at_sale!=null&&Number.isFinite(Number(p.iv_at_sale))?(Number(p.iv_at_sale).toFixed(1)+'%'):'—';
    const mark=p.option_mark!=null&&Number.isFinite(Number(p.option_mark))?Number(p.option_mark):null;
    let markText='—';
    let markNote='quote unavailable';
    if(mark!=null){
      markText=money(mark,cur);
      markNote=p.option_mark_note?String(p.option_mark_note):'MX last, Nov 12';
      const oi=p.option_open_interest;
      if(oi!=null&&Number.isFinite(Number(oi))) markNote=markNote+' · OI '+String(Number(oi));
    }
    const href=stockAnalysisUrl({symbol:p.underlying,currency:cur});
    const title=href?`<a class="cc-ticker sa-link" href="${esc(href)}" target="_blank" rel="noopener">${esc(tkr)}</a>`:`<span class="cc-ticker">${esc(tkr)}</span>`;
    const dist=ccDistance(live&&live.price,strike),mid='cc-m-'+String(p.id||tkr).replace(/[^\w-]/g,'');
    const sum=(k,v,attrs='')=>`<span class="cc-sum"${attrs}><small>${k}</small><b>${v}</b></span>`;
    const metric=(label,value,attrs='',cls='')=>`<div class="cc-metric${cls?' '+cls:''}"${attrs}><span>${label}</span><strong>${value}</strong></div>`;
    const ledger=ccPremiumLedgerHtml(p);
    const premBtn=`<button type="button" class="cc-prem-toggle" aria-expanded="false" aria-label="Show premiums collected by date for ${esc(tkr)}"><span aria-hidden="true">▸</span></button>`;
    return `<article class="native-panel cc-card" data-cc-id="${esc(p.id||tkr)}" data-cc-underlying="${esc(p.underlying||tkr)}" data-cc-strike="${strike==null?'':esc(String(strike))}" data-cc-expiry="${esc(p.expiration||'')}" data-cc-exdiv="${esc(ex&&ex.kind==='before_expiry'?ex.date:'')}" data-cc-currency="${esc(cur)}">
      <header class="cc-card-head">
        <span class="ticker-dot" style="background:${esc(color)}"></span>
        <div class="cc-card-title"><button type="button" class="cc-toggle" aria-expanded="false" aria-controls="${esc(mid)}" aria-label="Show all details for ${esc(tkr)}"><span aria-hidden="true">▾</span></button>${title}<span class="cc-card-name">${esc(name)}</span></div>
        ${sum('Strike',strike==null?'—':money(strike,cur))}${sum('Expiry',esc(formatShortDate(p.expiration)))}${sum('Days left',esc(ccDaysLeft(p.expiration)),' data-cc-field="days"')}${sum('Premium','<span class="cc-green">'+(prem==null?'—':moneySigned(prem,cur))+'</span>'+(ledger?premBtn:''))}${ccOtmBadgeHtml(p,dist)}
        ${sum('To strike',esc(dist.text),' data-cc-field="dist" title="'+esc(dist.title)+'" data-cc-dist="'+dist.cls+'"')}
        <span class="cc-status cc-status-open">Open</span>
      </header>
      ${ledger?'<div class="cc-prem-ledger-wrap cc-prem-ledger-desktop">'+ledger+'</div>':''}
      <div class="cc-metrics" id="${esc(mid)}">
        ${metric('Contracts / shares', esc(contracts)+' · '+esc(shares), '', 'cc-metric-secondary')}
        ${metric('Strike', strike==null?'—':money(strike,cur), '', 'cc-metric-key')}
        ${metric('Expiry', esc(formatShortDate(p.expiration)), '', 'cc-metric-key')}
        ${metric('Premium received', '<span class="cc-green">'+(prem==null?'—':moneySigned(prem,cur))+'</span>'+(ledger?premBtn:''), '', 'cc-metric-key cc-metric-prem')}
        ${ledger?'<div class="cc-prem-ledger-wrap cc-prem-ledger-mobile">'+ledger+'</div>':''}
        ${metric('Premium / share', esc(moneyPerShare(per,cur)), '', 'cc-metric-secondary')}
        ${metric('Days to expiry', daysText, ' data-cc-field="days"', 'cc-metric-secondary')}
        ${metric('Underlying', live?money(live.price,live.currency):'—', ' data-cc-field="underlying"', 'cc-metric-secondary')}
        ${metric('Altitude to strike', moneyNess?esc(moneyNess.label):'—', ' data-cc-field="moneyness"', 'cc-metric-secondary')}
        ${metric('Exit if assigned', exit==null?'—':money(exit,cur), '', 'cc-metric-secondary')}
        ${metric('Downside buffer', esc(moneyPerShare(per,cur)), '', 'cc-metric-secondary')}
        ${metric(exDivLabel(ex), esc(exText), '', 'cc-metric-secondary')}
        ${metric('Early assignment', early?'ITM into an ex-div before expiry':'—', ' data-cc-field="early"', 'cc-metric-secondary')}
        ${metric('IV at sale', esc(iv), '', 'cc-metric-secondary')}
        ${metric('Current option value', '<span data-cc-field="mark">'+esc(markText)+'</span> <small class="cc-mark-note">'+esc(markNote)+'</small>', '', 'cc-metric-secondary')}
      </div>
    </article>`;
  }).join('');

  const histTable=ccCallHistoryHtml(history);

  const learn=coveredCallExplainerLink('cc-page-learn');
  const income=open.length?`<section class="native-panel cc-income" aria-label="Covered call income"><div class="cc-income-row"><div class="cc-income-head"><span class="cc-income-label">Covered call income</span><strong class="cc-income-value">${moneySigned(allTimeSum,'CAD')}</strong>${splitText?`<span class="cc-income-split">${esc(splitText)}</span>`:''}</div>${learn}</div><details class="cc-strategy"><summary><span class="cc-strategy-title">My strategy</span><span class="cc-strategy-tag">Credits in. Shares stay.</span></summary><ul><li>Sell calls about one month out, with strikes 6–8% above the current price.</li><li>If the stock gets within 2% of the strike, roll out to next month at a higher strike.</li><li>Only roll for a net credit, never a debit.</li><li>Never let shares get called away.</li></ul></details><p class="cc-strike-note">% To strike = How far the stock has to climb for the <u>degenerate</u> (who paid me) to make money, betting it would pass the strike before expiration.</p><p class="cc-income-line">${incomeLine}</p></section>`:'';

  host.innerHTML=`${income}<div class="cc-cards" data-scroll-region tabindex="0">${cards}</div>${histTable}`;
  try{placeCoveredCallIncome();}catch(e){}
  try{ccStrikeNoteAlign();}catch(e){}
  if(!host.dataset.ccToggle){host.dataset.ccToggle='1'; // cc115: desktop compact rows expand on click / Enter / Space
    host.addEventListener('click',e=>{
      const pb=e.target.closest('.cc-prem-toggle'); // cc159: premium-by-date dropdown; does not open/close the row
      if(pb){e.stopPropagation();const card=pb.closest('.cc-card');if(!card)return;const on=!card.classList.contains('is-prem-open');card.classList.toggle('is-prem-open',on);card.querySelectorAll('.cc-prem-toggle').forEach(b=>b.setAttribute('aria-expanded',String(on)));return;}
      const head=e.target.closest('.cc-card-head');if(!head||e.target.closest('a'))return;
      const card=head.closest('.cc-card'),b=card&&card.querySelector('.cc-toggle');if(!b||getComputedStyle(b).display==='none')return;
      const on=!card.classList.contains('is-open');card.classList.toggle('is-open',on);b.setAttribute('aria-expanded',String(on));});}
  if(!host.dataset.ccHist){host.dataset.ccHist='1';host.addEventListener('click',e=>{const b=e.target.closest('.cc-hist-toggle');if(!b)return;const sec=b.closest('.cc-history');const on=!sec.classList.contains('is-open');CC_HIST_OPEN=on;sec.classList.toggle('is-open',on);b.setAttribute('aria-expanded',String(on));const body=sec.querySelector('.cc-hist-body');if(body)body.hidden=!on;});}
  try{paintCoveredCallLive();}catch(e){}
}
function ccDaysLeft(exp){ // cc124: days to expiration, counted from today's date in Pacific time
  const m=/^(\d{4})-(\d{2})-(\d{2})/.exec(String(exp||''));if(!m)return '—';
  const t=new Intl.DateTimeFormat('en-CA',{timeZone:'America/Vancouver',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date()).split('-').map(Number);
  const d=Math.round((Date.UTC(+m[1],m[2]-1,+m[3])-Date.UTC(t[0],t[1]-1,t[2]))/864e5);return d<0?'Expired':d+'d';
}
function paintCoveredCallLive(){
  document.querySelectorAll('#covered-calls .cc-card [data-cc-field="days"] b').forEach(b=>{const c=b.closest('.cc-card');const v=ccDaysLeft(c&&c.dataset.ccExpiry);if(b.textContent!==v)b.textContent=v;});
  const cards=document.querySelectorAll('#covered-calls .cc-card[data-cc-underlying]');
  if(!cards.length)return;
  for(const card of cards){
    if(!card)continue;
    try{
      const under=card.getAttribute('data-cc-underlying')||'';
      const strikeRaw=card.getAttribute('data-cc-strike');
      const strike=strikeRaw?Number(strikeRaw):NaN;
      const expiry=card.getAttribute('data-cc-expiry')||'';
      const exdiv=card.getAttribute('data-cc-exdiv')||'';
      const days=daysRemainingToExpiry(expiry);
      const daysEl=card.querySelector('[data-cc-field="days"] strong');
      if(daysEl) daysEl.textContent=days==null?'—':(days<0?'Expired':(days+' day'+(days===1?'':'s')));
      const live=liveUnderlyingPrice(under);
      const underEl=card.querySelector('[data-cc-field="underlying"] strong');
      if(underEl) underEl.textContent=live?money(live.price,live.currency):'—';
      const mEl=card.querySelector('[data-cc-field="moneyness"] strong');
      const moneyNess=(live&&Number.isFinite(strike))?callMoneyness(live.price,strike):null;
      if(mEl) mEl.textContent=moneyNess?moneyNess.label:'—';
      const dEl=card.querySelector('[data-cc-field="dist"]');
      if(dEl){const d=ccDistance(live&&live.price,strike);dEl.querySelector('b').textContent=d.text;dEl.dataset.ccDist=d.cls;dEl.title=d.title;}
      try{updateCcOtmBadges();}catch(e){}
      const earlyEl=card.querySelector('[data-cc-field="early"] strong');
      const early=!!(exdiv&&moneyNess&&moneyNess.side==='ITM');
      if(earlyEl) earlyEl.textContent=early?'ITM into an ex-div before expiry':'—';
    }catch(e){}
  }
}
async function loadCoveredCalls(){
  try{
    const r=await fetch('/data/covered-calls.json',{cache:'no-store'});
    if(!r.ok)throw Error('unavailable');
    const data=await r.json();
    renderCoveredCalls(data||{updated_at:null,positions:[]});
  }catch(e){
    renderCoveredCalls({updated_at:null,positions:[],_failed:true});
  }
}
loadCoveredCalls();

// PNL strip: live feed (Render JSON API, no redeploy) with same-origin fallback.
// Regular session → Daily PNL. Market closed → Since Nov 9 inception P&L (same spot).
const FX_FALLBACK=1.4123;
const DONUT_PALETTE=['#00dca6','#49ffd0','#0daa96','#7af5be','#29b9c8','#52d878','#a6dc63','#73bcac','#1bdbb4','#74f3df','#97c7a0','#40f1bc'];
const PNL_CACHE_KEY='sff-pnl-live-v1';
function readCachedPnl(){
  try{
    const raw=localStorage.getItem(PNL_CACHE_KEY);
    if(!raw)return null;
    const d=JSON.parse(raw);
    if(d&&(d.market_value_cad!=null||(Array.isArray(d.holdings_cad)&&d.holdings_cad.length)))return d;
  }catch(e){}
  return null;
}
function writeCachedPnl(data){
  try{
    if(preferredLiveTotal(data)!=null) localStorage.setItem(PNL_CACHE_KEY,JSON.stringify(data));
  }catch(e){}
}
function sumHoldingsCad(data){
  const rows=data&&Array.isArray(data.holdings_cad)?data.holdings_cad:[];
  let t=0,n=0;
  for(const r of rows){
    const v=Number(r&&r.market_value_cad);
    if(!Number.isFinite(v))continue;
    t+=v;n++;
  }
  return n?Math.round(t*100)/100:null;
}
function preferredLiveTotal(data){
  const fromHoldings=sumHoldingsCad(data);
  if(fromHoldings!=null)return fromHoldings;
  return liveMarketValue(data);
}
function lastGoodPnl(data){
  if(preferredLiveTotal(data)!=null)return data;
  if(typeof lastPnlData!=='undefined'&&preferredLiveTotal(lastPnlData)!=null)return lastPnlData;
  const cached=readCachedPnl();
  if(preferredLiveTotal(cached)!=null)return cached;
  return null;
}
function liveAsOfText(data){
  if(!data||preferredLiveTotal(data)==null)return '';
  if(data.updated_et)return 'LIVE · '+String(data.updated_et);
  if(data.price_as_of)return 'LIVE · '+String(data.price_as_of);
  return 'LIVE';
}
function applyLiveHoldingsToState(s,data){
  if(!s||!Array.isArray(s.holdings))return s;
  const rows=data&&Array.isArray(data.holdings_cad)?data.holdings_cad:null;
  if(rows&&rows.length){
    const by=new Map();
    for(const r of rows){
      const sym=displayTicker(r&&r.symbol);
      const v=Number(r&&r.market_value_cad);
      if(!sym||!Number.isFinite(v))continue;
      by.set(sym,v);
    }
    if(by.size){
      const holdings=s.holdings.map(h=>{
        const t=displayTicker(h.symbol);
        return by.has(t)?{...h,value_cad:by.get(t)}:h;
      });
      const total=holdings.reduce((a,h)=>a+(Number(h.value_cad)||0),0);
      const withW=holdings.map(h=>({...h,weight_cad:total?(Number(h.value_cad)||0)/total:0}));
      const sectors={};
      for(const h of withW){const sec=h.sector||'Other';sectors[sec]=(sectors[sec]||0)+(h.weight_cad||0)}
      const mv=preferredLiveTotal(data);
      const valuation={...(s.valuation||{}),fx_cad_per_usd:effectiveFx(data)};
      if(mv!=null)valuation.total_cad=mv;
      else if(total)valuation.total_cad=Math.round(total*100)/100;
      return {...s,holdings:withW,sectors,valuation};
    }
  }
  return applyLiveFxToState(s,effectiveFx(data));
}

function readLiveFx(data){
  const n=data&&data.fx_cad_per_usd!=null?Number(data.fx_cad_per_usd):NaN;
  return Number.isFinite(n)&&n>0?n:null;
}
function effectiveFx(data){
  const live=readLiveFx(data);
  if(live!=null)return live;
  return FX_FALLBACK;
}
function liveDividendNote(note,fx){
  if(!note)return note;
  const rate=Number.isFinite(fx)?Number(fx).toFixed(4):String(FX_FALLBACK);
  return String(note).replace(/FX\s+\d+(?:\.\d+)?/gi,'FX '+rate);
}
function dividendRateNative(h,fx){
  // USD-paid names (e.g. SOBO) bake a CAD annual rate at 1.4123; rebuild from the US$ amount.
  const note=String(h&&h.dividend_note||'');
  const m=note.match(/US\$([0-9]+(?:\.[0-9]+)?)/i);
  if(m&&Number.isFinite(fx))return Number(m[1])*fx;
  return Number(h&&h.annual_rate_native)||0;
}
function applyLiveFxToState(s,fx){
  if(!s||!Array.isArray(s.holdings)||!Number.isFinite(fx)||fx<=0)return s;
  const holdings=s.holdings.map(h=>{
    const native=Number(h.value_native??h.planned_capital_native);
    let cad;
    if(h.currency==='USD'&&Number.isFinite(native)) cad=native*fx;
    else if(h.value_cad!=null&&Number.isFinite(Number(h.value_cad))) cad=Number(h.value_cad);
    else cad=Number.isFinite(native)?native:0;
    const note=h.dividend_note?liveDividendNote(h.dividend_note,fx):h.dividend_note;
    return {...h,value_cad:cad,dividend_note:note};
  });
  const total=holdings.reduce((a,h)=>a+(Number(h.value_cad)||0),0);
  const withW=holdings.map(h=>({...h,weight_cad:total?(Number(h.value_cad)||0)/total:0}));
  const sectors={};
  for(const h of withW){
    const sec=h.sector||'Other';
    sectors[sec]=(sectors[sec]||0)+(h.weight_cad||0);
  }
  const valuation={...(s.valuation||{}),fx_cad_per_usd:fx};
  return {...s,holdings:withW,sectors,valuation};
}
function formatFxAsOf(asof){
  if(!asof)return '';
  const raw=String(asof);
  const t=Date.parse(raw);
  if(Number.isFinite(t)) return date(raw);
  return raw;
}
function paintFxCard(data,fx){
  const el=$('fx');
  if(el) el.textContent=Number.isFinite(fx)?fx.toFixed(5):'Unavailable';
  const basis=$('fx-basis'); if(!basis)return;
  if(readLiveFx(data)!=null){
    const bits=['Live USD/CAD'];
    if(data.fx_source) bits.push(String(data.fx_source));
    const asof=formatFxAsOf(data.fx_as_of);
    if(asof) bits.push(asof);
    basis.textContent=bits.join(' · ');
  }else{
    basis.textContent='Fallback rate 1.4123 · live FX unavailable';
  }
}
function paintLiveFx(data){
  const fx=effectiveFx(data);
  paintFxCard(data,fx);
  try{paintDividendsReceived();}catch(e){}
  try{if(LAST_STATE) LAST_STATE=applyLiveHoldingsToState(LAST_STATE,data);}catch(e){if(LAST_STATE) LAST_STATE=applyLiveFxToState(LAST_STATE,fx);}
  const rateEl=$('fx-rate-value'); if(rateEl) rateEl.textContent=fx.toFixed(4);
  const s=LAST_STATE;
  if(!s||!Array.isArray(s.holdings))return;
  for(const h of s.holdings){
    const t=displayTicker(h.symbol);
    if(!t)continue;
    const w2=h.weight_cad==null?'—':(h.weight_cad*100).toFixed(2)+'%';
    const w1=h.weight_cad==null?'—':(h.weight_cad*100).toFixed(1)+'%';
    document.querySelectorAll('td[data-weight-symbol], span[data-weight-symbol]').forEach(el=>{
      if(!el||el.getAttribute('data-weight-symbol')!==t)return;
      if(el.tagName==='TD') el.textContent=w2;
      else el.textContent=w1;
    });
    document.querySelectorAll('[data-popup-weight-symbol]').forEach(el=>{
      if(el&&el.getAttribute('data-popup-weight-symbol')===t) el.textContent='Weight: '+w2;
    });
    document.querySelectorAll('[data-popup-cad-symbol]').forEach(el=>{
      if(el&&el.getAttribute('data-popup-cad-symbol')===t) el.textContent='CAD equivalent: '+money(h.value_cad);
    });
    if(h.dividend_note){
      document.querySelectorAll('[data-div-note-symbol]').forEach(el=>{
        if(el&&el.getAttribute('data-div-note-symbol')===t) el.textContent=h.dividend_note;
      });
    }
  }
}

const PNL_LIVE='https://saulfinance-pnl.onrender.com/daily-pnl.json';
const PNL_SEED='https://raw.githubusercontent.com/maxcrypto28-cell/saulfinance-site/pnl-data/data/daily-pnl.json';
const PNL_FALLBACK='/data/daily-pnl.json';
const INCEPTION_FALLBACK='/data/inception.json';
const INCEPTION_DEFAULT={inception_date:'2026-11-09',label:'Since Nov 9',start_value_cad:114897.09};
let INCEPTION=INCEPTION_DEFAULT;
const TSX_EARLY_CLOSES=new Set(['2026-12-24','2027-12-24']);
function combinedSessionCloseMs(sess){
  // cc154: P&L headline follows the combined NYSE+TSX session: open until the
  // later of the two closes (e.g. NYSE 13:00 early close, TSX still to 16:00 ET).
  // TSX closes early (13:00 ET) only on Christmas Eve (TMX calendar).
  if(!sess)return null;
  const label=String(sess[1]||''), ymd=etYmd(sess[0]);
  const nyse=/NYSE/.test(label)?sessionCloseMs(sess[0]):null;
  const tsx=/TSX/.test(label)?sess[0]+(TSX_EARLY_CLOSES.has(ymd)?3.5:6.5)*3600*1000:null;
  return Math.max(nyse??-Infinity,tsx??-Infinity);
}
// cc156: desktop — the Canadian-market tag sits in the open space under the '1 · Holdings' tab, with 'Still open' beneath it.
function placeCaSessionNote(){
  const note=document.getElementById('ca-session-note');
  if(!note||note.hidden)return;
  const header=document.querySelector('.site-header');
  const tab=document.querySelector('.topnav button');
  const strip=document.getElementById('daily-pnl-strip-header');
  if(!header||!tab||!strip)return;
  const hr=header.getBoundingClientRect(),tr=tab.getBoundingClientRect(),sr=strip.getBoundingClientRect();
  // cc159: only beside the Holdings-page Daily PNL pill; off on pages where it isn't shown.
  const off=!(sr.width>0&&sr.height>0&&strip.offsetParent);note.classList.toggle('is-off',off);if(off)return;
  // Centre under the tab, but keep clear of the Daily PNL pill on the right and the 'Rev the Car' caption on the left.
  const rev=[...document.querySelectorAll('.site-header span')].find(e=>/^Rev the Car/.test(e.textContent||''));
  const rr=rev&&rev.offsetParent?rev.getBoundingClientRect():null;
  const w=note.offsetWidth,right=sr.left-12;
  let top=tr.bottom+8,left=Math.min(tr.left+tr.width/2-w/2,right-w);
  if(rr&&left<rr.right+8&&top<rr.bottom+6){top=Math.max(top,rr.bottom+8);}
  left=Math.max(hr.left+16,left);
  note.style.left=Math.round(left-hr.left)+'px';
  note.style.top=Math.round(top-hr.top)+'px';
}
function paintCaSessionNote(show){
  const header=document.querySelector('.site-header');
  if(!header)return;
  let note=document.getElementById('ca-session-note');
  if(show&&!note){
    note=document.createElement('div');note.id='ca-session-note';note.className='ca-session-note';
    note.innerHTML='<span class="ca-session-tag"><img class="ca-session-flag" src="/assets/canada-flag-v1.svg" alt="" width="20" height="10">Canadian market</span><span class="ca-session-open">Still open</span>';
    header.appendChild(note);
    window.addEventListener('resize',()=>{try{placeCaSessionNote();}catch(e){}});
  }
  if(!note)return;
  note.hidden=!show;
  document.documentElement.classList.toggle('has-ca-session-note',!!show);
  if(show)placeCaSessionNote();
}
function tsxOnlySession(now=clockNow()){
  // cc155: true while the TSX is in session but the NYSE is not (NYSE early close or US holiday).
  try{
    if(!pnlMarketOpen(now))return false;
    const sess=findSessionOnYmd(etYmd(now));
    if(!sess)return false;
    const label=String(sess[1]||'');
    if(!/TSX/.test(label))return false;
    if(!/NYSE/.test(label))return true;
    return now>=sessionCloseMs(sess[0]);
  }catch(e){return false;}
}
function pnlMarketOpen(now=clockNow()){
  // Open while either market is in its regular session (NYSE, TSX, or both).
  if(findCurrentClose(now))return true;
  try{
    if(now<OPEN_CALENDAR.start||now>OPEN_CALENDAR.end)return false;
    const sess=findSessionOnYmd(etYmd(now));
    if(!sess)return false;
    const close=combinedSessionCloseMs(sess);
    return now>=sess[0]&&close!=null&&now<close;
  }catch(e){return false;}
}

const LIVE_WAIT_TRACK='<span class="pnl-loader-track" aria-hidden="true"><span class="pnl-loader-swipe"><span class="pnl-loader-bar"></span></span></span>';
const LIVE_WAIT_HTML='<span class="pnl-loader" role="status">'+LIVE_WAIT_TRACK+'<span class="pnl-loader-label">Page loading…</span></span>';
const LIVE_WAIT_COMPACT='<span class="pnl-loader is-compact" aria-hidden="true">'+LIVE_WAIT_TRACK+'</span>';
const LIVE_WAIT_MS=8000;
let liveWaitOn=false;
let liveWaitTimer=0;
function hasLivePnl(data){
  try{
    if(typeof lastGoodPnl==='function'&&lastGoodPnl(data))return true;
  }catch(e){}
  return !!(data&&(data.day_change_cad!=null||(data.indexes&&data.indexes.length)));
}
function clearLiveWait(el){
  if(!el)return;
  el.classList.remove('is-live-wait');
  el.removeAttribute('aria-busy');
}
function fillLiveWait(el){
  if(!el)return;
  el.classList.add('is-live-wait');
  el.setAttribute('aria-busy','true');
  // cc145: headline Daily P&L uses a transform-swept green bar + 'Page loading…' (CSS only; still moves under reduced motion)
  if(el.classList.contains('daily-pnl-value')) el.innerHTML=LIVE_WAIT_HTML;
  else el.innerHTML=LIVE_WAIT_COMPACT;
}
function applyLiveWaitTimeout(){
  document.querySelectorAll('.daily-pnl-value.is-live-wait').forEach(el=>{clearLiveWait(el);el.textContent='—';});
  document.querySelectorAll('.header-holdings-pnl.is-live-wait').forEach(el=>{clearLiveWait(el);el.hidden=true;el.textContent='';});
  document.querySelectorAll('.all-time-pnl.is-live-wait, .day-pct.is-live-wait').forEach(el=>{clearLiveWait(el);el.textContent='—';});
  document.querySelectorAll('.ticker-px.is-live-wait').forEach(el=>{clearLiveWait(el);el.textContent='';});
  document.querySelectorAll('.donut-center-value.is-live-wait').forEach(el=>{clearLiveWait(el);el.textContent='—';});
  document.querySelectorAll('.index-strip.is-live-wait').forEach(el=>{
    clearLiveWait(el);
    el.hidden=true;
    el.innerHTML='';
    el.removeAttribute('aria-label');
  });
}
function beginLiveWait(){
  if(hasLivePnl(typeof lastPnlData!=='undefined'?lastPnlData:null))return;
  liveWaitOn=true;
  document.querySelectorAll('.daily-pnl-value').forEach(fillLiveWait);
  const headerPnl=document.querySelector('.header-holdings-pnl');
  if(headerPnl&&window.matchMedia('(min-width:1024px)').matches){
    headerPnl.hidden=false;
    fillLiveWait(headerPnl);
  }
  document.querySelectorAll('.all-time-pnl[data-all-time-symbol]').forEach(fillLiveWait);
  document.querySelectorAll('.day-pct[data-day-pct-symbol]').forEach(fillLiveWait);
  document.querySelectorAll('.ticker-px[data-ticker-px-symbol]').forEach(fillLiveWait);
  document.querySelectorAll('.donut-center-value').forEach(el=>{
    if(!el.textContent||el.textContent==='—'||el.classList.contains('is-live-wait')) fillLiveWait(el);
  });
  document.querySelectorAll('.index-strip').forEach(el=>{
    el.hidden=false;
    el.classList.add('is-live-wait');
    el.setAttribute('aria-busy','true');
    el.setAttribute('aria-label','Loading index levels');
    el.innerHTML='<span class="index-kicker">Indexes</span>'+LIVE_WAIT_COMPACT;
  });
  clearTimeout(liveWaitTimer);
  liveWaitTimer=setTimeout(()=>{
    if(!liveWaitOn)return;
    liveWaitOn=false;
    applyLiveWaitTimeout();
  },LIVE_WAIT_MS);
}
function endLiveWait(){
  liveWaitOn=false;
  clearTimeout(liveWaitTimer);
}

function setPnlStripVisible(show){
  const els=[...document.querySelectorAll('.daily-pnl-strip')];
  for(const el of els){
    if(!el)continue;
    el.hidden=!show;
    if(!show){
      el.classList.remove('pnl-up','pnl-down');
      const label=el.querySelector('.daily-pnl-label');
      const value=el.querySelector('.daily-pnl-value');
      const face=el.querySelector('.daily-pnl-face');
      const meta=el.querySelector('.daily-pnl-meta');
      const sinceEl=el.querySelector('.daily-pnl-since');
      if(label)label.textContent='';
      if(value)value.textContent='';
      if(face)face.innerHTML='';
      if(meta)meta.textContent='';
      if(sinceEl){sinceEl.hidden=true;sinceEl.textContent='';sinceEl.classList.remove('since-up','since-down');}
    }
  }
  document.querySelectorAll('.daily-pnl-hot').forEach(el=>{
    if(!el)return;
    if(!show){el.hidden=true;el.textContent='';}
  });
  document.querySelectorAll('.daily-pnl-streak').forEach(el=>{
    if(!el)return;
    if(!show){el.hidden=true;el.textContent='';el.removeAttribute('aria-label');}
  });
  if(!show){
    const headerPnl=document.querySelector('.header-holdings-pnl');
    if(headerPnl){headerPnl.hidden=true;headerPnl.textContent='';}
  }
}
async function loadInception(){
  try{
    const r=await fetch(`${INCEPTION_FALLBACK}?t=${Date.now()}`,{cache:'no-store'});
    if(!r.ok)throw Error('HTTP '+r.status);
    const j=await r.json();
    if(j&&j.start_value_cad!=null) INCEPTION={...INCEPTION_DEFAULT,...j};
  }catch(e){ /* keep default */ }
}
function sinceFromData(data){
  if(data&&data.since_cad!=null&&!Number.isNaN(Number(data.since_cad))){
    return {cad:Number(data.since_cad), pct:data.since_pct!=null?Number(data.since_pct):null};
  }
  const start=Number(data?.inception_start_cad ?? INCEPTION.start_value_cad);
  const mv=data&&data.market_value_cad!=null?Number(data.market_value_cad):null;
  if(mv==null||!start)return null;
  const cad=mv-start;
  return {cad, pct:(cad/start)*100};
}
function pnlFace(positive){
  // Inline SVG so fill color is reliable (not emoji).
  if(positive)return '<svg class="pnl-face" viewBox="0 0 16 16" width="1em" height="1em" aria-hidden="true"><circle cx="8" cy="8" r="7" fill="none" stroke="currentColor" stroke-width="1.5"/><circle cx="5.5" cy="6.5" r="1" fill="currentColor"/><circle cx="10.5" cy="6.5" r="1" fill="currentColor"/><path d="M4.5 9.5c1.2 2 5.8 2 7 0" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/></svg>';
  return '<svg class="pnl-face" viewBox="0 0 16 16" width="1em" height="1em" aria-hidden="true"><circle cx="8" cy="8" r="7" fill="none" stroke="currentColor" stroke-width="1.5"/><circle cx="5.5" cy="6.5" r="1" fill="currentColor"/><circle cx="10.5" cy="6.5" r="1" fill="currentColor"/><path d="M4.5 11.5c1.2-2 5.8-2 7 0" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/></svg>';
}
function formatPnl(cad,pct){
  if(cad==null||Number.isNaN(Number(cad)))return '—';
  const n=Number(cad), sign=n>0?'+':(n<0?'':''); // zero still gets + below
  const signed=(n>=0?'+':'')+Math.abs(n).toLocaleString('en-CA',{style:'currency',currency:'CAD',minimumFractionDigits:0,maximumFractionDigits:0}).replace('CA$','$');
  // en-CA currency may be "$1,240"; ensure leading sign
  const dollar=(n>0?'+':n<0?'−':'+')+'$'+Math.abs(Math.round(n)).toLocaleString('en-CA');
  let pctPart='';
  if(pct!=null&&!Number.isNaN(Number(pct))){
    const p=Number(pct);
    pctPart=', '+(p>0?'+':p<0?'':'+')+p.toFixed(1)+'%';
  }
  return dollar+pctPart;
}
function fetchWithTimeout(url, opts={}, ms=5000){
  const ctrl=new AbortController();
  const t=setTimeout(()=>ctrl.abort(),ms);
  return fetch(url,{...opts,signal:ctrl.signal}).finally(()=>clearTimeout(t));
}
function pnlPayloadUseful(data){
  try{
    if(!data||typeof data!=='object')return false;
    if(typeof preferredLiveTotal==='function'&&preferredLiveTotal(data)!=null)return true;
    if(data.since_cad!=null&&Number.isFinite(Number(data.since_cad)))return true;
    if(data.day_change_cad!=null&&Number.isFinite(Number(data.day_change_cad)))return true;
  }catch(e){}
  return false;
}
function isStaleNov9Fallback(data){
  // The copy baked into main is the Nov 9 session print and must never
  // be used as the live fund total (it has no market_value_cad).
  try{
    if(!data)return false;
    if(typeof preferredLiveTotal==='function'&&preferredLiveTotal(data)!=null)return false;
    return String(data.date||'')==='2026-11-09';
  }catch(e){return false;}
}
async function fetchPnlSource(url, ms=5000){
  const r=await fetchWithTimeout(url,{cache:'no-store',mode:'cors'},ms);
  if(!r.ok)throw Error('HTTP '+r.status);
  return await r.json();
}
async function fetchPnlJson(){
  const bust='t='+Date.now();
  const take=async(url,ms)=>{
    const data=await fetchPnlSource(url,ms);
    if(!pnlPayloadUseful(data)||isStaleNov9Fallback(data)) throw Error('unusable');
    return data;
  };
  const firstUseful=promises=>new Promise(resolve=>{
    let left=promises.length;
    const one=p=>p.then(d=>{
      if(d){resolve(d);return;}
      if(--left===0)resolve(null);
    },()=>{ if(--left===0)resolve(null); });
    for(const p of promises) one(p);
  });
  // Prefer the live API. If it hangs (cold Render boot) or returns an
  // empty default, use the CORS-open pnl-data seed after 4s / immediately
  // on failure. Never use the baked Nov 9 file for the fund total.
  let seedStarted=false, cancelled=false;
  const liveP=take(`${PNL_LIVE}?${bust}`,20000).catch(()=>null);
  const startSeed=()=>{
    if(seedStarted||cancelled)return Promise.resolve(null);
    seedStarted=true;
    return take(`${PNL_SEED}?${bust}`,8000).catch(()=>null);
  };
  const seedP=new Promise(resolve=>{
    const t=setTimeout(()=>startSeed().then(resolve),4000);
    liveP.then(d=>{
      if(d){cancelled=true;clearTimeout(t);resolve(null);return;}
      clearTimeout(t);
      startSeed().then(resolve);
    });
  });
  const data=await firstUseful([liveP, seedP]);
  if(data){
    if(preferredLiveTotal(data)!=null){writeCachedPnl(data);lastPnlData=data;}
    return data;
  }
  try{
    const local=await take(`${PNL_FALLBACK}?${bust}`,5000);
    if(preferredLiveTotal(local)!=null){writeCachedPnl(local);lastPnlData=local;}
    return local;
  }catch(e){}
  return lastGoodPnl(null);
}

let lastPnlData=null, lastPnlOpen=null;
function formatHotPct(p){
  const n=Number(p);
  if(!Number.isFinite(n))return '';
  return (n>0?'+':n<0?'':'')+n.toFixed(1)+'%';
}
function bestPerformers(data){
  const rows=data&&Array.isArray(data.holdings_day_pct)?data.holdings_day_pct:[];
  let best=0, winners=[];
  for(const r of rows){
    const p=Number(r&&r.pct);
    const s=displayTicker(r&&r.symbol);
    if(!s||!Number.isFinite(p)||p<=0)continue;
    if(p>best){best=p;winners=[{symbol:s,pct:p}];}
    else if(p===best)winners.push({symbol:s,pct:p});
  }
  if(winners.length)return winners;
  // Last completed session, persisted on the feed for restart/close.
  const bp=data&&data.best_performer;
  const p=Number(bp&&bp.pct);
  const s=displayTicker(bp&&bp.symbol);
  if(s&&Number.isFinite(p)&&p>0)return [{symbol:s,pct:p}];
  return winners;
}

function formatIndexLevel(n, label){
  const x=Number(n);
  if(!Number.isFinite(x))return '—';
  const digits=label==='S&P'?2:0;
  return x.toLocaleString('en-US',{minimumFractionDigits:digits,maximumFractionDigits:digits});
}
function formatIndexPct(p){
  const n=Number(p);
  if(!Number.isFinite(n))return '';
  return (n>0?'+':n<0?'':'')+n.toFixed(2)+'%';
}

function paintDayPct(data=lastPnlData){
  const cells=[...document.querySelectorAll('.day-pct[data-day-pct-symbol]')];
  if(!cells.length)return;
  const rows=data&&Array.isArray(data.holdings_day_pct)?data.holdings_day_pct:[];
  const bySym=new Map();
  for(const r of rows){
    const s=displayTicker(r&&r.symbol);
    const p=Number(r&&r.pct);
    if(!s||!Number.isFinite(p))continue;
    bySym.set(s,p);
  }
  for(const el of cells){
    if(!el)continue;
    el.classList.remove('day-pct-up','day-pct-down','day-pct-flat','day-pct-hot');
    el.removeAttribute('title');
    el.removeAttribute('aria-label');
    const sym=el.getAttribute('data-day-pct-symbol');
    if(!bySym.has(sym)){
      if(liveWaitOn) fillLiveWait(el);
      else{clearLiveWait(el);el.textContent='–';}
      el.removeAttribute('aria-label');
      continue;
    }
    const p=bySym.get(sym);
    clearLiveWait(el);
    el.textContent=formatHotPct(p);
    if(p>0)el.classList.add('day-pct-up');
    else if(p<0)el.classList.add('day-pct-down');
    else el.classList.add('day-pct-flat');
    el.setAttribute('aria-label',`${sym} daily P&L ${formatHotPct(p)}. Stock performance`);
  }
}

function formatAllTimePct(p){
  const n=Number(p);
  if(!Number.isFinite(n))return '';
  return (n>0?'+':'')+n.toFixed(2)+'%';
}
function paintAllTimePnl(data=lastPnlData){
  try{
    const cells=[...document.querySelectorAll('.all-time-pnl[data-all-time-symbol]')];
    if(!cells.length)return;
    const src=typeof lastGoodPnl==='function'?lastGoodPnl(data):data;
    const rows=src&&Array.isArray(src.holdings_cad)?src.holdings_cad:[];
    const bySym=new Map();
    for(const r of rows){
      if(!r)continue;
      const s=typeof displayTicker==='function'?displayTicker(r.symbol):String(r.symbol||'');
      if(!s)continue;
      const cad=r.all_time_pnl_cad!=null?Number(r.all_time_pnl_cad):NaN;
      const pct=r.all_time_pnl_pct!=null?Number(r.all_time_pnl_pct):NaN;
      if(!Number.isFinite(cad)||!Number.isFinite(pct))continue;
      bySym.set(s,{cad,pct});
    }
    for(const el of cells){
      if(!el)continue;
      el.classList.remove('all-time-up','all-time-down','all-time-flat');
      el.removeAttribute('title');
      el.removeAttribute('aria-label');
      const sym=el.getAttribute('data-all-time-symbol');
      const rec=sym?bySym.get(sym):null;
      if(!rec){
        if(liveWaitOn) fillLiveWait(el);
        else{clearLiveWait(el);el.textContent='—';}
        continue;
      }
      const dollar=typeof moneySigned==='function'?moneySigned(rec.cad,'CAD'):'';
      const pct=formatAllTimePct(rec.pct);
      if(!dollar||dollar==='—'||!pct){
        if(liveWaitOn) fillLiveWait(el);
        else{clearLiveWait(el);el.textContent='—';}
        continue;
      }
      clearLiveWait(el);
      el.innerHTML=`<span class="all-time-cad">${esc(dollar)}</span><span class="all-time-pct">${esc(pct)}</span>`;
      el.classList.add(rec.cad>0?'all-time-up':rec.cad<0?'all-time-down':'all-time-flat');
      el.setAttribute('aria-label',`${sym} all-time P&L ${dollar} ${pct}`);
    }
  }catch(e){}
}
function formatLivePrice(price){
  const n=Number(price);
  if(!Number.isFinite(n))return '';
  return '$'+n.toLocaleString('en-CA',{minimumFractionDigits:2,maximumFractionDigits:2});
}

function paintLivePrices(data=lastPnlData){
  const cells=[...document.querySelectorAll('.ticker-px[data-ticker-px-symbol]')];
  if(!cells.length)return;
  const src=lastGoodPnl(data);
  const prices=src&&Array.isArray(src.holdings_price_native)?src.holdings_price_native:[];
  const byPx=new Map();
  for(const r of prices){
    const s=displayTicker(r&&r.symbol);
    const p=Number(r&&r.price);
    if(!s||!Number.isFinite(p))continue;
    byPx.set(s,p);
  }
  const pcts=src&&Array.isArray(src.holdings_day_pct)?src.holdings_day_pct:[];
  const byPct=new Map();
  for(const r of pcts){
    const s=displayTicker(r&&r.symbol);
    const p=Number(r&&r.pct);
    if(!s||!Number.isFinite(p))continue;
    byPct.set(s,p);
  }
  for(const el of cells){
    if(!el)continue;
    el.classList.remove('px-up','px-down','px-flat');
    el.removeAttribute('title');
    const sym=el.getAttribute('data-ticker-px-symbol');
    if(!byPx.has(sym)){
      if(liveWaitOn) fillLiveWait(el);
      else{clearLiveWait(el);el.textContent='';}
      continue;
    }
    clearLiveWait(el);
    el.textContent=formatLivePrice(byPx.get(sym));
    const pct=byPct.has(sym)?byPct.get(sym):null;
    if(pct!=null&&pct>0)el.classList.add('px-up');
    else if(pct!=null&&pct<0)el.classList.add('px-down');
    else el.classList.add('px-flat');
  }
}

function indexAveragePct(data){
  const rows=data&&Array.isArray(data.indexes)?data.indexes:[];
  const pcts=[];
  for(const r of rows){
    const p=Number(r&&r.change_pct);
    if(Number.isFinite(p))pcts.push(p);
  }
  if(!pcts.length)return null;
  return pcts.reduce((a,b)=>a+b,0)/pcts.length;
}
function formatVsSpread(n){
  if(!Number.isFinite(n))return '';
  return (n>0?'+':n<0?'':'')+n.toFixed(2)+'%';
}
function vsCompare(data){
  // Always day % vs the average of the index day %s, even after the close
  // when the middle card shows Since Nov 9. Apples to apples.
  const day=data&&data.day_change_pct!=null?Number(data.day_change_pct):NaN;
  const avg=indexAveragePct(data);
  if(!Number.isFinite(day)||avg==null||!Number.isFinite(avg))return null;
  const spread=day-avg;
  const dir=spread>0?'up':spread<0?'down':'flat';
  return {day,avg,spread,dir};
}
/* cc241: red-day Sun Tzu line. Shown under the Daily P&L / Last session line, above "Best performer OTD",
   when the live S&P 500 daily change <= -1.5% OR the live SFF daily P&L % <= -1.5% (same feed values the page shows).
   Hidden (no space) otherwise. ?redday=1 forces it visible for QA, ?redday=0 forces it hidden.
   CSS media queries (width + height) hide it entirely at resolutions where it would not fit cleanly. */
const RED_DAY_TEXT='Throw your soldiers into positions whence there is no escape, and they will prefer death to flight. \u2014 Sun Tzu';
function redDayDebug(){try{const v=new URLSearchParams(location.search).get('redday');return v==null?null:(v==='1'||v==='on'||v==='true');}catch(e){return null;}}
function redDayQualifies(data){
  const rows=data&&Array.isArray(data.indexes)?data.indexes:[];
  const sp=rows.find(r=>r&&(r.symbol==='^GSPC'||r.label==='S&P'));
  const spPct=sp&&sp.change_pct!=null?Number(sp.change_pct):NaN;
  const sff=data&&data.day_change_pct!=null?Number(data.day_change_pct):NaN;
  return (Number.isFinite(spPct)&&spPct<=-1.5)||(Number.isFinite(sff)&&sff<=-1.5);
}
function paintRedDayLine(data=lastPnlData){
  const dbg=redDayDebug();
  const show=dbg==null?redDayQualifies(data):dbg;
  // cc242: the Sun Tzu quote lives only with the knight (it fades in above his head when the battle video ends).
  document.querySelectorAll('.red-day-line').forEach(e=>e.remove());
  try{paintKnight(show);}catch(e){}
}
/* cc242: Black Knight vs Soldier — Max's Grok Imagine clip (assets/knight/knight-battle.webm|mp4, muted, 15 s, no loop) standing on the
   green top border of The Machine panel (desktop >=1024px, red days only). Paused on frame 1 with a "Click for battle" button; click plays
   it once, it holds on the last frame, and on 'ended' the Sun Tzu quote fades in above the knight's head. If the knight + quote would touch
   any header element at the current size, both are hidden together. */
const KNIGHT_VIDEO={webm:'/assets/knight/knight-battle.webm?v=cc248',mp4:'/assets/knight/knight-battle.mp4?v=cc248',poster:'/assets/knight/knight-poster.webp?v=cc248'};
let knightRedDay=true; // cc243: knight + button + quote shown every day (red-day gating removed for now); size gating only
function knightBuild(el){
  el.innerHTML='<video class="knight-video" muted playsinline preload="auto" disablepictureinpicture aria-hidden="true" tabindex="-1" poster="'+KNIGHT_VIDEO.poster+'"><source src="'+KNIGHT_VIDEO.webm+'" type="video/webm"><source src="'+KNIGHT_VIDEO.mp4+'" type="video/mp4"></video>'
   +'<button type="button" class="knight-go" aria-label="Start the knight battle animation">Click for battle</button>'
   +'<p class="knight-quote" aria-live="polite">'+esc(RED_DAY_TEXT).replace('death','<span class="kq-death">death</span>')+'</p>';
  const v=el.querySelector('video'),go=el.querySelector('.knight-go');
  v.muted=true;v.loop=false;
  const reduce=window.matchMedia('(prefers-reduced-motion:reduce)').matches;
  v.addEventListener('ended',()=>{el.classList.add('is-done');});
  go.addEventListener('click',()=>{
    el.classList.add('is-playing');
    v.playbackRate=2;v.defaultPlaybackRate=2;const pr=v.play();
    if(pr&&pr.catch)pr.catch(()=>{el.classList.remove('is-playing');});
  });
  if(reduce){ // reduced motion: no playback, show the final frame + quote
    go.hidden=true;
    const toEnd=()=>{try{v.currentTime=Math.max(0,(v.duration||15)-0.05);}catch(e){} el.classList.add('is-done','is-playing');};
    if(v.readyState>=1)toEnd();else v.addEventListener('loadedmetadata',toEnd,{once:true});
  }
}
function knightFits(el){
  // true when knight + quote clear every header element (tabs, performance pill, indexes, cat, treat, clocks, titles)
  const parts=[el.querySelector('.knight-video'),el.querySelector('.knight-quote'),el.querySelector('.knight-go')].filter(Boolean);
  const boxes=[];
  for(const p of parts){
    const q=p.getBoundingClientRect();if(q.width<=0)continue;
    if(p.classList.contains('knight-quote')){boxes.push(q);continue;}
    if(p.tagName==='VIDEO'){ // only the right-hand figure area + blank top margin matters for text, use the whole box
      boxes.push(q);continue;}
    boxes.push(q);
  }
  const sels=['.topnav button','#daily-pnl-strip-header','#daily-pnl-hot-header','#index-strip-header','.header-holdings-aside','.sff-feed-btn','img.sff-cat','.market-clock','.header-holdings-heading','.header-holdings-launch'];
  const els=[];sels.forEach(s=>document.querySelectorAll(s).forEach(e=>{const cs=getComputedStyle(e);const r=e.getBoundingClientRect();if(cs.display!=='none'&&cs.visibility!=='hidden'&&r.width>0&&r.height>0&&!e.hidden)els.push(r);}));
  const pad=2;
  return !boxes.some(b=>els.some(r=>b.right>r.left+pad&&r.right>b.left+pad&&b.bottom>r.top+pad&&r.bottom>b.top+pad));
}
// cc247: slide the whole knight scene (video + "Click for battle" + quote move together) so the button's right edge sits on the
// right edge of The Machine panel. Measured at runtime in desktop px; the button's width is remembered for when it is hidden (after the click).
let knightGoW=0;
function knightAlignRight(el){
  const panel=el.closest('.holdings-table-panel'),go=el.querySelector('.knight-go');if(!panel||!go)return;
  const pr=panel.getBoundingClientRect();if(!(pr.width>0)||!(el.offsetWidth>0))return;
  const sc=pr.width/panel.offsetWidth||1;
  const gr=go.getBoundingClientRect();
  let goRight;
  if(gr.width>0){knightGoW=gr.width/sc;goRight=gr.right;}
  else{if(!knightGoW)return;goRight=el.getBoundingClientRect().right+(6+knightGoW)*sc;}
  const d=(pr.right-goRight)/sc; // desktop px; >0 = scene must move right
  if(Math.abs(d)<0.05)return;
  const cur=parseFloat(getComputedStyle(el).right)||0;
  el.style.right=(cur-d).toFixed(2)+'px';
}
function knightLayout(){
  const el=document.getElementById('knight-anim');if(!el)return;
  const desktop=window.matchMedia('(min-width:1024px)').matches;
  const want=knightRedDay&&desktop;
  if(!want){el.hidden=true;const v=el.querySelector('video');if(v&&!v.paused)v.pause();return;}
  if(!el.dataset.kb){el.dataset.kb='1';knightBuild(el);}
  el.hidden=false;el.classList.remove('kn-off');
  knightAlignRight(el); // cc247
  // the quote only needs room once it has faded in, so measure with it laid out (it is opacity 0, not display none)
  if(!knightFits(el)){el.classList.add('kn-off');const v=el.querySelector('video');if(v&&!v.paused)v.pause();}
}
function paintKnight(show){knightRedDay=true;knightLayout();setTimeout(()=>{try{knightLayout();}catch(e){}},1800);if(!window.__knightTick){window.__knightTick=setInterval(()=>{try{if(knightRedDay)knightLayout();}catch(e){}},4000);}}
let knightRz=null;
window.addEventListener('load',()=>{try{paintKnight(true);}catch(e){}});
window.addEventListener('resize',()=>{clearTimeout(knightRz);knightRz=setTimeout(()=>{try{knightLayout();}catch(e){}},150);});
function paintIndexes(data){
  const els=[...document.querySelectorAll('.index-strip')];
  if(!els.length)return;
  const rows=data&&Array.isArray(data.indexes)?data.indexes:[];
  const usable=rows.filter(r=>r&&r.label&&r.last!=null&&Number.isFinite(Number(r.last)));
  if(!usable.length){
    if(liveWaitOn){
      for(const el of els){
        if(!el)continue;
        el.hidden=false;
        el.classList.add('is-live-wait');
        el.setAttribute('aria-busy','true');
        el.setAttribute('aria-label','Loading index levels');
        el.innerHTML='<span class="index-kicker">Indexes</span>'+LIVE_WAIT_COMPACT;
      }
      return;
    }
    for(const el of els){ if(!el)continue; clearLiveWait(el); el.hidden=true; el.innerHTML=''; el.removeAttribute('aria-label'); }
    return;
  }
  const closed=data&&data.session&&data.session!=='open';
  const parts=usable.map(r=>{
    const pct=Number(r.change_pct);
    const dir=!Number.isFinite(pct)?'':(pct>0?'up':pct<0?'down':'flat');
    const pctText=formatIndexPct(pct);
    return `<div class="index-item${dir?' index-'+dir:''}"><span class="index-main"><span class="index-label">${esc(r.label)}</span><span class="index-last">${esc(formatIndexLevel(r.last,r.label))}</span></span><span class="index-pct">${esc(pctText)}</span></div>`;
  });
  const vs=vsCompare(data);
  let vsHtml='';
  let vsPhrase='';
  if(vs){
    const tip=`Daily P&L ${formatIndexPct(vs.day)} vs index average ${formatIndexPct(vs.avg)}`;
    const beat=vs.dir==='up'?'beating':vs.dir==='down'?'behind':'even with';
    vsPhrase=` Daily P&L ${beat} the index average by ${formatVsSpread(Math.abs(vs.spread)).replace(/^\+/,'')} (${tip}).`;
    vsHtml=`<span class="vs-badge vs-${vs.dir}" title="${esc(tip)}"><span class="vs-label">VS</span><span class="vs-value">${esc(formatVsSpread(vs.spread))}</span></span>`;
  }
  const note=closed?'<span class="index-asof">Close</span>':'';
  const html=`<span class="index-kicker">Indexes</span><span class="index-kicker-sff">SFF vs Indices<span class="index-fist" aria-hidden="true">🤛🏻</span></span>${vsHtml}${note}<div class="index-items">${parts.join('')}</div>`;
  const aria=(closed?'Index levels at the close':'Index levels')+vsPhrase;
  for(const el of els){
    if(!el)continue;
    clearLiveWait(el);
    el.hidden=false;
    el.innerHTML=html;
    el.classList.toggle('index-strip-close', !!closed);
    el.classList.toggle('has-vs', !!vs);
    el.setAttribute('aria-label', aria);
  }
  try{placeLandingCcLearn();}catch(e){}
}

const BRAND_EMOJI={MCD:'🍟'};
/* cc232: self-hosted circular logos for the Best performer line. Only tickers with a real file under /assets/logos/ are listed; missing names render no logo. */
const HOLDING_LOGOS=Object.freeze({BNS:1,CM:1,CNR:1,H:1,IRM:1,KO:1,LMT:1,MCD:1,NNN:1,O:1,PEP:1,POW:1,RTX:1,RY:1,V:1,WM:1,WMT:1});
function hotLogoSrc(sym){
  const t=displayTicker(sym);
  return Object.prototype.hasOwnProperty.call(HOLDING_LOGOS,t)?`/assets/logos/${encodeURIComponent(t)}.png?v=cc232`:'';
}
const HOT_LOGO_KEEP=[];
function preloadHoldingLogos(){
  for(const t of Object.keys(HOLDING_LOGOS)){
    const src=hotLogoSrc(t);if(!src)continue;
    const im=new Image();im.src=src;HOT_LOGO_KEEP.push(im);
    const link=document.createElement('link');link.rel='preload';link.as='image';link.href=src;document.head.appendChild(link);
  }
}
preloadHoldingLogos();
function hotLogoHtml(winners){
  const seen=new Set();let html='';
  for(const w of winners||[]){
    const t=displayTicker(w&&w.symbol),src=hotLogoSrc(t);
    if(!src||seen.has(t))continue;seen.add(t);
    html+=`<img class="hot-logo" src="${esc(src)}" alt="" width="18" height="18" decoding="async">`;
  }
  return html;
}
function paintHotOtd(data=lastPnlData, marketOpen=lastPnlOpen){
  lastPnlData=data;
  lastPnlOpen=marketOpen;
  const winners=bestPerformers(data);
  const winnerSet=new Set(winners.map(w=>w.symbol));
  const brandFor=sym=>BRAND_EMOJI[sym]||'';
  const brandAll=[...new Set(winners.map(w=>brandFor(w.symbol)).filter(Boolean))].join('');
  document.querySelectorAll('.hot-otd').forEach(el=>el.remove());
  if(winners.length){
    document.querySelectorAll('[data-hot-symbol]').forEach(el=>{
      const sym=el.getAttribute('data-hot-symbol');
      if(!winnerSet.has(sym))return;
      if(el.querySelector('.hot-otd'))return;
      const chip=el.classList.contains('sector-ticker')||!!el.closest('.sector-holdings');
      const badge=document.createElement('span');
      badge.className='hot-otd';
      badge.title='Best performer OTD';
      badge.setAttribute('aria-label','Best performer OTD');
      if(chip) badge.textContent='🔥'+brandFor(sym);
      else badge.innerHTML='🔥'+brandFor(sym)+' <span class="hot-otd-label">Best performer OTD</span>';
      el.appendChild(badge);
    });
  }
  // Visible after the close until the next regular open. Hide only when no session data exists.
  const desktop=window.matchMedia('(min-width:1024px)').matches;
  const build=withName=>{
    const items=winners.map(w=>{
      const name=withName?(desktop?holdingFullName(w.symbol):holdingShortName(w.symbol)):'';
      return name? (w.symbol+' '+name+' '+formatHotPct(w.pct)) : (w.symbol+' '+formatHotPct(w.pct));
    });
    return '🔥'+brandAll+' '+items.join(' · ')+' · Best performer OTD '+brandAll+'🔥';
  };
  // cc128: same line as HTML, ticker + company name linked to the same stockanalysis URL used by the pie / Machine ticker links
  const buildHtml=withName=>{
    const items=winners.map(w=>{
      const name=withName?(desktop?holdingFullName(w.symbol):holdingShortName(w.symbol)):'';
      const h=holdingLookup(w.symbol),url=h?stockAnalysisUrl(h):'',lbl=esc(name?(w.symbol+' '+name):w.symbol);
      return (url?`<a class="hot-link" href="${esc(url)}" target="_blank" rel="noopener">${lbl}</a>`:lbl)+'\u00a0'+esc(formatHotPct(w.pct));
    });
    return '<span class="hot-line">🔥'+hotLogoHtml(winners)+brandAll+' '+items.join(' · ')+' · Best performer OTD '+brandAll+'🔥</span>';
  };
  const nodes=[...document.querySelectorAll('.daily-pnl-hot')];
  nodes.forEach(el=>{
    if(!el)return;
    if(!winners.length){el.hidden=true;el.textContent='';el.removeAttribute('aria-label');return;}
    el.hidden=false;
    const line=build(true);
    el.innerHTML=buildHtml(true);
    el.setAttribute('aria-label',line);
  });
  if(!desktop && winners.length){
    const visible=nodes.find(el=>{
      const b=el.getBoundingClientRect();
      const cs=getComputedStyle(el);
      return !el.hidden && cs.display!=='none' && b.width>0 && b.height>0;
    });
    const probe=visible||nodes[0];
    if(probe){
      const parent=probe.parentElement;
      const cs=parent?getComputedStyle(parent):null;
      const cap=parent
        ? parent.clientWidth - parseFloat(cs.paddingLeft||0) - parseFloat(cs.paddingRight||0)
        : probe.clientWidth;
      if(probe.scrollWidth>cap+1){
        const line=build(false);
        nodes.forEach(el=>{
          el.innerHTML=buildHtml(false);
          el.setAttribute('aria-label',line);
        });
      }
    }
  }
}


window.sffForceBest=function(sym,pct){
  const saved=lastPnlData,savedOpen=lastPnlOpen;
  const p=Number(pct),t=displayTicker(sym);
  try{paintHotOtd({holdings_day_pct:[{symbol:t,pct:Number.isFinite(p)?p:1.6}]},"force");}
  finally{lastPnlData=saved;lastPnlOpen=savedOpen;}
};

function paintDonutSlices(s){
  const host=document.querySelector('#native-holdings .allocation-overview');
  const svg=host&&host.querySelector('.native-donut');
  if(!host||!svg||!s||!Array.isArray(s.holdings))return;
  const palette=DONUT_PALETTE;
  const sorted=[...s.holdings].sort((a,b)=>b.weight_cad-a.weight_cad);
  const pie=allocationLabelGeometry(sorted),mobilePie=mobileAllocationLabelGeometry(sorted,pie),circumference=2*Math.PI*pie.radius;
  let offset=0;
  const arcs=sorted.map((h,i)=>{const percent=h.weight_cad*100,arc=`<circle cx="${pie.cx}" cy="${pie.cy}" r="${pie.radius}" fill="none" stroke="${palette[i%palette.length]}" stroke-width="46" stroke-dasharray="${h.weight_cad*circumference} ${circumference*(1-h.weight_cad)}" stroke-dashoffset="${-offset*circumference/100}" transform="rotate(-90 ${pie.cx} ${pie.cy})"><title>${esc(h.symbol)} · ${percent.toFixed(2)}%</title></circle>`;offset+=percent;return arc}).join('');
  const deskLabels=pie.labels.map(label=>donutLabelLink(sorted,label,`<polyline class="donut-leader" points="${label.points.map(point=>point.map(n=>n.toFixed(3)).join(',')).join(' ')}"/><text class="donut-ticker" x="${label.x}" y="${label.y}" text-anchor="${label.side==='right'?'start':'end'}" dominant-baseline="middle">${esc(label.ticker)}</text>`)).join('');
  const mobLabels=mobilePie.labels.map(label=>donutLabelLink(sorted,label,`<polyline class="donut-leader" points="${label.points.map(point=>point.map(n=>n.toFixed(3)).join(',')).join(' ')}"/><text class="donut-ticker-mobile" x="${label.x}" y="${label.y}" text-anchor="${label.side==='right'?'start':'end'}" dominant-baseline="middle" font-size="28">${esc(label.ticker)}</text>`)).join('');
  const liveSrc=lastGoodPnl(null);
  const liveTotal=preferredLiveTotal(liveSrc);
  const donutTotalText=liveTotal!=null?money(liveTotal):'—';
  const donutAsOf=liveAsOfText(liveSrc);
  const parent=svg.parentNode;
  const tmp=document.createElement('div');
  tmp.innerHTML=`<svg class="native-donut" viewBox="0 0 ${pie.width} ${pie.height}" data-full="0 0 ${pie.width} ${pie.height}" data-desk-rot="${pie.rotDeg.toFixed(3)}" data-mobile="${mobilePie.viewBox}" role="img" aria-label="Capital-weighted allocation across ${sorted.length} holdings, with outside ticker labels and leader lines">${arcs}<g class="donut-labels" aria-hidden="true">${deskLabels}</g><g class="donut-labels-mobile" aria-hidden="true">${mobLabels}</g><text class="donut-center-value" x="${pie.cx}" y="${pie.cy-5}" text-anchor="middle" fill="#e1f3e6" font-size="34" font-weight="600">${donutTotalText}</text><text class="donut-center-label" x="${pie.cx}" y="${pie.cy+30}" text-anchor="middle" fill="#8cbca0" font-size="20">CAD HOLDINGS</text><text class="donut-center-asof" x="${pie.cx}" y="${pie.cy+48}" text-anchor="middle" fill="#8cbca0" font-size="11">${esc(donutAsOf)}</text></svg>`;
  const neu=tmp.querySelector('svg');
  if(neu){parent.replaceChild(neu,svg);fitDonut();}
  const legend=host.querySelector('.donut-legend');
  if(legend){
    legend.innerHTML=sorted.map((h,i)=>`<li><i style="background:${palette[i%palette.length]}"></i><b>${esc(h.symbol.replace(/\.TO$/,'').replace('CRT-UN','CRT.UN'))}</b><span data-weight-symbol="${esc(displayTicker(h.symbol))}">${(h.weight_cad*100).toFixed(1)}%</span></li>`).join('');
  }
}

function paintPnl(data, mode='daily', labelOverride=null, lastCloseLine='', lastCloseUp=true){
  const els=[...document.querySelectorAll('.daily-pnl-strip')]; if(!els.length)return;
  let text='—', faceHtml='', metaText='', up=null, sinceLine='', sinceUp=null;
  const labelText=labelOverride||(mode==='since'?(INCEPTION.label||'Since Nov 9'):'Daily PNL');
  if(mode==='since'){
    const since=sinceFromData(data);
    if(since){
      const cad=since.cad; up=cad>=0;
      text=formatPnl(cad, since.pct);
      faceHtml=pnlFace(up);
      const bits=[];
      if(data&&data.basis&&String(data.basis).toUpperCase().includes('ACTUAL'))bits.push('actual');
      if(data&&data.basis&&String(data.basis).toUpperCase().includes('PLANNED'))bits.push('model');
      if(data&&data.dividend_income_cad!=null&&Number(data.dividend_income_cad)>0)bits.push('incl. dividends');
      if(data&&data.price_as_of)bits.push(String(data.price_as_of));
      else if(data&&data.updated_et)bits.push('updated '+data.updated_et);
      metaText=bits.join(' · ');
    }
  }else if(data&&data.day_change_cad!=null){
    const cad=Number(data.day_change_cad); up=cad>=0;
    text=formatPnl(cad,data.day_change_pct);
    faceHtml=pnlFace(up);
    const bits=[];
    if(data.basis&&String(data.basis).toUpperCase().includes('PLANNED'))bits.push('model');
    if(data.basis&&String(data.basis).toUpperCase().includes('ACTUAL'))bits.push('actual');
    if(data.delayed||(data.session==='open'))bits.push('delayed ~15 min');
    if(data.updated_et)bits.push('updated '+data.updated_et);
    else if(data.price_as_of)bits.push(String(data.price_as_of));
    metaText=bits.join(' · ');
  }
  if(mode==='since'&&up!=null&&lastCloseLine){sinceLine=lastCloseLine;sinceUp=null;} // cc108: tiny white 'Last close' line (green days only)
  if(mode==='daily'&&up!=null){
    try{
      const since=sinceFromData(data);
      if(since&&since.cad!=null&&Number.isFinite(Number(since.cad))){
        sinceLine=(INCEPTION.label||'Since Nov 9')+' '+formatPnl(since.cad, since.pct);
        sinceUp=Number(since.cad)>=0;
      }
    }catch(e){}
  }
  for(const el of els){
    const label=el.querySelector('.daily-pnl-label');
    const value=el.querySelector('.daily-pnl-value');
    const face=el.querySelector('.daily-pnl-face');
    const meta=el.querySelector('.daily-pnl-meta');
    const sinceEl=el.querySelector('.daily-pnl-since');
    el.classList.remove('pnl-up','pnl-down','has-since');
    if(label)label.textContent=labelText;
    try{ // cc155: small Canadian-market tag beside the DAILY PNL label while only the TSX is trading
      let tag=el.querySelector('.daily-pnl-ca-tag');
      const showTag=mode==='daily'&&tsxOnlySession();
      if(showTag&&!tag&&label){tag=document.createElement('span');tag.className='daily-pnl-ca-tag';tag.innerHTML='<img class="daily-pnl-ca-flag" src="/assets/canada-flag-v1.svg" alt="" width="16" height="8">Canadian market';label.after(tag);}
      if(tag)tag.hidden=!showTag;
      if(el.classList.contains('daily-pnl-header'))paintCaSessionNote(showTag);
    }catch(e){}
    if(up==null){
      if(liveWaitOn){ if(value) fillLiveWait(value); }
      else{ if(value){clearLiveWait(value);value.textContent='—';} }
      if(face)face.innerHTML='';
      if(meta)meta.textContent='';
      if(sinceEl){sinceEl.hidden=true;sinceEl.textContent='';sinceEl.classList.remove('since-up','since-down');}
      continue;
    }
    el.classList.add(up?'pnl-up':'pnl-down');
    if(value){clearLiveWait(value);value.textContent=text;}
    if(face)face.innerHTML=faceHtml;
    if(meta)meta.textContent=metaText;
    if(sinceEl){
      sinceEl.classList.remove('since-up','since-down','last-close');
      if(sinceLine){
        sinceEl.hidden=false;
        sinceEl.textContent=sinceLine;
        if(sinceUp==null){const f=document.createElement('span');f.className='daily-pnl-face';f.innerHTML=pnlFace(lastCloseUp!==false);sinceEl.appendChild(document.createTextNode(' '));sinceEl.appendChild(f);} // cc127: same SVG face as the headline; cc154: frown when the last session was red
        sinceEl.classList.remove('last-close-down');
        sinceEl.classList.add(sinceUp==null?'last-close':(sinceUp?'since-up':'since-down'));
        if(sinceUp==null&&lastCloseUp===false)sinceEl.classList.add('last-close-down');
        el.classList.add('has-since');
      }else{
        sinceEl.hidden=true;
        sinceEl.textContent='';
      }
    }
  }
  try{paintHeaderLaunchPnl(data);}catch(e){}
  try{placeUsEarlyNote();}catch(e){}
  try{paintFxBadge(data);}catch(e){}
}
function paintHeaderLaunchPnl(data){
  const el=document.querySelector('.header-holdings-pnl');
  if(!el)return;
  let text='';
  try{
    const since=sinceFromData(data);
    if(since&&since.cad!=null&&Number.isFinite(Number(since.cad))){
      text=formatPnl(since.cad, since.pct);
    }
  }catch(e){}
  const desktop=window.matchMedia('(min-width:1024px)').matches;
  if(!desktop||!text||text==='—'){
    if(desktop&&liveWaitOn){el.hidden=false;fillLiveWait(el);return;}
    clearLiveWait(el);
    el.hidden=true;
    el.textContent='';
    return;
  }
  el.hidden=false;
  clearLiveWait(el);
  el.textContent=text;
}
async function fetchFallbackPnl(){
  try{
    const r=await fetch(`${PNL_FALLBACK}?t=${Date.now()}`,{cache:'no-store'});
    if(!r.ok)throw Error('HTTP '+r.status);
    return await r.json();
  }catch(e){return null}
}
function liveMarketValue(data){
  if(!data||data.market_value_cad==null)return null;
  const n=Number(data.market_value_cad);
  return Number.isFinite(n)?n:null;
}
function paintDonutTotal(data){
  // Live public CAD total (excludes CTGO / VGFCQ). Never fall back to the Nov 9 snapshot
  // if a last-good live value exists (memory, localStorage, or same-origin fallback).
  const src=lastGoodPnl(data);
  const mv=preferredLiveTotal(src);
  const els=[...document.querySelectorAll('.donut-center-value')];
  if(!els.length)return;
  if(mv==null){
    if(liveWaitOn){ for(const el of els){ if(el) fillLiveWait(el); } }
    return;
  }
  const text=money(mv);
  const asof=liveAsOfText(src);
  for(const el of els){ if(el){ clearLiveWait(el); el.textContent=text; } }
  document.querySelectorAll('.donut-center-asof').forEach(el=>{ if(el) el.textContent=asof; });
  const cap=$('capital');
  if(cap) cap.textContent=text;
}

function findSessionOnEtDate(ymd){
  try{
    const sessions=typeof OPEN_CALENDAR!=='undefined'&&OPEN_CALENDAR&&Array.isArray(OPEN_CALENDAR.sessions)?OPEN_CALENDAR.sessions:null;
    if(!ymd||!sessions||!sessions.length||typeof etYmd!=='function')return null;
    let low=0,high=sessions.length;
    while(low<high){
      const mid=(low+high)>>1;
      const midDay=etYmd(sessions[mid][0]);
      if(midDay<ymd)low=mid+1;else high=mid;
    }
    if(low>=sessions.length)return null;
    const sess=sessions[low];
    if(!sess||etYmd(sess[0])!==ymd)return null;
    return sess;
  }catch(e){return null;}
}
function sessionPhase(now){
  try{
    const t=(now==null?(typeof clockNow==='function'?clockNow():Date.now()):now);
    if(typeof findCurrentClose==='function'&&findCurrentClose(t))return 'open';
    const ymd=typeof etYmd==='function'?etYmd(t):'';
    const sess=findSessionOnEtDate(ymd);
    if(!sess)return 'holiday';
    const close=typeof sessionCloseMs==='function'?sessionCloseMs(sess[0]):null;
    if(close==null)return '';
    if(t<sess[0])return 'premarket';
    if(t>=close)return 'afterclose';
    return 'open';
  }catch(e){return '';}
}
function shouldMergeLiveDay(src, now){
  // Count the feed's current date once that trading day's session has started
  // (live open or after close), including later days if the close row is late.
  // Pre-market: do not count today yet. Never invent a day_change.
  try{
    if(!src)return false;
    if(String(src.session||'')==='open')return true;
    const feedDate=src.date!=null?String(src.date).slice(0,10):'';
    if(!feedDate)return false;
    const t=(now==null?(typeof clockNow==='function'?clockNow():Date.now()):now);
    const sess=findSessionOnEtDate(feedDate);
    if(sess&&Number.isFinite(sess[0])&&t>=sess[0])return true;
    if(typeof pnlMarketOpen==='function'&&pnlMarketOpen(t)){
      const today=typeof etYmd==='function'?etYmd(t):'';
      return !today||feedDate===today;
    }
    return false;
  }catch(e){return false;}
}
// Weekly green-day counter (cc83). Visible only when the current ET week
// (Monday reset) has at least one green trading day. Set false to force it off.
const GREEN_DAYS_WEEKLY=false;

function mondayOfEtWeek(ymd){
  const m=String(ymd||'').match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if(!m)return '';
  const dt=new Date(Date.UTC(+m[1],+m[2]-1,+m[3],12,0,0));
  const back=(dt.getUTCDay()+6)%7;
  dt.setUTCDate(dt.getUTCDate()-back);
  const y=dt.getUTCFullYear();
  const mo=String(dt.getUTCMonth()+1).padStart(2,'0');
  const da=String(dt.getUTCDate()).padStart(2,'0');
  return `${y}-${mo}-${da}`;
}

function weeklyGreenFromSrc(src, now){
  // This week's closed trading days, plus today if today's change is green.
  // Shown only when the week has at least one green day.
  try{
    if(!src)return '';
    const t=(now==null?(typeof clockNow==='function'?clockNow():Date.now()):now);
    const todayEt=typeof etYmd==='function'?etYmd(t):'';
    const weekStart=mondayOfEtWeek(todayEt);
    if(!weekStart)return '';
    const rows=Array.isArray(src.closed_days)?src.closed_days:[];
    const byDate=new Map();
    for(const row of rows){
      if(!row)continue;
      const date=row.date!=null?String(row.date).slice(0,10):'';
      const cad=row.day_change_cad!=null?Number(row.day_change_cad):NaN;
      if(!date||!Number.isFinite(cad))continue;
      if(date>=weekStart&&date<=todayEt) byDate.set(date,{date,cad});
    }
    const today=src.date!=null?String(src.date).slice(0,10):'';
    const day=src.day_change_cad!=null?Number(src.day_change_cad):NaN;
    if(today&&today>=weekStart&&today<=todayEt&&Number.isFinite(day)&&day>0){
      byDate.set(today,{date:today,cad:day});
    }
    const window=[...byDate.values()].sort((a,b)=>a.date.localeCompare(b.date));
    const n=window.length;
    const x=window.filter(d=>d.cad>0).length;
    if(!(n>=1)||!(x>=1))return '';
    return '📈 '+x+' of '+n+' green days this week';
  }catch(e){return '';}
}

function rollingGreenFromSrc(src, now){
  // Last N trading days, N grows 1..5 from inception then rolls at 5.
  // Once today's session has started, today's live (or close) day change
  // counts as one of the N — during the session and after close, even if
  // closed_days has not caught up yet. Pre-market does not count today.
  // Shown only when at least 3 of those days are green. Never called a streak.
  try{
    if(!src)return '';
    const t=(now==null?(typeof clockNow==='function'?clockNow():Date.now()):now);
    const rows=Array.isArray(src.closed_days)?src.closed_days:[];
    const byDate=new Map();
    for(const row of rows){
      if(!row)continue;
      const date=row.date!=null?String(row.date).slice(0,10):'';
      const cad=row.day_change_cad!=null?Number(row.day_change_cad):NaN;
      if(!date||!Number.isFinite(cad))continue;
      byDate.set(date,{date,cad});
    }
    if(shouldMergeLiveDay(src, t)){
      const today=src.date!=null?String(src.date).slice(0,10):'';
      const day=src.day_change_cad!=null?Number(src.day_change_cad):NaN;
      if(today&&Number.isFinite(day)) byDate.set(today,{date:today,cad:day});
    }
    const todayEt=typeof etYmd==='function'?etYmd(t):'';
    const phase=sessionPhase(t);
    // During/after today's session, don't paint a stale window that omits today.
    if((phase==='open'||phase==='afterclose')&&todayEt&&!byDate.has(todayEt))return '';
    const window=[...byDate.values()].sort((a,b)=>a.date.localeCompare(b.date)).slice(-5);
    const n=window.length;
    const x=window.filter(d=>d.cad>0).length;
    if(!(n>=1)||!(x>=3))return '';
    return '📈 '+x+' of '+n+' days green';
  }catch(e){return '';}
}
function rollingGreenLabel(data){
  try{
    if(!GREEN_DAYS_WEEKLY)return '';
    const src=typeof lastGoodPnl==='function'?lastGoodPnl(data):data;
    return weeklyGreenFromSrc(src)||'';
  }catch(e){return '';}
}
function paintWinStreak(data=lastPnlData){
  const els=[...document.querySelectorAll('.daily-pnl-streak')];
  if(!els.length)return;
  const line=rollingGreenLabel(data)||'';
  for(const el of els){
    if(!el)continue;
    if(!line){el.hidden=true;el.textContent='';el.removeAttribute('aria-label');continue;}
    el.hidden=false;
    el.textContent=line;
    el.setAttribute('aria-label',line);
  }
}

// cc107: most recent completed regular session's day change, from real feed values only (closed_days, or an off-hours daily publish for that date).
function lastCompletedSessionPnl(data,now=clockNow()){
  try{
    if(!data)return null;
    const t=+now,ss=(OPEN_CALENDAR&&OPEN_CALENDAR.sessions)||[];let st=null;
    for(const s of ss){if(s[0]<=t)st=s[0];else break;}
    if(st==null||t>OPEN_CALENDAR.end)return null;
    const etDate=ms=>new Date(ms).toLocaleDateString('en-CA',{timeZone:'America/New_York'});
    const d=etDate(st);
    let hit=null;
    const cd=(Array.isArray(data.closed_days)?data.closed_days:[]).find(x=>x&&x.date===d);
    if(cd&&cd.day_change_cad!=null&&Number.isFinite(Number(cd.day_change_cad)))hit={cad:Number(cd.day_change_cad),pct:cd.day_change_pct,as_of:cd.as_of||(d+' close')};
    else if(data.session&&data.session!=='open'&&data.day_change_cad!=null&&Number.isFinite(Number(data.day_change_cad))&&String(data.price_as_of||'').startsWith(d+' close'))
      hit={cad:Number(data.day_change_cad),pct:data.day_change_pct,as_of:String(data.price_as_of)};
    if(!hit)return null;
    const [y,m,dd]=d.split('-').map(Number);
    const nice=new Date(Date.UTC(y,m-1,dd,12)).toLocaleDateString('en-US',{month:'short',day:'numeric',timeZone:'UTC'});
    hit.date=d;hit.short=nice;hit.label=d===etDate(t)?'Today':nice+' close';
    return hit;
  }catch(e){return null;}
}
async function loadDailyPnl(){
  const open=pnlMarketOpen();
  setPnlStripVisible(true);
  if(!hasLivePnl(typeof lastPnlData!=='undefined'?lastPnlData:null)) beginLiveWait();
  let data=await fetchPnlJson();
  // If the live API is a stale pre-market seed without inception fields, prefer same-origin close snapshot.
  if(!open){
    const since=sinceFromData(data);
    if(!since){
      const fb=await fetchFallbackPnl();
      if(sinceFromData(fb)) data=fb;
    }
  }else if(!data||data.day_change_cad==null){
    const fb=await fetchFallbackPnl();
    if(fb&&fb.day_change_cad!=null) data=fb;
  }
  if(liveMarketValue(data)==null){
    const fb=await fetchFallbackPnl();
    if(liveMarketValue(fb)!=null){
      data=data?{...data,...fb}:fb;
    }
  }
  if(hasLivePnl(data)){
    try{if(typeof lastPnlData!=='undefined') lastPnlData=data;}catch(e){}
    endLiveWait();
  }
  try{
    // cc108: outside the regular session always show the since-inception total; add a tiny 'Last close' line only when that session closed green.
    // cc154: once both markets are closed, show 'Last session's performance' (real feed close data only), green if up, red if down.
    let extra='', extraUp=true;
    if(!open){const ls=lastCompletedSessionPnl(data);
      if(ls&&Number.isFinite(ls.cad)){const f=formatPnl(ls.cad,ls.pct),i=f.indexOf(', ');
        extraUp=ls.cad>=0;
        extra='Last session\u2019s performance '+(i>0?f.slice(0,i)+' ('+f.slice(i+2)+')':f)+' · '+ls.short;}}
    paintPnl(data, open?'daily':'since', null, extra, extraUp);
  }catch(e){}
  try{paintWinStreak(data);}catch(e){}
  try{paintDonutTotal(data);}catch(e){}
  try{paintHotOtd(data, open);}catch(e){}
  try{paintRedDayLine(data);}catch(e){}
  try{paintIndexes(data);}catch(e){}
  try{paintDayPct(data);}catch(e){}
  try{paintAllTimePnl(data);}catch(e){}try{if(typeof paintStockPerformance==='function')paintStockPerformance();}catch(e){}try{if(typeof paintNextDividend==='function')paintNextDividend();}catch(e){}
  try{paintLivePrices(data);}catch(e){}try{paintCoveredCallLive();}catch(e){}
  try{paintLiveFx(data);}catch(e){}
  try{paintDonutSlices(LAST_STATE);}catch(e){}
  try{paintDonutTotal(data);}catch(e){}
}
(()=>{
  const tick=()=>{loadDailyPnl();};
  // After native holdings render, strip exists; re-check ~30s so open/close flip without reload.
  const boot=async()=>{await loadInception(); tick();};
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',boot); else boot();
  setInterval(()=>{if(document.hidden)return; tick();},30*1000);
  document.addEventListener('visibilitychange',()=>{if(!document.hidden)tick();});
})();

// Launch-day pixel firework: once per visitor, only on 2026-11-09 local date, ~2 s at 3 fps, beside the page-one title.
window.addEventListener('load',()=>setTimeout(()=>{try{
 const KEY='sff-launch-fireworks-v1',d=new Date(),today=`${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
 if(today!=='2026-11-09'||window.matchMedia?.('(prefers-reduced-motion: reduce)').matches||localStorage.getItem(KEY))return;
 const title=$('holdings-title'),host=title?.closest('.slide-heading');if(!host)return;localStorage.setItem(KEY,new Date().toISOString());
 const c=document.createElement('canvas');c.className='launch-firework';c.width=c.height=16;c.setAttribute('aria-hidden','true');
 const range=document.createRange();range.selectNodeContents(title);const rects=[...range.getClientRects()],last=rects[rects.length-1],box=host.getBoundingClientRect(),size=56;
 const copy=host.querySelector('.page-one-heading-copy')?.getBoundingClientRect();let left=last.right-box.left+10;
 if(copy&&copy.width&&left+size>copy.left-box.left-4)left=Math.max(0,copy.left-box.left-size-4);
 c.style.cssText=`position:absolute;left:${left}px;top:${last.top-box.top+last.height/2-size/2}px;width:${size}px;height:${size}px;pointer-events:none;image-rendering:pixelated;z-index:2`;
 host.style.position='relative';host.prepend(c);const g=c.getContext('2d'),cols=['#38ff77','#ffd84a','#ff6bb5','#6be8ff'];
 const frames=[[[8,14,0],[8,13,1]],[[8,9,1],[8,11,0]],[2],[4],[6],[7]];let f=0;
 const draw=()=>{g.clearRect(0,0,16,16);const fr=frames[f];
  if(Array.isArray(fr[0]))fr.forEach(([x,y,k])=>{g.fillStyle=cols[k];g.fillRect(x,y,1,1)});
  else{const r=fr[0];g.globalAlpha=f===5?.45:1;for(let i=0;i<8;i++){const a=i*Math.PI/4;g.fillStyle=cols[i%4];g.fillRect(Math.round(8+r*Math.cos(a)),Math.round(8+r*Math.sin(a)),1,1);if(r>3&&f<5){g.fillRect(Math.round(8+(r-2)*Math.cos(a+.4)),Math.round(8+(r-2)*Math.sin(a+.4)),1,1)}}g.globalAlpha=1;g.fillStyle='#fff';if(f===2)g.fillRect(8,8,1,1)}
  if(++f<frames.length)setTimeout(draw,333);else setTimeout(()=>c.remove(),333)};draw();
}catch(e){}},400));


const DIVIDENDS_LEDGER_URL='/data/dividends-received.json?v=cc273';
const PRIVATE_TICKERS=new Set(['CTGO','VGFCQ']);
let dividendLedger={entries:[],loaded:false,failed:false};
let stockPerformanceSymbol='';

function performanceHash(hash=location.hash){
  const h=String(hash||'').replace(/^#/,'');
  const m=h.match(/^performance[\/-](.+)$/i);
  if(!m)return '';
  try{return displayTicker(decodeURIComponent(m[1]).trim());}catch(e){return displayTicker(m[1].trim());}
}

function isPublicPerformanceTicker(sym){
  const t=displayTicker(sym);
  if(!t||PRIVATE_TICKERS.has(t))return false;
  const holdings=(typeof LAST_STATE!=='undefined'&&LAST_STATE&&Array.isArray(LAST_STATE.holdings))?LAST_STATE.holdings:null;
  if(!holdings)return true;
  return holdings.some(h=>displayTicker(h.symbol)===t);
}

function liveFeedFx(){
  const live=typeof lastGoodPnl==='function'?lastGoodPnl(typeof lastPnlData!=='undefined'?lastPnlData:null):null;
  const liveFx=live&&Number(live.fx_cad_per_usd);
  if(Number.isFinite(liveFx)&&liveFx>0)return liveFx;
  const stateFx=typeof LAST_STATE!=='undefined'&&LAST_STATE&&LAST_STATE.valuation?Number(LAST_STATE.valuation.fx_cad_per_usd):NaN;
  if(Number.isFinite(stateFx)&&stateFx>0)return stateFx;
  return null;
}
function dividendEntryCad(e){
  if(!e)return null;
  const booked=Number(e.amount_cad);
  if(e.amount_cad!=null&&Number.isFinite(booked))return booked;
  const native=Number(e.amount_native??e.amount_usd);
  const ccy=String(e.currency||'').toUpperCase();
  if(ccy==='USD'&&Number.isFinite(native)&&native>0){
    const fx=liveFeedFx();
    if(fx!=null)return Math.round(native*fx*100)/100;
  }
  return null;
}
function dividendEntryNative(e){
  if(!e)return null;
  const n=Number(e.amount_native??e.amount_usd);
  return Number.isFinite(n)?n:null;
}
function isUsdDividendEntry(e){
  return String(e&&e.currency||'').toUpperCase()==='USD'||(e&&e.amount_cad==null&&(e.amount_native!=null||e.amount_usd!=null));
}
function dividendsCollectedCad(ticker){
  const sym=displayTicker(ticker);
  if(!sym||PRIVATE_TICKERS.has(sym))return 0;
  let t=0;
  for(const e of (dividendLedger.entries||[])){
    if(!e)continue;
    const s=displayTicker(e.ticker||e.symbol);
    if(s!==sym)continue;
    const n=dividendEntryCad(e);
    if(!Number.isFinite(n))continue;
    t+=n;
  }
  return Math.round(t*100)/100;
}
function dividendWasReceived(e){
  if(!e)return false;
  if(e.received===true)return true;
  const t=displayTicker(e.symbol);
  const pay=String(e.pay_date||'').slice(0,10);
  if(!t||!pay)return false;
  return (dividendLedger.entries||[]).some(r=>{
    if(!r)return false;
    const s=displayTicker(r.ticker||r.symbol);
    return s===t&&String(r.paid_date||'').slice(0,10)===pay;
  });
}
function paintDividendsReceived(){
  try{paintLandingDivEarned();}catch(e){}
  const host=$('dividends-received-card');
  if(!host)return;
  if(!dividendLedger.loaded){
    host.innerHTML=`<div class="received-primary"><p class="next-div-kicker">Dividends received</p><p class="next-div-pending">Looking up credited payments…</p></div>`;
    return;
  }
  const entries=(dividendLedger.entries||[]).filter(e=>e&&!PRIVATE_TICKERS.has(displayTicker(e.ticker||e.symbol)));
  entries.sort((a,b)=>{
    const da=String(a.paid_date||''), db=String(b.paid_date||'');
    if(da!==db)return da<db?-1:1;
    return displayTicker(a.ticker||a.symbol).localeCompare(displayTicker(b.ticker||b.symbol));
  });
  if(!entries.length){
    host.innerHTML=`<div class="received-primary"><p class="next-div-kicker">Dividends received</p><p class="next-div-amount">${typeof money==='function'?esc(money(0,'CAD')):'C$0.00'}</p></div><div class="received-secondary"><p class="next-div-note">No dividends received yet.</p></div>`;
    return;
  }
  const cads=entries.map(e=>dividendEntryCad(e));
  const totalOk=cads.every(n=>n!=null&&Number.isFinite(n));
  const total=totalOk?Math.round(cads.reduce((s,n)=>s+n,0)*100)/100:null;
  const fmt=n=>n==null?'—':(typeof money==='function'?money(n,'CAD'):'C$'+Number(n).toFixed(2));
  const fx=liveFeedFx();
  /* cc191: show only the 4 most recent credited payments, newest first (the running total still sums every payment) */
  const recentIdx=entries.map((e,i)=>i).sort((x,y)=>{const dx=String(entries[x].paid_date||''),dy=String(entries[y].paid_date||'');if(dx!==dy)return dx<dy?1:-1;return displayTicker(entries[x].ticker||entries[x].symbol).localeCompare(displayTicker(entries[y].ticker||entries[y].symbol));}).slice(0,6); /* cc261: render up to 6; CSS hides rows past the 4th except on desktop >=1700px, where the raised Recent payments block fits more */
  const lines=recentIdx.map((i,k)=>{const e=entries[i];
    const extra=k>=4?' rd-extra':'';
    const sym=esc(displayTicker(e.ticker||e.symbol));
    const date=e.paid_date?esc(formatDivDate(parseISODate(e.paid_date))):'—';
    let amt;
    if(isUsdDividendEntry(e)){
      const native=dividendEntryNative(e);
      const cad=cads[i];
      const usd=native!=null?(typeof money==='function'?money(native,'USD'):'US$'+Number(native).toFixed(2)):'US$—';
      amt=esc(usd); /* cc194: shown as-is in US$, no conversion text */
    }else{
      amt=esc(fmt(cads[i]));
    }
    /* cc261: recent payments only - tiny inline SVG flag instead of the US$/C$ prefix (SVG, not emoji: Windows renders flag emoji as letters) */
    const flag=isUsdDividendEntry(e)?'<svg class="received-div-flag received-div-flag-us" viewBox="0 0 7410 3900" width="16" height="9" role="img" aria-label="US$"><title>US$</title><rect width="7410" height="3900" fill="#b22234"/><path stroke="#fff" stroke-width="300" d="M0,450H7410M0,1050H7410M0,1650H7410M0,2250H7410M0,2850H7410M0,3450H7410"/><rect width="2964" height="2100" fill="#3c3b6e"/><g fill="#fff"><circle cx="247" cy="210" r="120"/><circle cx="741" cy="210" r="120"/><circle cx="1235" cy="210" r="120"/><circle cx="1729" cy="210" r="120"/><circle cx="2223" cy="210" r="120"/><circle cx="2717" cy="210" r="120"/><circle cx="247" cy="630" r="120"/><circle cx="741" cy="630" r="120"/><circle cx="1235" cy="630" r="120"/><circle cx="1729" cy="630" r="120"/><circle cx="2223" cy="630" r="120"/><circle cx="2717" cy="630" r="120"/><circle cx="247" cy="1050" r="120"/><circle cx="741" cy="1050" r="120"/><circle cx="1235" cy="1050" r="120"/><circle cx="1729" cy="1050" r="120"/><circle cx="2223" cy="1050" r="120"/><circle cx="2717" cy="1050" r="120"/><circle cx="247" cy="1470" r="120"/><circle cx="741" cy="1470" r="120"/><circle cx="1235" cy="1470" r="120"/><circle cx="1729" cy="1470" r="120"/><circle cx="2223" cy="1470" r="120"/><circle cx="2717" cy="1470" r="120"/><circle cx="247" cy="1890" r="120"/><circle cx="741" cy="1890" r="120"/><circle cx="1235" cy="1890" r="120"/><circle cx="1729" cy="1890" r="120"/><circle cx="2223" cy="1890" r="120"/><circle cx="2717" cy="1890" r="120"/><circle cx="494" cy="420" r="120"/><circle cx="988" cy="420" r="120"/><circle cx="1482" cy="420" r="120"/><circle cx="1976" cy="420" r="120"/><circle cx="2470" cy="420" r="120"/><circle cx="494" cy="840" r="120"/><circle cx="988" cy="840" r="120"/><circle cx="1482" cy="840" r="120"/><circle cx="1976" cy="840" r="120"/><circle cx="2470" cy="840" r="120"/><circle cx="494" cy="1260" r="120"/><circle cx="988" cy="1260" r="120"/><circle cx="1482" cy="1260" r="120"/><circle cx="1976" cy="1260" r="120"/><circle cx="2470" cy="1260" r="120"/><circle cx="494" cy="1680" r="120"/><circle cx="988" cy="1680" r="120"/><circle cx="1482" cy="1680" r="120"/><circle cx="1976" cy="1680" r="120"/><circle cx="2470" cy="1680" r="120"/></g></svg>':'<svg class="received-div-flag received-div-flag-ca" viewBox="0 0 9600 4800" width="16" height="8" role="img" aria-label="C$"><title>C$</title><path fill="#d52b1e" d="m0 0h2400l99 99h4602l99-99h2400v4800h-2400l-99-99h-4602l-99 99H0z"/><path fill="#fff" d="m2400 0h4800v4800h-4800zm2490 4430-45-863a95 95 0 0 1 111-98l859 151-116-320a65 65 0 0 1 20-73l941-762-212-99a65 65 0 0 1-34-79l186-572-542 115a65 65 0 0 1-73-38l-105-247-423 454a65 65 0 0 1-111-57l204-1052-327 189a65 65 0 0 1-91-27l-332-652-332 652a65 65 0 0 1-91 27l-327-189 204 1052a65 65 0 0 1-111 57l-423-454-105 247a65 65 0 0 1-73 38l-542-115 186 572a65 65 0 0 1-34 79l-212 99 941 762a65 65 0 0 1 20 73l-116 320 859-151a95 95 0 0 1 111 98l-45 863z"/></svg>';
    amt=flag+amt.replace(/^(US[$]|C[$])/,'$');
    return `<li class="received-div-li${extra}"><span class="received-div-date${extra}">${date}</span><span class="received-div-sym${extra}">${tkLink(e.ticker||e.symbol,e.currency)}</span><span class="received-div-amt${extra}">${amt}</span></li>`;
  }).join('');
  const fxNote=entries.some(isUsdDividendEntry)?(fx!=null?`USD converted at feed FX ${fx.toFixed(4)} CAD per USD.`:'USD CAD total pending live feed FX.'):'Credited amounts.';
  const face=(typeof pnlFace==='function')?`<span class="received-div-face" aria-hidden="true">${pnlFace(total==null||total>=0)}</span>`:'';
  host.innerHTML=`<div class="received-primary"><p class="next-div-kicker">Dividends received</p><p class="next-div-amount">${face}${total==null?'—':esc(fmt(total))}</p></div><div class="received-secondary"><ul class="received-div-lines">${lines}</ul></div>`;
  /* cc194: desktop — make the lines block exactly as wide as the total so the stack is centered under it */
  try{if(window.ResizeObserver){if(host._ro)host._ro.disconnect();const pr=host.querySelector('.received-primary'),sec=host.querySelector('.received-secondary');if(pr&&sec){host._ro=new ResizeObserver(()=>{const w=pr.offsetWidth;sec.style.width=w?w+'px':''});host._ro.observe(pr)}}}catch(e){}
}

async function loadDividendLedger(){
  try{
    const r=await fetch(DIVIDENDS_LEDGER_URL,{cache:'no-store'});
    if(!r.ok)throw Error('unavailable');
    const data=await r.json();
    dividendLedger={entries:Array.isArray(data&&data.entries)?data.entries:[],loaded:true,failed:false};
  }catch(e){
    dividendLedger={entries:dividendLedger.entries||[],loaded:true,failed:true};
  }
  try{paintStockPerformance();}catch(err){}
  try{paintDividendsReceived();}catch(err){}
  try{paintNextDividend();}catch(err){}
}
loadDividendLedger();

function holdingRecord(sym){
  const t=displayTicker(sym);
  const holdings=(typeof LAST_STATE!=='undefined'&&LAST_STATE&&Array.isArray(LAST_STATE.holdings))?LAST_STATE.holdings:[];
  return holdings.find(h=>displayTicker(h.symbol)===t)||null;
}

function paintStockPerformance(){
  const page=$('stock-performance');
  if(!page||page.hidden||!stockPerformanceSymbol)return;
  const sym=displayTicker(stockPerformanceSymbol);
  const title=$('stock-performance-ticker');
  if(title)title.textContent=sym;
  const atEl=$('stock-performance-all-time');
  if(atEl){
    atEl.classList.remove('perf-up','perf-down','perf-flat');
    atEl.textContent='—';
    const src=typeof lastGoodPnl==='function'?lastGoodPnl(typeof lastPnlData!=='undefined'?lastPnlData:null):null;
    const rows=src&&Array.isArray(src.holdings_cad)?src.holdings_cad:[];
    const rec=rows.find(r=>displayTicker(r&&r.symbol)===sym);
    const cad=rec&&rec.all_time_pnl_cad!=null?Number(rec.all_time_pnl_cad):NaN;
    const pct=rec&&rec.all_time_pnl_pct!=null?Number(rec.all_time_pnl_pct):NaN;
    if(Number.isFinite(cad)){
      const dollar=typeof moneySigned==='function'?moneySigned(cad,'CAD'):'';
      const pctTxt=typeof formatAllTimePct==='function'?formatAllTimePct(pct):'';
      atEl.innerHTML=pctTxt?`${esc(dollar)}<span class="perf-pct">${esc(pctTxt)}</span>`:esc(dollar||'—');
      atEl.classList.add(cad>0?'perf-up':cad<0?'perf-down':'perf-flat');
    }
  }
  const divEl=$('stock-performance-dividends');
  if(divEl){
    const collected=dividendsCollectedCad(sym);
    divEl.textContent=typeof money==='function'?money(collected,'CAD'):'C$0.00';
  }
  const h=holdingRecord(sym);
  const sh=$('stock-performance-shares');
  if(sh) sh.textContent=typeof formatShares==='function'?formatShares(h?h.shares??h.starting_shares_theoretical:null):'—';
  const ac=$('stock-performance-avg-cost');
  if(ac) ac.textContent='—';
}

function openStockPerformance(raw,opts={}){
  const sym=displayTicker(raw);
  if(!isPublicPerformanceTicker(sym))return;
  const page=$('stock-performance');
  if(!page)return;
  stockPerformanceSymbol=sym;
  page.hidden=false;
  page.setAttribute('aria-hidden','false');
  document.body.classList.add('stock-performance-open');
  const deck=$('portfolio-deck');
  if(deck)deck.inert=true;
  paintStockPerformance();
  if(!opts.fromHash && performanceHash()!==sym){
    location.hash='#performance/'+encodeURIComponent(sym);
  }
  $('stock-performance-ticker')?.focus({preventScroll:true});
}

function closeStockPerformance(opts={}){
  const page=$('stock-performance');
  const wasOpen=page&&!page.hidden;
  if(page){
    page.hidden=true;
    page.setAttribute('aria-hidden','true');
  }
  document.body.classList.remove('stock-performance-open');
  const deck=$('portfolio-deck');
  if(deck)deck.inert=false;
  const backTo=opts.focusSymbol|| (wasOpen?stockPerformanceSymbol:'');
  if(!opts.fromNav && !opts.fromHash && performanceHash()){
    history.replaceState(null,'','#holdings-page');
  }
  if(backTo && !opts.fromNav){
    const cell=document.querySelector(`.day-pct[data-day-pct-symbol="${CSS.escape(backTo)}"]`);
    if(cell)cell.focus();
  }
  if(!opts.keepSymbol) stockPerformanceSymbol='';
}


document.addEventListener('click',e=>{
  const back=e.target.closest&&e.target.closest('#stock-performance-back');
  if(back){e.preventDefault();closeStockPerformance();return;}
  const cell=e.target.closest&&e.target.closest('.allocation-table tbody td.day-pct[data-day-pct-symbol]');
  if(!cell)return;
  const sym=cell.getAttribute('data-day-pct-symbol');
  if(!sym)return;
  e.preventDefault();
  openStockPerformance(sym);
});
document.addEventListener('keydown',e=>{
  if(e.key==='Escape' && document.body.classList.contains('stock-performance-open') && !document.querySelector('dialog[open]')){
    e.preventDefault();
    closeStockPerformance();
    return;
  }
  if(e.key!=='Enter' && e.key!==' ')return;
  const cell=e.target.closest&&e.target.closest('.allocation-table tbody td.day-pct[data-day-pct-symbol]');
  if(!cell)return;
  e.preventDefault();
  openStockPerformance(cell.getAttribute('data-day-pct-symbol'));
});


const UPCOMING_DIVIDENDS_URL='/data/upcoming-dividends.json?v=cc174';
let upcomingDividends={entries:[],loaded:false};

function parseISODate(s){
  if(!s)return null;
  const m=String(s).slice(0,10).match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if(!m)return null;
  return new Date(Number(m[1]), Number(m[2])-1, Number(m[3]));
}
function todayVancouver(){
  try{
    const parts=new Intl.DateTimeFormat('en-CA',{timeZone:'America/Vancouver',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(new Date());
    const get=t=>parts.find(p=>p.type===t)?.value;
    return new Date(Number(get('year')), Number(get('month'))-1, Number(get('day')));
  }catch(e){
    const d=new Date();
    return new Date(d.getFullYear(), d.getMonth(), d.getDate());
  }
}
function formatDivDate(d){
  if(!d||!(d instanceof Date)||Number.isNaN(d.getTime()))return '—';
  try{
    return new Intl.DateTimeFormat('en-CA',{day:'numeric',month:'short',year:'numeric'}).format(d);
  }catch(e){
    return d.toISOString().slice(0,10);
  }
}
/* cc170: a payment counts only if shares were bought on or before
   the trading day before ex. Opening positions = Nov 9; PZA = Nov 11. */
const DIVIDEND_FIRST_BUY_DEFAULT='2026-11-09';
const DIVIDEND_FIRST_BUY={PZA:'2026-11-11'};
function priorTradingDay(d){
  if(!d)return null;
  const x=new Date(d.getFullYear(), d.getMonth(), d.getDate());
  do{x.setDate(x.getDate()-1);}while(x.getDay()===0||x.getDay()===6);
  return x;
}
function dividendFirstBuy(e){
  const t=displayTicker(e&&e.symbol);
  return parseISODate(e&&e.first_buy)||parseISODate(DIVIDEND_FIRST_BUY[t]||DIVIDEND_FIRST_BUY_DEFAULT);
}
function isDividendEligible(e){
  if(!e||e.eligible===false)return false;
  const buy=dividendFirstBuy(e);
  const ex=parseISODate(e.ex_date);
  if(!buy||!ex)return e.eligible===true;
  return buy<=priorTradingDay(ex);
}
function upcomingEligibleDividends(entries){
  const today=todayVancouver();
  const upcoming=[];
  for(const e of entries||[]){
    if(!e||PRIVATE_TICKERS.has(displayTicker(e.symbol)))continue;
    if(typeof dividendWasReceived==='function'&&dividendWasReceived(e))continue;
    if(!isDividendEligible(e))continue;
    const pay=parseISODate(e.pay_date);
    if(!pay||pay<today)continue;
    upcoming.push({...e, _pay:pay, _ex:parseISODate(e.ex_date)});
  }
  upcoming.sort((a,b)=>{
    const c=a._pay-b._pay;
    if(c)return c;
    const ae=a._ex?a._ex.getTime():Infinity, be=b._ex?b._ex.getTime():Infinity;
    if(ae!==be)return ae-be;
    return displayTicker(a.symbol).localeCompare(displayTicker(b.symbol));
  });
  return upcoming;
}
function nextDividendEntries(entries){
  const upcoming=upcomingEligibleDividends(entries);
  if(!upcoming.length)return [];
  const firstPay=upcoming[0]._pay.getTime();
  return upcoming.filter(e=>e._pay.getTime()===firstPay);
}
function nextDividendEntry(entries){
  return nextDividendEntries(entries)[0]||null;
}
function nextDividendAmountCad(entry){
  if(!entry||entry.per_share_native==null)return null;
  const per=Number(entry.per_share_native);
  if(!Number.isFinite(per))return null;
  const t=displayTicker(entry.symbol);
  const h=(typeof LAST_STATE!=='undefined'&&LAST_STATE&&Array.isArray(LAST_STATE.holdings))
    ? LAST_STATE.holdings.find(x=>displayTicker(x.symbol)===t)
    : null;
  const qty=Number(entry.eligible_shares!=null?entry.eligible_shares:(h&&(h.shares??h.starting_shares_theoretical)));
  if(!Number.isFinite(qty)||qty<=0)return null;
  const ccy=String(entry.currency||(h&&h.currency)||'CAD').toUpperCase();
  let fx=1;
  if(ccy==='USD'){
    const live=typeof lastGoodPnl==='function'?lastGoodPnl(typeof lastPnlData!=='undefined'?lastPnlData:null):null;
    const liveFx=live&&Number(live.fx_cad_per_usd);
    const stateFx=typeof LAST_STATE!=='undefined'&&LAST_STATE&&LAST_STATE.valuation?Number(LAST_STATE.valuation.fx_cad_per_usd):NaN;
    fx=Number.isFinite(liveFx)&&liveFx>0?liveFx:(Number.isFinite(stateFx)&&stateFx>0?stateFx:(typeof FX_FALLBACK==='number'?FX_FALLBACK:1));
  }
  return Math.round(qty*per*fx*100)/100;
}
function paintNextDividend(){
  const host=$('next-dividend-card');
  if(!host)return;
  if(!upcomingDividends.loaded){
    host.innerHTML=`<p class="next-div-kicker">Next payment</p><p class="next-div-pending">Looking up the next announced payment…</p>`;
    return;
  }
  const entries=nextDividendEntries(upcomingDividends.entries);
  if(!entries.length){
    host.innerHTML=`<p class="next-div-kicker">Next payment</p><p class="next-div-empty">No upcoming eligible payment on the calendar yet.</p>`;
    return;
  }
  const fmtAmt=n=>n==null?'—':(typeof money==='function'?money(n,'CAD'):'C$'+Number(n).toFixed(2));
  const datesEst=entries.some(e=>e.date_status==='estimated');
  const dateNote=datesEst?' <span class="next-div-est">est.</span>':'';
  const payTxt=formatDivDate(entries[0]._pay);
  const syms=entries.map(e=>displayTicker(e.symbol));
  const amounts=entries.map(e=>({e, amt:nextDividendAmountCad(e), est:e.amount_status!=='declared'||e.currency==='USD'}));
  const total=amounts.every(x=>x.amt!=null)?Math.round(amounts.reduce((s,x)=>s+x.amt,0)*100)/100:null;
  const amtEst=amounts.some(x=>x.est)||total==null;
  const amtNote=amtEst?'<span class="next-div-est">est.</span>':'';
  let exLine='';
  if(entries.length===1){
    const exTxt=entries[0]._ex?formatDivDate(entries[0]._ex):'';
    exLine=exTxt?`<span class="next-div-ex">Ex-div ${esc(exTxt)}${dateNote}</span>`:'';
  }else{
    exLine=`<span class="next-div-ex">${entries.map(e=>`${tkLink(e.symbol,e.currency)} ex ${e._ex?esc(formatDivDate(e._ex)):'—'}`).join(' · ')}</span>`;
  }
  let note;
  if(entries.length===1){
    const entry=entries[0];
    const source=entry.date_status==='declared'?'Company IR / official release':'Estimated from the regular schedule';
    const amtSource=entry.amount_status==='declared'?(entry.currency==='USD'?' · declared USD per-share, CAD est. at live FX.':' · declared per-share.'):' · last declared per-share, est.';
    note=`${esc(source)}${esc(amtSource)}`;
  }else{
    const bits=amounts.map(x=>{
      const tag=x.est?' est.':'';
      return `${tkLink(x.e.symbol,x.e.currency)} ${esc(fmtAmt(x.amt))}${tag}`;
    });
    note=`Same day · ${bits.join(' · ')} · ineligible payments omitted.`;
  }
  host.innerHTML=`<p class="next-div-kicker">Next payment</p><p class="next-div-ticker">${entries.map(e=>tkLink(e.symbol,e.currency)).join(' · ')}</p><p class="next-div-dates">Pays ${esc(payTxt)}${dateNote}${exLine? ' · '+exLine:''}</p><p class="next-div-amount">${esc(fmtAmt(total))} ${amtNote}</p><p class="next-div-note">${note}</p>`;
}
async function loadUpcomingDividends(){
  try{
    const r=await fetch(UPCOMING_DIVIDENDS_URL,{cache:'no-store'});
    if(!r.ok)throw Error('unavailable');
    const data=await r.json();
    upcomingDividends={entries:Array.isArray(data&&data.entries)?data.entries:[],loaded:true};
  }catch(e){
    upcomingDividends={entries:upcomingDividends.entries||[],loaded:true};
  }
  try{paintNextDividend();}catch(err){}
  try{paintDividendsReceived();}catch(err){}
}
loadUpcomingDividends();

/* cc63: desktop header road — one continuous line at tire level, hump over the tabs. */
(function(){
  const mq=window.matchMedia('(min-width:1024px)');
  function roundedRoad(x0,x3,x1,x2,tireY,humpY,r){
    const rise=tireY-humpY;
    r=Math.min(r,Math.max(0,rise/2-0.5),Math.max(0,(x2-x1)/2-1));
    if(r<1)return `M ${x0},${tireY} H ${x1} V ${humpY} H ${x2} V ${tireY} H ${x3}`;
    return `M ${x0},${tireY} H ${x1-r} Q ${x1},${tireY} ${x1},${tireY-r} V ${humpY+r} Q ${x1},${humpY} ${x1+r},${humpY} H ${x2-r} Q ${x2},${humpY} ${x2},${humpY+r} V ${tireY-r} Q ${x2},${tireY} ${x2+r},${tireY} H ${x3}`;
  }
  function layoutHeaderRoad(){
    const svg=document.querySelector('.header-road');
    const header=document.querySelector('.site-header');
    const nav=document.querySelector('.topnav');
    if(!svg||!header||!nav)return;
    if(!mq.matches){svg.replaceChildren();return;}
    const hr=header.getBoundingClientRect();
    const buttons=[...nav.querySelectorAll('button')];
    if(!buttons.length)return;
    const first=buttons[0].getBoundingClientRect();
    const last=buttons[buttons.length-1].getBoundingClientRect();
    const w=hr.width,h=hr.height;
    const pad=12;
    const x1=first.left-hr.left-pad;
    const x2=last.right-hr.left+pad;
    const tireY=h-0.5;
    const humpY=(first.top-hr.top)-8;
    const d=roundedRoad(0,w,x1,x2,tireY,humpY,8);
    svg.setAttribute('viewBox',`0 0 ${w} ${h}`);
    svg.setAttribute('width',String(w));
    svg.setAttribute('height',String(h));
    svg.setAttribute('preserveAspectRatio','none');
    let path=svg.querySelector('path');
    if(!path){
      path=document.createElementNS('http://www.w3.org/2000/svg','path');
      svg.appendChild(path);
    }
    path.setAttribute('d',d);
  }
  function placeHoldingsExtras(){
    const host=document.querySelector('.header-holdings-aside');
    const home=document.querySelector('#holdings-page .page-one-heading-row')||document.querySelector('#holdings-page .slide-heading');
    const live=document.querySelector('.page-one-heading-copy');
    const streak=document.querySelector('#daily-pnl-streak-heading');
    if(!host||!home||!live)return;
    if(mq.matches){
      if(live.parentElement!==host)host.appendChild(live);
      if(streak&&streak.parentElement!==host)host.appendChild(streak);
    }else{
      if(live.parentElement!==home)home.appendChild(live);
      if(streak&&streak.parentElement!==home)home.appendChild(streak);
    }
  }
  // cc80: pin the desktop headlight path on pages 2-5 to the exact
  // Holdings (page 1) start/end, for the same viewport size.
  let holdingsTitleBeam=null;
  function syncMobileCountdownBloom(desktop, headlightOn){
    const el=document.querySelector('#open-countdown');
    if(!el)return;
    (el.getAnimations?el.getAnimations():[]).forEach(a=>{ if(a&&a._sffClockBloom) a.cancel(); });
    el.style.removeProperty('box-shadow');
    el.style.removeProperty('text-shadow');
    el.style.removeProperty('filter');
    if(desktop||!headlightOn)return;
    const off='none';
    // Very low-visibility radioactive halo. 500ms window starting when the
    // headlight bolt arrives (offset 0.32), delayed 500ms to match that beam.
    // Glyph-only halo (text-shadow + drop-shadow) so we don't paint a
    // box behind the digits. Peak is very low-visibility #38ff77.
    const peakGlow='0 0 4px color-mix(in srgb, #38ff77 35%, transparent), 0 0 10px color-mix(in srgb, #38ff77 18%, transparent)';
    const anim=el.animate(
      [
        {textShadow:off,offset:0},
        {textShadow:off,offset:0.32},
        {textShadow:peakGlow,offset:0.45},
        {textShadow:off,offset:0.82},
        {textShadow:off,offset:1}
      ],
      {duration:1000,delay:500,iterations:Infinity,easing:'linear'}
    );
    anim._sffClockBloom=true;
  }
  function layoutHeaderLasers(){
    const svg=document.querySelector('.header-lasers');
    if(!svg)return;
    const reduce=window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if(reduce){
      svg.replaceChildren();
      svg.removeAttribute('viewBox');
      try{syncMobileCountdownBloom(true,false);}catch(e){}
      return;
    }
    const header=document.querySelector('.site-header');
    const jag=document.querySelector('.brand-jaguar-img')||document.querySelector('.brand-jaguar');
    if(!header||!jag){svg.replaceChildren();return;}
    const desktop=mq.matches;
    const targets=[];
    if(desktop){
      const tab=document.querySelector('.topnav button[aria-current="page"]')||document.querySelector('.topnav button[data-page="0"]');
      const title=document.querySelector('.header-holdings-title');
      if(tab)targets.push({cls:'header-laser-tab',el:tab,aim:'center'});
      if(title)targets.push({cls:'header-laser-title',el:title,aim:'left'});
    }else{
      // cc82 mobile: fog lamp to the Holdings tab; headlight to the
      // market-open countdown (#open-countdown), never the date line.
      const tab=document.querySelector('.topnav button[aria-current="page"]')||document.querySelector('.topnav button[data-page="0"]');
      const countdown=document.querySelector('#open-countdown');
      const cBox=countdown&&countdown.getBoundingClientRect();
      const countdownOn=!!(countdown&&cBox&&cBox.width>2&&cBox.height>2&&getComputedStyle(countdown).display!=='none'&&getComputedStyle(countdown).visibility!=='hidden');
      if(tab)targets.push({cls:'header-laser-tab',el:tab,aim:'center'});
      if(countdownOn)targets.push({cls:'header-laser-title',el:countdown,aim:'center'});
    }
    if(!targets.length){svg.replaceChildren();return;}
    const hr=header.getBoundingClientRect();
    const jr=jag.getBoundingClientRect();
    const w=hr.width,h=hr.height;
    // Source frame is 720x232 (webp). Map lamp pixels through the live image box
    // so origins track the car at every desktop width.
    // Headlight (front upper lamp) ≈ (675, 113); fog lamp (lower bumper, near
    // the front wheel) ≈ (679, 167). Nose tip x=713, mid-headlight y≈116.
    const jagX=(sx)=>jr.left-hr.left+(sx/720)*jr.width;
    const jagY=(sy)=>jr.top-hr.top+(sy/232)*jr.height;
    const noseX=jagX(713)+2;
    const midHeadY=jagY(116);
    const headX=jagX(675), headY=jagY(113);
    const fogX=jagX(679), fogY=jagY(167);
    svg.setAttribute('viewBox',`0 0 ${w} ${h}`);
    svg.setAttribute('width',String(w));
    svg.setAttribute('height',String(h));
    svg.setAttribute('preserveAspectRatio','none');
    const ns='http://www.w3.org/2000/svg';
    let defs=svg.querySelector('defs');
    if(!defs){defs=document.createElementNS(ns,'defs');svg.appendChild(defs);}
    let clip=defs.querySelector('#header-laser-clip');
    if(!clip){
      clip=document.createElementNS(ns,'clipPath');
      clip.setAttribute('id','header-laser-clip');
      const rect=document.createElementNS(ns,'rect');
      clip.appendChild(rect);
      defs.appendChild(clip);
    }
    const clipRect=clip.querySelector('rect');
    // Desktop: clip just left of the lamps so each beam is visible from its
    // lamp, without painting haze back across the rest of the car. Mobile
    // keeps the original clip at the front edge.
    // Desktop clip stays just left of the lamps (beams go right). Mobile
    // fog beam runs left to the Holdings tab, so the clip is the full header.
    const clipX=Math.max(0, desktop?Math.min(headX,fogX)-2:0);
    clipRect.setAttribute('x',String(clipX));
    clipRect.setAttribute('y','0');
    clipRect.setAttribute('width',String(Math.max(0,w-clipX)));
    clipRect.setAttribute('height',String(h));
    let group=svg.querySelector('g.header-lasers-beams');
    if(!group){
      group=document.createElementNS(ns,'g');
      group.setAttribute('class','header-lasers-beams');
      group.setAttribute('clip-path','url(#header-laser-clip)');
      svg.appendChild(group);
    }
    const keep=new Set();
    function beam(cls,x1,y1,x2,y2,delay,period){
      keep.add(cls+'-haze'); keep.add(cls+'-core');
      let haze=group.querySelector('path.'+cls+'-haze');
      let core=group.querySelector('path.'+cls+'-core');
      if(!haze){
        haze=document.createElementNS(ns,'path');
        haze.setAttribute('class','header-laser header-laser-haze '+cls+'-haze');
        group.appendChild(haze);
      }
      if(!core){
        core=document.createElementNS(ns,'path');
        core.setAttribute('class','header-laser header-laser-core '+cls+'-core');
        group.appendChild(core);
      }
      const d='M '+x1.toFixed(2)+' '+y1.toFixed(2)+' L '+x2.toFixed(2)+' '+y2.toFixed(2);
      haze.setAttribute('d',d);
      core.setAttribute('d',d);
      const len=Math.max(1,core.getTotalLength());
      const bolt=Math.min(36,Math.max(18,len*0.28));
      const frames=[
            {strokeDashoffset:bolt, opacity:0, offset:0},
            {strokeDashoffset:bolt*0.2, opacity:1, offset:0.08},
            {strokeDashoffset:-len, opacity:1, offset:0.32},
            {strokeDashoffset:-len, opacity:0, offset:0.48},
            {strokeDashoffset:-len, opacity:0, offset:1}
          ];
      const timing={duration:period, delay:delay, iterations:Infinity, easing:'linear'};
      // cc147: retarget the path without restarting the interval (preserve currentTime; never start a second animation)
      [haze,core].forEach(el=>{
        el.style.strokeDasharray=bolt+' '+len;
        const running=(el.getAnimations()||[]).find(a=>a.playState!=='idle'&&a.effect);
        if(running){
          const t=running.currentTime;
          const dur=running.effect.getTiming().duration;
          const del=running.effect.getTiming().delay;
          if(dur===period&&del===delay&&t!=null){
            try{running.effect.setKeyframes(frames);return;}catch(e){}
          }
          running.cancel();
          const a=el.animate(frames,timing);
          if(t!=null)a.currentTime=t;
          return;
        }
        el.style.strokeDashoffset=String(bolt);
        el.animate(frames,timing);
      });
    }
    const n=targets.length;
    const period=desktop?(n>=2?1000:500):1000;
    targets.forEach((t,i)=>{
      const br=t.el.getBoundingClientRect();
      // Title beam aims at the left edge (the G); other beams keep mid-target.
      let x2=(t.aim==='left'?br.left:(br.left+br.right)/2)-hr.left; // cc114: let (pages 2-5 reassign these; was a TypeError on every tab switch)
      let y2=(br.top+br.bottom)/2-hr.top;
      let x1,y1;
      if(desktop){
        if(t.cls==='header-laser-title'){
          x1=headX;y1=headY;
          // Holdings keeps its live path. Pages 2-5 reuse that exact path
          // when the viewport matches, so a title-box shift cannot move the G.
          const holdingsOn=!!document.querySelector('#holdings-page:not([aria-hidden="true"])');
          const vp=window.innerWidth+'x'+window.innerHeight;
          if(holdingsOn){
            holdingsTitleBeam={vp,x1,y1,x2,y2};
          }else if(holdingsTitleBeam&&holdingsTitleBeam.vp===vp){
            x1=holdingsTitleBeam.x1;y1=holdingsTitleBeam.y1;x2=holdingsTitleBeam.x2;y2=holdingsTitleBeam.y2;
          }
        }
        else if(t.cls==='header-laser-tab'){x1=fogX;y1=fogY;}
        else {x1=noseX;y1=midHeadY;}
      }else{
        // Mobile: origins are the actual headlight and fog-lamp pixels.
        if(t.cls==='header-laser-title'){x1=headX;y1=headY;}
        else if(t.cls==='header-laser-tab'){x1=fogX;y1=fogY;}
        else {x1=noseX;y1=midHeadY;}
      }
      const delay=desktop?(n>=2?i*(period/n):0):(t.cls==='header-laser-title'?500:0);
      beam(t.cls,x1,y1,x2,y2,delay,period);
    });
    try{syncMobileCountdownBloom(desktop, targets.some(t=>t.cls==='header-laser-title'));}catch(e){}
    // Drop stale beams when switching desktop/mobile.
    [...group.querySelectorAll('path')].forEach(p=>{
      const cls=[...p.classList].find(c=>/^header-laser-(tab|title|open)-(haze|core)$/.test(c));
      if(cls&&!keep.has(cls))p.remove();
    });
  }
  function layoutCc63(){
    try{fitHeaderRow();}catch(e){}
    layoutHeaderRoad();
    placeHoldingsExtras();
    layoutHeaderLasers();
    try{placeLandingCcLearn();}catch(e){}
    try{layoutSectorsMobile();}catch(e){}
    try{if(typeof paintHotOtd==='function')paintHotOtd();}catch(e){}
    try{if(typeof fitDonut==='function')fitDonut();}catch(e){}
  }
  window.layoutHeaderRoad=layoutHeaderRoad;
  window.layoutHeaderLasers=layoutHeaderLasers;
  window.addEventListener('resize',layoutCc63);
  mq.addEventListener?.('change',layoutCc63);
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',layoutCc63);
  else layoutCc63();
  window.addEventListener('load',layoutCc63);
  const navBtns=[...document.querySelectorAll('.topnav [data-page]')];
  navBtns.forEach(btn=>btn.addEventListener('click',()=>requestAnimationFrame(()=>requestAnimationFrame(layoutHeaderLasers))));
})();

/* cc100-cc112: header cat (Truffles) — walks the green header line (road on desktop, border on mobile); cc103 adds a 5-frame leap at the road steps. */
(function(){
  const header=document.querySelector('.site-header');
  if(!header)return;
  const base='/assets/cat/',V='?v=cc113',FPS=8,TICK=1000/FPS; // exactly 8fps (125ms/frame) everywhere
  const F=(n,w,h,cx)=>({src:base+n+'.png'+V,w,h,cx});
  const WALK=[1,2,3,4,5,6,7,8].map(n=>F('walk_r'+n,253,164,134.9)),NF=WALK.length;
  const POSE={idle:F('idle',253,164,134.9),sit:F('sit',253,164,134.9),lookup:F('lookup',253,164,134.9)};
  const LEAP=[F('leap_1',119,157,64),F('leap_2',190,116,107.7),F('leap_3',182,155,100.8),F('leap_4',255,113,135),F('leap_5',182,98,97)];
  const SEQ=[0,0,1,1,2,3,3,4,4],AIR0=4,AIRN=3; // leap frame per 125ms tick; airborne ticks 4-6
  // cc109: Feed the Cat frames (feet at canvas bottom; cx = body centre)
  const FEED={crouch:F('crouch',189,97,101.5),run:[F('run_1',242,118,134),F('run_2',232,129,130.3)],eat:[F('eat_1',139,97,62.3),F('eat_2',165,92,83.2),F('eat_3',149,110,72.3)],happy:F('happy_look',114,137,54.9)};
  // cc131: scare frames (native art faces LEFT -> nat:-1 so dir=-1 still means 'facing left')
  const SCARE={look:{...F('scare_look_left',210,111,94.9),nat:-1},prone:[{...F('scare_prone_1',255,73,115.2),nat:-1},{...F('scare_prone_2',268,76,118.4),nat:-1}],pounce:{...F('scare_pounce_open',210,106,100.4),nat:-1}};
  let TREAT=F('treat',56,39,27.3);const EAT_FRONT=(139-62.3-6); // treat ~27px wide on desktop; mouth reach in frame px
  // cc247: three treats (fish, chicken drumstick, little mouse); each click picks one at random, never the same as the previous click
  const TREATS=[TREAT,{...F('treat_chicken',56,39,28),src:'/assets/cat/treat_chicken.png?v=cc247',kind:'chicken'},{...F('treat_mouse',56,39,28),src:'/assets/cat/treat_mouse.png?v=cc247',kind:'mouse'}];TREATS[0].kind='fish';
  let lastTreat=-1;
  function pickTreat(){let i=Math.floor(Math.random()*TREATS.length);if(lastTreat>=0&&i===lastTreat)i=(i+1+Math.floor(Math.random()*(TREATS.length-1)))%TREATS.length;lastTreat=i;TREAT=TREATS[i];
    treat.src=catUrl(TREAT.src);treat.dataset.treatKind=TREAT.kind;} // treat ~27px wide on desktop; mouth reach in frame px
  /* cc228: fetch+decode every cat frame once into a kept blob: URL so walk swaps never revalidate on the network.
     Throwaway preloads (cc113) were eligible for GC; live cache-control is max-age=0, so each img.src swap could hitch. */
  const CAT_CACHE=new Map(),CAT_KEEP=[]; // src -> blob URL; CAT_KEEP holds decoded Images for the page lifetime
  const catUrl=src=>CAT_CACHE.get(src)||src;
  const ALL_CAT=[...WALK,...Object.values(POSE),...LEAP,FEED.crouch,...FEED.run,...FEED.eat,FEED.happy,...TREATS,SCARE.look,SCARE.pounce,...SCARE.prone,{src:'/assets/cat/truffles_icon.png?v=cc134'}];
  const catReady=Promise.all(ALL_CAT.map(async f=>{
    if(!f||!f.src||CAT_CACHE.has(f.src))return;
    try{
      const r=await fetch(f.src,{cache:'force-cache'});if(!r.ok)return;
      const url=URL.createObjectURL(await r.blob());
      const im=new Image();im.src=url;await im.decode().catch(()=>{});
      CAT_KEEP.push(im);CAT_CACHE.set(f.src,url);
    }catch(e){}
  }));
  const img=document.createElement('img');
  img.className='sff-cat';img.alt='';img.setAttribute('aria-hidden','true');img.decoding='async';img.draggable=false;
  img.src=POSE.idle.src;header.appendChild(img);
  const treat=document.createElement('img');
  treat.className='sff-cat-treat';treat.alt='';treat.setAttribute('aria-hidden','true');treat.draggable=false;treat.src=TREAT.src;treat.hidden=true;header.appendChild(treat);
  // cc110: two treat buttons (header right + above the Holdings tab, desktop) sharing one sequence and one cooldown
  const mkBtn=cls=>{const b=document.createElement('button');b.type='button';b.className='sff-feed-btn '+cls;b.innerHTML='<img class="cat-emo" src="/assets/cat/truffles_icon.png?v=cc134" alt="" aria-hidden="true" draggable="false">Give Truffles a Treat<img class="cat-emo is-flip" src="/assets/cat/truffles_icon.png?v=cc134" alt="" aria-hidden="true" draggable="false">'; /* cc134: tiny Truffles either side (right one mirrored to face the text) */b.setAttribute('aria-label','Give Truffles a Treat');header.appendChild(b);return b;};
  const btn=mkBtn('is-right'),btnTab=mkBtn('is-tab'),BTNS=[btn,btnTab];
  const desk=window.matchMedia('(min-width:1024px)');
  const still=window.matchMedia('(prefers-reduced-motion: reduce)');
  const ORG=134.9/253;
  const ROOF=[[.014,.297],[.049,.272],[.083,.272],[.118,.259],[.153,.177],[.188,.142],[.222,.108],[.257,.099],[.292,.078],[.326,.056],[.361,.039],[.396,.03],[.431,.03],[.465,.034],[.5,.052],[.535,.099],[.569,.134],[.604,.168],[.639,.224],[.674,.302],[.708,.31],[.743,.28],[.778,.289],[.812,.302],[.847,.319],[.882,.384],[.917,.397],[.951,.405],[.986,.47]]; // cc105: Jaguar top silhouette (fractions of the car image box), measured from jaguar-wheels.webp
  let g={w:390,floor:97,hx1:-1,hx2:-1,hump:0,h:76,k:0.5,cw:106,tx:-1,car:null};
  function geom(){
    try{fitHeaderRow();}catch(e){}
    const hr=header.getBoundingClientRect();
    g.w=header.clientWidth;
    let h=80;
    if(desk.matches){
      g.floor=header.clientHeight-1.1;
      const b=[...header.querySelectorAll('.topnav button')];
      if(b.length){const f=b[0].getBoundingClientRect(),l=b[b.length-1].getBoundingClientRect();
        g.hx1=f.left-hr.left-12;g.hx2=l.right-hr.left+12;g.hump=f.top-hr.top-8.6;}
    }else{
      g.floor=header.clientHeight;g.hx1=g.hx2=-1;
      const oa=document.getElementById('open-at')||document.querySelector('.market-clock-open');
      const ob=oa?oa.getBoundingClientRect().bottom-hr.top:40;
      h=Math.max(36,Math.min(64,g.floor-ob-3));
    }
    g.h=h;g.k=h/164;g.cw=253*g.k;cur=null;
    // cc105: invisible barrier at the car — its roofline becomes floor when the car sits in the cat's walking band
    g.car=null;
    const car=header.querySelector('.brand-jaguar-img');
    if(car){const r=car.getBoundingClientRect();
      if(r.width>20&&r.height>10&&r.bottom-hr.top>g.floor-h*0.5&&r.top-hr.top<g.floor){
        const pts=ROOF.map(([fx,fy])=>[r.left-hr.left+fx*r.width,r.top-hr.top+fy*r.height]);
        g.car={l:pts[0][0],r:pts[pts.length-1][0],pts};}}
    const t=[document.querySelector('.header-holdings-title'),document.getElementById('holdings-title')].find(e=>e&&e.getBoundingClientRect().width>0);
    g.tx=t?(r=>r.left+r.width/2-hr.left)(t.getBoundingClientRect()):-1;
    // cc114: no-sit zone under "Get Rich Slowly." (G to "ly.") and the P&L line beneath it — walk/run through only
    g.z=null;
    if(t){const tb=e=>{if(!e||e.hidden)return null;const q=document.createRange();q.selectNodeContents(e);const a=q.getBoundingClientRect();return a.width?a:null;};
      const a=tb(t),pl=desk.matches?tb(document.getElementById('header-launch-pnl')):null;
      if(a){g.z=[Math.min(a.left,pl?pl.left:1e9)-hr.left,Math.max(a.right,pl?pl.right:-1e9)-hr.left];}}
    placeBtn(hr);
  }
  function placeBtn(hr){ // cc109: absolutely positioned, so the header layout never moves
    const bw=btn.offsetWidth,bh=btn.offsetHeight;let x,y;
    const EX=b=>{const i=desk.matches&&b.querySelector('.cat-emo');return i&&i.offsetWidth?i.offsetWidth+4:0;}; // cc137: Truffles icons sit outside the border; keep room for them
    if(desk.matches){const s=header.querySelector('.brand-row .sff'),ck=header.querySelector('.market-clocks');
      const sr=s&&s.getBoundingClientRect(),cr=ck&&ck.getBoundingClientRect();
      x=(sr&&sr.width?sr.right-hr.left:g.w-36)-bw-EX(btn);y=Math.max(sr?sr.bottom:0,cr?cr.bottom:0)-hr.top+8;}
    else{const o=header.querySelector('.market-clock-open'),orc=o&&o.getBoundingClientRect();
      x=(orc&&orc.width?orc.left-hr.left:g.w-160)-bw-6;y=(orc&&orc.height?orc.top-hr.top+(orc.height-bh)/2:34);}
    btn.style.left=Math.max(4,Math.round(x))+'px';btn.style.top=Math.max(2,Math.round(y))+'px';
    const tb=desk.matches&&header.querySelector('.topnav button');
    if(tb){const r=tb.getBoundingClientRect(),pl=document.getElementById('header-launch-pnl');
      const box=e=>{if(!e||e.hidden)return null;const q=document.createRange();q.selectNodeContents(e);const a=q.getBoundingClientRect();return a.width?a:null;};
      const over=(a,pad)=>{if(!a)return 0;const b0=btnTab.getBoundingClientRect(),e=EX(btnTab),q={left:b0.left-e,right:b0.right+e,top:b0.top,bottom:b0.bottom};return q.right>a.left-pad&&q.left<a.right+pad&&q.bottom>a.top&&q.top<a.bottom?q.right-(a.left-pad):0;};
      btnTab.classList.remove('is-compact','is-micro');
      btnTab.style.visibility='';
      // cc111: on the "SAUL FINANCE FUND" title line (same vertical centre), left edge at the Holdings tab or just right of the title
      const t=box(header.querySelector('.brand-title-block h1')),blk=[header.querySelector('.header-holdings-kicker'),header.querySelector('.header-holdings-title'),header.querySelector('.header-holdings-launch'),pl].map(box);
      const onTitle=()=>{if(!t)return false;{const ic=btnTab.querySelector('.cat-emo'),iw=ic&&ic.offsetWidth?ic.offsetWidth:0;btnTab.style.left=Math.round(Math.max(r.left-12+4+iw/2,t.right+10+EX(btnTab))-hr.left)+'px';} /* cc209: left cat emoji centred over the left 90-degree road corner (x1 = first tab left - 12) */btnTab.style.top=Math.round((t.top+t.bottom)/2-btnTab.offsetHeight/2-hr.top)+'px';return !blk.some(a=>over(a,8));};
      if(!onTitle()){btnTab.classList.add('is-compact');
        if(!onTitle()){btnTab.classList.remove('is-compact'); // too narrow (≈1024-1180px): keep the cc110 spot above the Holdings tab
          const put=()=>{btnTab.style.left=Math.round(r.left+EX(btnTab)-hr.left)+'px';btnTab.style.top=Math.round(r.top-hr.top-8.6-btnTab.offsetHeight-6)+'px';};
          const hitAny=pad=>Math.max(0,...blk.map(a=>over(a,pad)));put();if(hitAny(6)){btnTab.classList.add('is-compact');put();const o=hitAny(6);if(o){const cr=header.querySelector('.brand-jaguar-img')?.getBoundingClientRect(),minL=cr&&cr.width?cr.right+4+EX(btnTab):0;btnTab.style.left=Math.round(Math.max(minL,r.left+EX(btnTab)-o)-hr.left)+'px';const P=box(pl);if(P&&over(P,4)){const nav=header.querySelector('.topnav').getBoundingClientRect(),i=btnTab.querySelector('.cat-emo').getBoundingClientRect(),b0=btnTab.getBoundingClientRect(),dy=Math.min(P.bottom+1-i.top,nav.top-2-b0.bottom);if(dy>0)btnTab.style.top=Math.round(b0.top+dy-hr.top)+'px';}}}
          /* cc217: still touching a heading line? slide down, never past the road hump over the tabs */
          for(const a of blk){if(!a)continue;const b0=btnTab.getBoundingClientRect(),e=EX(btnTab);if(b0.right+e>a.left-4&&b0.left-e<a.right+4&&b0.bottom>a.top&&b0.top<a.bottom+1){const dy=a.bottom+2-b0.top;if(b0.bottom+dy<=r.top-8.6-1)btnTab.style.top=Math.round(b0.top+dy-hr.top)+'px';}}
          {const hit=()=>{const b0=btnTab.getBoundingClientRect(),e=EX(btnTab);return blk.some(a=>a&&b0.right+e>a.left-4&&b0.left-e<a.right+4&&b0.bottom>a.top&&b0.top<a.bottom+1);};
           if(hit()){btnTab.classList.remove('is-compact');btnTab.classList.add('is-micro'); /* last resort on very small windows: micro button (no cat icons) tucked right of the car, above the hump */
             const cr=header.querySelector('.brand-jaguar-img')?.getBoundingClientRect(),minL=cr&&cr.width?cr.right+4:r.left;
             btnTab.style.left=Math.round(Math.max(minL,r.left-btnTab.offsetWidth/2)-hr.left)+'px';btnTab.style.top=Math.round(r.top-8.6-btnTab.offsetHeight-3-hr.top)+'px';
             if(hit())btnTab.style.visibility='hidden';}} /* truly no room (≈1024px and short): hide this copy; the right-hand treat button still feeds Truffles */}}} // cc137: never push the left Truffles onto the car // never cover the launch P&L line
    placeRight(hr);
    try{window.fitAudioDock&&window.fitAudioDock();}catch(e){}
  }
  // cc206: desktop — the right treat button sits on the same line as the left one, mirrored about the centre heading (same gap), left of the live TFSA block; the TFSA block shifts right only as far as needed. Falls back to the under-clock spot when it cannot fit.
  function placeRight(hr){
    const aside=header.querySelector('.header-holdings-aside');if(aside)aside.style.transform='';
    btn.classList.remove('is-compact','is-micro');
    if(!desk.matches||!aside)return;
    const rng=e=>{if(!e||e.hidden)return null;const q=document.createRange();q.selectNodeContents(e);const a=q.getBoundingClientRect();return a.width?a:null;};
    const head=rng(header.querySelector('.header-holdings-heading')),copyEl=aside.querySelector('.page-one-heading-copy');let copy=rng(copyEl),cr=(a=>a.length?{left:Math.min(...a.map(r=>r.left)),right:Math.max(...a.map(r=>r.right)),top:Math.min(...a.map(r=>r.top)),bottom:Math.max(...a.map(r=>r.bottom)),width:1}:null)([rng(header.querySelector('.market-clock-close')),rng(header.querySelector('.market-clock-open'))].filter(Boolean)); /* cc217: leftmost visible clock (MARKET CLOSES shows in session) */
    const tb=btnTab.getBoundingClientRect();
    const ck_row=()=>{return rng(document.getElementById('open-countdown'))};
    if(!head||!cr||!tb.width)return;
    /* cc217: TFSA block parked under the clocks (market hours) is not in this row: never shift it, treat it as zero-width */
    const parked=!copy||copy.top>hr.bottom-4;const setSh=v=>{if(!parked)aside.style.transform=v;};
    if(parked)copy={left:cr.left-12,right:cr.left-12,top:0,bottom:0,width:0};
    /* cc209: right edge of the right treat button sits directly above the right 90-degree road corner (x2 = last tab right + 12, see layoutHeaderRoad); the TFSA block moves out of its way */
    {const nb=[...header.querySelectorAll('.topnav button')];if(nb.length){const lastR=nb[nb.length-1].getBoundingClientRect().right+12;
      for(const mode of ['','is-compact','is-micro']){btn.classList.remove('is-compact','is-micro');if(mode)btn.classList.add(mode);
        const W=btn.offsetWidth,e=EXi(btn),left=lastR-W,visL=left-e,visR=lastR+e;
        if(visR+8>cr.left)continue; // would run into the clock
        let sh=0;
        if(copy.right+10>visL&&copy.left-10<visR){
          const sr=visR+10-copy.left,sl=copy.right+10-visL,okR=copy.right+sr+10<=cr.left,okL=copy.left-sl>=head.right+10;
          if(okR&&(!okL||sr<=sl))sh=sr;else if(okL)sh=-sl;else continue;}
        btn.style.left=Math.round(left-hr.left)+'px';btn.style.top=Math.round(tb.top-hr.top-(btn.offsetHeight-btnTab.offsetHeight)/2)+'px';
        if(sh)setSh('translateX('+Math.round(sh)+'px)');
        return;}
      btn.classList.remove('is-compact','is-micro');}}
    const eT=EXi(btnTab),G=head.left-(tb.right+eT);if(!(G>8))return;
    const wFor=compact=>{btn.classList.toggle('is-compact',compact);return btn.offsetWidth+2*EXi(btn);};
    const gapFor=W=>Math.min(G,(cr.left-12-head.right-W-copy.width)/2);
    let W=wFor(false),g=gapFor(W);
    if(g<24){W=wFor(true);g=gapFor(W);}
    if(g<12){btn.classList.remove('is-compact');
      /* cc208: narrower windows — micro-size button (no cat icons) in the gap left of the clock, on the clock's row */
      btn.classList.add('is-micro');const bw=btn.offsetWidth,bh=btn.offsetHeight,cl=ck_row();
      let space=cr.left-copy.right-14-bw,sh=0;
      if(space<0){sh=Math.min(-space,Math.max(0,copy.left-head.right-10));space+=sh;if(sh)setSh('translateX('+(-Math.round(sh))+'px)');}
      if(cl&&space>=0){btn.style.left=Math.round(copy.right-sh+7+space/2-hr.left)+'px';btn.style.top=Math.round((cl.top+cl.bottom)/2-bh/2-hr.top)+'px';return;}
      btn.classList.remove('is-micro');return;} // not enough room: keep the original spot
    btn.classList.remove('is-micro');
    const e=EXi(btn),left=head.right+g,top=tb.top-hr.top-(btn.offsetHeight-btnTab.offsetHeight)/2;
    btn.style.left=Math.round(left+e-hr.left)+'px';btn.style.top=Math.round(top)+'px';
    const shift=Math.max(0,Math.round(left+W+g-copy.left));
    if(shift)setSh('translateX('+shift+'px)');
  }
  function EXi(b){const i=desk.matches&&b.querySelector('.cat-emo');return i&&i.offsetWidth?i.offsetWidth+4:0;}
  {const pl=document.getElementById('header-launch-pnl');if(pl&&window.MutationObserver)new MutationObserver(()=>requestAnimationFrame(()=>placeBtn(header.getBoundingClientRect()))).observe(pl,{attributes:true,childList:true,characterData:true,subtree:true});} // cc110: re-place when the launch P&L line fills in
  const EXT=Math.max(ORG,1-ORG);const lo=()=>g.cw*EXT, hi=()=>g.w-g.cw*EXT; // keeps whole cat on the line either facing
  const roadAt=c=>(g.hx1>=0&&c>=g.hx1&&c<=g.hx2)?g.hump:g.floor;
  function roofAt(c){const p=g.car.pts;for(let i=1;i<p.length;i++){if(c<=p[i][0]){const a=p[i-1],b=p[i],u=(c-a[0])/(b[0]-a[0]||1);return a[1]+(b[1]-a[1])*Math.max(0,Math.min(1,u));}}return p[p.length-1][1];}
  const floorAt=c=>(g.car&&c>=g.car.l&&c<=g.car.r)?Math.min(roadAt(c),roofAt(c)):roadAt(c);
  let c=0,y=0,dir=1,state='walk',target=0,until=0,walkUntil=0,frame=0,ft=0,last=0,lookCool=0,cur=null,fr=POSE.idle,L=null;
  const rnd=(a,b)=>a+Math.random()*(b-a);
  function pickTarget(){
    const a=lo(),b=hi();
    let t=rnd(a,b),n=0;while(Math.abs(t-c)<120&&n++<6)t=rnd(a,b);
    target=Math.max(a,Math.min(b,t));dir=target>=c?1:-1;state='walk';
  }
  let pendPose=null;
  const noSit=x=>!!g.z&&x>g.z[0]-g.cw*0.3&&x<g.z[1]+g.cw*0.3; // body mostly outside the zone before any pause
  function pose(p,ms,now){if(noSit(c)){pendPose=[p,ms];state='walk';return;}pendPose=null;state='pose';fr=p;until=now+ms;} // cc114: pauses wait until he is past the title zone
  function resume(now){walkUntil=now+rnd(3000,5000);}
  let edgeHold=false; // cc139 (mobile only): at a screen edge he stops, pauses on the idle frame, then turns and walks back
  function edgeTurn(now){pendPose=null;state='pose';fr=POSE.idle;until=now+rnd(650,950);edgeHold=true;}
  function draw(){
    const k=g.k;
    const src=catUrl(fr.src);if(cur!==fr){cur=fr;img.src=src;img.style.width=(fr.w*k)+'px';img.style.height=(fr.h*k)+'px';img.style.transformOrigin=(fr.cx/fr.w*100).toFixed(2)+'% 100%';}
    img.style.transform=`translate3d(${(c-fr.cx*k).toFixed(1)}px,${(y-fr.h*k).toFixed(1)}px,0) scaleX(${dir*(fr.nat||1)})`;
  }
  function edgeAhead(){ // road step within reach in the walking direction
    const d=g.cw*0.45,es=[];if(g.hx1>=0)es.push(g.hx1,g.hx2);if(g.car)es.push(g.car.l,g.car.r);
    let best=null;
    for(const e of es){const ahead=(e-c)*dir;if(ahead>0&&ahead<=d&&Math.abs(floorAt(e-dir*1.5)-floorAt(e+dir*1.5))>3&&(best===null||ahead<(best-c)*dir))best=e;}
    return best;
  }
  // cc122: shared lazy AudioContext (created/resumed on a button click) + a synthesized 'mew' (Web Audio only, no audio files)
  window.sffAudio=window.sffAudio||(()=>{let ac=null;return create=>{try{const C=window.AudioContext||window.webkitAudioContext;if(!C)return null;
    if(!ac&&create)ac=new C();if(ac&&ac.state==='suspended')ac.resume();return ac;}catch(e){return null;}};})();
  function meow(){const AC=window.sffAudio(false);if(!AC)return;
    try{const t=AC.currentTime+0.02,D=0.62,out=AC.createGain();out.gain.value=0.2;out.connect(AC.destination);
      const o=AC.createOscillator();o.type='sawtooth';o.frequency.setValueAtTime(600,t);o.frequency.exponentialRampToValueAtTime(900,t+0.17);o.frequency.exponentialRampToValueAtTime(500,t+D);
      const vib=AC.createOscillator(),vd=AC.createGain();vib.frequency.value=6.5;vd.gain.value=14;vib.connect(vd);vd.connect(o.frequency);
      const env=AC.createGain();env.gain.setValueAtTime(0.0001,t);env.gain.exponentialRampToValueAtTime(1,t+0.05);env.gain.setValueAtTime(1,t+0.32);env.gain.exponentialRampToValueAtTime(0.0001,t+D);
      const f1=AC.createBiquadFilter(),f2=AC.createBiquadFilter(),g1=AC.createGain(),g2=AC.createGain();f1.type=f2.type='bandpass';f1.Q.value=6;f2.Q.value=9;g1.gain.value=1.4;g2.gain.value=0.9;
      f1.frequency.setValueAtTime(320,t);f1.frequency.linearRampToValueAtTime(760,t+D*0.75); // 'ee' -> 'ow' vowel formants
      f2.frequency.setValueAtTime(2300,t);f2.frequency.linearRampToValueAtTime(1150,t+D*0.75);
      const lp=AC.createBiquadFilter();lp.type='lowpass';lp.frequency.value=3200;
      o.connect(env);env.connect(f1);env.connect(f2);f1.connect(g1);f2.connect(g2);g1.connect(lp);g2.connect(lp);lp.connect(out);
      o.start(t);vib.start(t);o.stop(t+D+0.05);vib.stop(t+D+0.05);setTimeout(()=>{try{out.disconnect();}catch(e){}},(D+0.4)*1000);}catch(e){}}
  function chirp(){const AC=window.sffAudio(false);if(!AC)return; // cc123: curious 'mrrp?' trill on treat drop (~0.25 s, rising, light tremolo)
    try{const t=AC.currentTime+0.02,D=0.26,out=AC.createGain();out.gain.value=0.17;out.connect(AC.destination);
      const o=AC.createOscillator();o.type='triangle';o.frequency.setValueAtTime(520,t);o.frequency.exponentialRampToValueAtTime(610,t+0.1);o.frequency.exponentialRampToValueAtTime(980,t+D);
      const tr=AC.createOscillator(),td=AC.createGain(),env=AC.createGain();tr.frequency.value=28;td.gain.value=0.35;
      env.gain.setValueAtTime(0.0001,t);env.gain.exponentialRampToValueAtTime(0.65,t+0.03);env.gain.setValueAtTime(0.65,t+D*0.7);env.gain.exponentialRampToValueAtTime(0.0001,t+D);
      tr.connect(td);td.connect(env.gain);const bp=AC.createBiquadFilter();bp.type='bandpass';bp.frequency.value=900;bp.Q.value=1.2;
      o.connect(env);env.connect(bp);bp.connect(out);o.start(t);tr.start(t);o.stop(t+D+0.05);tr.stop(t+D+0.05);setTimeout(()=>{try{out.disconnect();}catch(e){}},(D+0.4)*1000);}catch(e){}}
  function purr(){const AC=window.sffAudio(false);if(!AC)return; // cc123: soft ~1.8 s purr — ~25 Hz amplitude-modulated low-passed noise + low oscillator
    try{const t=AC.currentTime+0.02,D=1.8,out=AC.createGain();out.gain.setValueAtTime(0.0001,t);out.gain.exponentialRampToValueAtTime(0.16,t+0.25);out.gain.setValueAtTime(0.16,t+D-0.5);out.gain.exponentialRampToValueAtTime(0.0001,t+D);out.connect(AC.destination);
      const nb=AC.createBuffer(1,AC.sampleRate*2,AC.sampleRate),d=nb.getChannelData(0);for(let i=0;i<d.length;i++)d[i]=Math.random()*2-1;
      const ns=AC.createBufferSource();ns.buffer=nb;const lp=AC.createBiquadFilter();lp.type='lowpass';lp.frequency.value=320;lp.Q.value=1;
      const lo=AC.createOscillator();lo.type='sine';lo.frequency.value=52;const lg=AC.createGain();lg.gain.value=0.5;
      const am=AC.createGain();am.gain.value=0.5;const mod=AC.createOscillator(),md=AC.createGain();mod.frequency.value=25;md.gain.value=0.5;mod.connect(md);md.connect(am.gain);
      ns.connect(lp);lp.connect(am);lo.connect(lg);lg.connect(am);am.connect(out);
      [ns,lo,mod].forEach(n=>{n.start(t);n.stop(t+D+0.05);});setTimeout(()=>{try{out.disconnect();}catch(e){}},(D+0.4)*1000);}catch(e){}}
  function munch(dur){const AC=window.sffAudio(false);if(!AC)return; // cc126: rhythmic crunches for the eating phase (~5/s, jittered filtered-noise bursts)
    try{const t0=AC.currentTime+0.03,out=AC.createGain();out.gain.value=0.14;out.connect(AC.destination);
      const nb=AC.createBuffer(1,Math.round(AC.sampleRate*0.09),AC.sampleRate),d=nb.getChannelData(0);
      for(let i=0;i<d.length;i++){const k=i/d.length;d[i]=(Math.random()*2-1)*Math.pow(1-k,2.2)*(Math.random()<0.35?1:0.45);} // grainy crunch texture
      let t=t0;const end=t0+dur-0.08;
      while(t<end){const ns=AC.createBufferSource();ns.buffer=nb;ns.playbackRate.value=0.8+Math.random()*0.45; // slight pitch jitter
        const bp=AC.createBiquadFilter();bp.type='bandpass';bp.frequency.value=1500+Math.random()*1700;bp.Q.value=1.4;
        const hp=AC.createBiquadFilter();hp.type='highpass';hp.frequency.value=380;
        const g=AC.createGain(),v=0.7+Math.random()*0.3;g.gain.setValueAtTime(0.0001,t);g.gain.exponentialRampToValueAtTime(v,t+0.006);g.gain.exponentialRampToValueAtTime(0.0001,t+0.075+Math.random()*0.03);
        ns.connect(bp);bp.connect(hp);hp.connect(g);g.connect(out);ns.start(t);ns.stop(t+0.12);
        t+=0.2*(0.8+Math.random()*0.4);} // ~5 crunches/s with timing jitter
      setTimeout(()=>{try{out.disconnect();}catch(e){}},(dur+0.5)*1000);}catch(e){}}
  // cc109: Feed the Cat — treat drop, crouch, run (2x walk), eat 3.0s, happy + hearts 2s, resume.
  let feedReq=false,FD=null,coolUntil=0,coolT=0;
  const DROP=600,CROUCH=375,EAT=3000,HAPPY=2000,COOL=10000;
  const mark=p=>{header.dataset.catFeed=p;};
  function segment(){ // flat-ish stretch of line the cat is on (no step or car edge inside)
    const es=[0,g.w];if(g.hx1>=0)es.push(g.hx1,g.hx2);if(g.car)es.push(g.car.l,g.car.r);
    let a=0,b=g.w;for(const e of es){if(e<=c&&e>a)a=e;if(e>c&&e<b)b=e;}
    return [Math.max(a,lo()),Math.min(b,hi())];
  }
  function treatDraw(x,yb,op){const k=g.k,w=TREAT.w*k,h=TREAT.h*k;treat.style.width=w+'px';treat.style.height=h+'px';
    treat.style.transform=`translate3d(${(x-w/2).toFixed(1)}px,${(yb-h+1*k).toFixed(1)}px,0)`;treat.style.opacity=op;}
  function hearts(x,yb,staticy){
    const n=6+Math.floor(Math.random()*3);
    for(let i=0;i<n;i++){const s=document.createElement('span');s.className='sff-cat-heart'+(staticy?' still':'');s.setAttribute('aria-hidden','true');
      s.textContent=i%2?'\u{1F49A}':'\u2764\uFE0F';
      const hx=x+(Math.random()-0.5)*g.cw*0.75,hy=yb-g.h*(0.55+Math.random()*0.45);
      s.style.left=hx.toFixed(1)+'px';s.style.top=hy.toFixed(1)+'px';s.style.fontSize=Math.round(Math.max(10,g.h*0.17+Math.random()*4))+'px';
      s.style.animationDelay=(i*0.12).toFixed(2)+'s';s.style.setProperty('--dx',((Math.random()-0.5)*24).toFixed(0)+'px');
      header.appendChild(s);setTimeout(()=>s.remove(),HAPPY+600);}
  }
  function cooldown(ms){BTNS.forEach(b=>b.disabled=true);clearTimeout(coolT);coolUntil=Math.max(coolUntil,performance.now()+ms);
    coolT=setTimeout(()=>{if(state==='feed'||feedReq)return;BTNS.forEach(b=>b.disabled=false);mark('ready');},Math.max(0,coolUntil-performance.now()));}
  let feedSrc=null;
  function treatSpot(){ // cc114: directly under the button that was clicked, on whatever surface is below it (floor, raised line or car roof)
    const hr=header.getBoundingClientRect(),r=feedSrc&&feedSrc.getBoundingClientRect();
    let x=r&&r.width?r.left+r.width/2-hr.left:g.w/2;
    x=Math.max(lo(),Math.min(hi(),x));
    if(g.z){const zm=g.cw*0.3+EAT_FRONT*g.k+4;if(x>g.z[0]-zm&&x<g.z[1]+zm){const L1=g.z[0]-zm,R1=g.z[1]+zm;x=(x-L1<=R1-x&&L1>=lo())||R1>hi()?L1:R1;}} // cc114: never land the treat under the title zone
    const m=EAT_FRONT*g.k+4,es=[];if(g.hx1>=0)es.push(g.hx1,g.hx2);if(g.car)es.push(g.car.l,g.car.r);
    for(const e of es){if(Math.abs(x-e)<m)x=e+(x>=e?1:-1)*m;} // keep clear of a step so cat + treat share one surface
    return Math.max(lo(),Math.min(hi(),x));
  }
  function beginFeed(now){
    feedReq=false;const tx=treatSpot();dir=(tx-c)>=0?1:-1;
    FD={ph:'drop',t0:now,tx,L:null,v:Math.max(g.h*1.4,Math.abs(tx-c)/4)};state='feed';fr=POSE.idle; // run: 2x walk speed, faster on long cross-header runs (≤~4s)
    treat.hidden=false;treatDraw(tx,floorAt(tx)-g.h*0.9,1);mark('drop');chirp();
  }
  function feedTick(now,dt){
    const el=now-FD.t0,fy=floorAt(FD.tx);
    if(FD.ph==='drop'){
      if(el<400){const u=el/400;treatDraw(FD.tx,fy-g.h*0.9*(1-u*u),1);}
      else if(el<DROP){treatDraw(FD.tx,fy-Math.sin(Math.PI*(el-400)/200)*g.h*0.1,1);}
      else{treatDraw(FD.tx,fy,1);FD.ph='crouch';FD.t0=now;fr=FEED.crouch;mark('crouch');}
    }else if(FD.ph==='crouch'){fr=FEED.crouch;
      if(el>=CROUCH){FD.ph='run';FD.t0=now;mark('run');}
    }else if(FD.ph==='run'){ // cc112: run from wherever he is (roof, hump, floor) to the fixed treat, leaping any step on the way
      const reach=EAT_FRONT*g.k,sd=(FD.tx-c)>=0?1:-1,stop=Math.max(lo(),Math.min(hi(),FD.tx-sd*reach));
      if(Math.abs(stop-c)<1.5||el>15000){c=stop;dir=sd;FD.ph='eat';FD.t0=now;mark('eat');munch(EAT/1000);}
      else{dir=stop>c?1:-1;const e=edgeAhead();
        if(e!==null&&(e-c)*dir<(stop-c)*dir){const d=g.cw*0.45,c1=Math.max(lo(),Math.min(hi(),e+dir*d));FD.L={t0:now,c0:c,c1,f0:floorAt(c),f1:floorAt(c1)};FD.ph='leap';}
        else{fr=FEED.run[Math.floor(el/TICK)%2];const step=FD.v*dt;
          c=Math.abs(stop-c)<=step?stop:c+dir*step;}}
    }else if(FD.ph==='leap'){const L2=FD.L,le=now-L2.t0,ti=Math.floor(le/TICK);
      if(ti>=SEQ.length){c=L2.c1;y=L2.f1;FD.L=null;FD.ph='run';}
      else{fr=LEAP[SEQ[ti]];const u=Math.max(0,Math.min(1,(le-AIR0*TICK)/(AIRN*TICK)));c=L2.c0+(L2.c1-L2.c0)*u;y=L2.f0+(L2.f1-L2.f0)*u-Math.sin(Math.PI*u)*g.h*0.35;}
    }else if(FD.ph==='eat'){
      fr=FEED.eat[Math.min(23,Math.floor(el/TICK))%3]; // 24 ticks @8fps = exactly 3.0s
      treatDraw(FD.tx,fy,Math.max(0,1-el/EAT).toFixed(3));
      if(el>=EAT){treat.hidden=true;FD.ph='happy';FD.t0=now;fr=FEED.happy;mark('happy');meow();setTimeout(purr,650);hearts(c,floorAt(c),false);}
    }else if(FD.ph==='happy'){fr=FEED.happy;
      if(el>=HAPPY){FD=null;mark('done');pickTarget();resume(now);cooldown(2500);}
    }
  }
  // cc131: scare reaction to Rev the Car (desktop only). Zone = from the car's headlights (front edge) to the right end of the Holdings tab;
  // if he is on the car he hops off in front of it first. Timeline mirrors the 8 s rev: look-left -> prone (alternating @8fps) -> pounce from 4.5 s.
  let SC=null;
  function scareZone(){const hr=header.getBoundingClientRect(),car=header.querySelector('.brand-jaguar-img'),tab=header.querySelector('.topnav button');
    if(!car||!tab)return null;const cr=car.getBoundingClientRect(),tr=tab.getBoundingClientRect();if(!cr.width||!tr.width)return null;
    return {x0:cr.right-hr.left,x1:tr.right-hr.left};}
  function scareBegin(t0,total,peak){
    try{
      if(!desk.matches||still.matches||state==='feed'||FD||feedReq)return false; // treat active (or reduced motion): no scare
      geom();const z=scareZone();if(!z)return false;
      if(state==='leap'&&L){c=L.c1;y=L.f1;L=null;}
      const onCar=!!g.car&&c>=g.car.l&&c<=g.car.r&&floorAt(c)<roadAt(c)-2;
      if(!onCar&&!(c>=z.x0&&c<=z.x1))return false;
      pendPose=null;state='scare';dir=-1;
      SC={t0:t0||performance.now(),total:total||8000,peak:peak||4500,z,hop:null,lookEnd:1500};
      if(onCar){const land=Math.min(z.x1,Math.max(z.x0+g.cw*0.45,z.x0+6));
        SC.hop={t0:SC.t0,dur:700,c0:c,c1:land,f0:y,f1:roadAt(land)};SC.lookEnd=1700;dir=1;}
      mark('scare');return true;
    }catch(e){SC=null;if(state==='scare')state='walk';return false;}
  }
  /* cc229: real CC0 cat hiss (Zabuhailo). Preload fetch+decode so the scare plays instantly; fall back to the cc133 synth only if the file fails. */
  const HISS_URL='/assets/cat/hiss.mp3?v=cc229',HISS_GAIN=1.035; // sample -18.1 LUFS vs old render -18.4 LUFS
  let hissBuf=null,hissRaw=null;
  const hissDecode=()=>{const AC=window.sffAudio&&window.sffAudio(false);if(!AC||!hissRaw||hissBuf)return;
    AC.decodeAudioData(hissRaw.slice(0)).then(b=>{hissBuf=b;}).catch(()=>{});};
  (async()=>{try{const r=await fetch(HISS_URL,{cache:'force-cache'});if(!r.ok)return;hissRaw=await r.arrayBuffer();hissDecode();
    document.addEventListener('pointerdown',hissDecode,{passive:true});}catch(e){}})();
  function hissSynth(){const AC=window.sffAudio(false);if(!AC)return; // cc133 fallback: synthesized cat hiss (high-passed white noise, attack/sustain/decay ~0.95 s)
    try{const t=AC.currentTime+0.02,D=0.95,out=AC.createGain();out.gain.value=0.15;out.connect(AC.destination);
      const nb=AC.createBuffer(1,Math.round(AC.sampleRate*(D+0.1)),AC.sampleRate),d=nb.getChannelData(0);for(let i=0;i<d.length;i++)d[i]=Math.random()*2-1;
      const ns=AC.createBufferSource();ns.buffer=nb;const hp=AC.createBiquadFilter();hp.type='highpass';hp.frequency.value=2500;hp.Q.value=0.8;
      const pk=AC.createBiquadFilter();pk.type='peaking';pk.frequency.value=4800;pk.Q.value=1.5;pk.gain.value=6;
      const env=AC.createGain();env.gain.setValueAtTime(0.0001,t);env.gain.exponentialRampToValueAtTime(1,t+0.06);env.gain.setValueAtTime(1,t+0.62);env.gain.exponentialRampToValueAtTime(0.0001,t+D);
      const fl=AC.createOscillator(),fd=AC.createGain();fl.frequency.value=31;fd.gain.value=0.15;fl.connect(fd);fd.connect(env.gain);
      ns.connect(hp);hp.connect(pk);pk.connect(env);env.connect(out);ns.start(t);fl.start(t);ns.stop(t+D+0.05);fl.stop(t+D+0.05);
      setTimeout(()=>{try{out.disconnect();}catch(e){}},(D+0.4)*1000);}catch(e){}}
  function hiss(){const AC=window.sffAudio(false);if(!AC)return;
    const play=buf=>{const t=AC.currentTime+0.02,src=AC.createBufferSource();src.buffer=buf;const out=AC.createGain();out.gain.value=HISS_GAIN;src.connect(out);out.connect(AC.destination);src.start(t);setTimeout(()=>{try{out.disconnect();}catch(e){}},(buf.duration+0.5)*1000);};
    if(hissBuf){try{play(hissBuf);return;}catch(e){}}
    if(hissRaw){AC.decodeAudioData(hissRaw.slice(0)).then(b=>{hissBuf=b;try{play(b);}catch(e){hissSynth();}}).catch(()=>hissSynth());return;}
    hissSynth();
  }
  function scareFinish(){SC=null;if(state==='scare'){state='walk';dir=-1;const n=performance.now();pickTarget();resume(n);mark('scare-end');}}
  function scareEnd(){if(!SC){if(state==='scare')scareFinish();return;}
    if(SC.hissUntil){if(document.hidden)scareFinish();return;} // already hissing: let it finish (the rev reset calls end() again)
    if(document.hidden||!desk.matches){scareFinish();return;} // tab hidden / mobile / already hissing: straight back to normal
    SC.hop=null;c=Math.max(lo(),Math.min(hi(),c));SC.hissUntil=performance.now()+1000;fr=SCARE.pounce;dir=-1;hiss();mark('scare-hiss');} // cc133: hold the pounce and hiss, then walk on
  function scareTick(now){
    const el=now-SC.t0;
    if(SC.hissUntil){fr=SCARE.pounce;dir=-1;if(now>=SC.hissUntil)scareFinish();return;}
    if(el>=SC.total+600){scareEnd();return;} // safety: never outlive the rev sequence
    const h=SC.hop;
    if(h){const u=Math.min(1,(now-h.t0)/h.dur);fr=LEAP[[1,2,3,3,4][Math.min(4,Math.floor(u*5))]];dir=1;
      c=h.c0+(h.c1-h.c0)*u;y=h.f0+(h.f1-h.f0)*u-Math.sin(Math.PI*u)*g.h*0.3;
      if(u>=1){c=h.c1;y=h.f1;SC.hop=null;dir=-1;}return;}
    dir=-1;
    fr=el<SC.lookEnd?SCARE.look:SCARE.pounce; // cc132: look-left, then straight to the defensive pounce until the reset (prone frames dropped)
  }
  window.sffCatScare={begin:scareBegin,end:scareEnd,zone:()=>{try{return scareZone();}catch(e){return null;}},state:()=>({state,c:Math.round(c),y:Math.round(y),dir,frame:fr&&fr.src.split('/').pop().split('?')[0],hop:!!(SC&&SC.hop)}),
    _place:x=>{geom();c=x;y=floorAt(x);state='walk';target=x;walkUntil=performance.now()+60000;}}; // _place: test hook only
  const onFeed=e=>{
    if(!desk.matches)return; // cc118: treat sequence is desktop-only (mobile: Truffles just wanders)
    if(e.currentTarget.disabled)return;feedSrc=e.currentTarget;cooldown(COOL);pickTreat(); // cc247
    window.sffAudio(true); // unlock audio on the click so the mew can play at the happy pose
    if(still.matches){feedStill();return;}
    feedReq=true;mark('wait');
  };
  BTNS.forEach(b=>b.addEventListener('click',onFeed));
  function feedStill(){ // reduced motion: treat appears at the fixed spot, happy pose, static hearts — no running
    geom();const tx=treatSpot();
    treat.hidden=false;treatDraw(tx,floorAt(tx),1);fr=POSE.sit;dir=tx>=c?1:-1;draw();mark('drop');chirp();
    setTimeout(()=>{fr=FEED.happy;draw();hearts(c,floorAt(c),true);mark('happy');meow();setTimeout(purr,650);
      setTimeout(()=>{treat.hidden=true;fr=POSE.sit;dir=1;draw();mark('done');},HAPPY);},500);
  }
  function tick(now){
    const dt=Math.min(0.05,(now-(last||now))/1000);last=now;
    if(feedReq&&state!=='leap'&&state!=='feed'&&state!=='scare')beginFeed(now); // mid-leap: waits for the landing
    if(state==='feed'&&FD)feedTick(now,dt);
    else if(state==='scare'&&SC)scareTick(now);
    else if(state==='walk'){
      const e=edgeAhead();
      if(e!==null){const d=g.cw*0.45,c1=Math.max(lo(),Math.min(hi(),e+dir*d));
        if((c1-e)*dir<d*0.5){dir=-dir;target=dir>0?rnd(c+120,hi()):rnd(lo(),c-120);target=Math.max(lo(),Math.min(hi(),target));} // no room to land past the edge (car end at the screen edge): turn back
        else{L={t0:now,c0:c,c1,f0:floorAt(c),f1:floorAt(c1)};state='leap';}}
      else{
        c+=dir*g.h*0.7*dt; // ~stride per 8-frame cycle, scaled to size
        if(!desk.matches){const a=lo(),b=hi();if((dir<0&&c<=a)||(dir>0&&c>=b)){c=dir<0?a:b;edgeTurn(now);}}
        if(state==='walk'){
        ft+=dt;if(ft>=1/FPS){ft%=1/FPS;frame=(frame+1)%NF;}
        fr=WALK[frame];
        if(pendPose&&!noSit(c)){const pp=pendPose;pose(pp[0],pp[1],now);}
        else if(pendPose){if((dir>0&&c>=target)||(dir<0&&c<=target)){target=dir>0?hi():lo();}} // keep walking out of the zone
        else if(g.tx>=0&&now>lookCool&&Math.abs(c-g.tx)<14){lookCool=now+12000;if(Math.random()<0.6)pose(POSE.lookup,rnd(2000,3000),now);}
        else if(now>=walkUntil){const r=Math.random(),nearT=g.tx>=0&&Math.abs(c-g.tx)<60;
          pose(nearT&&r<0.5?POSE.lookup:(r<0.5?POSE.sit:r<0.88?POSE.idle:POSE.lookup),rnd(2000,3000),now);}
        else if((dir>0&&c>=target)||(dir<0&&c<=target)){c=target;pickTarget();}
        }
      }
    }
    if(state==='leap'){
      const el=now-L.t0,ti=Math.floor(el/TICK);
      if(ti>=SEQ.length){c=L.c1;y=L.f1;L=null;
        if(Math.random()<0.4)pose(Math.random()<0.6?POSE.sit:POSE.idle,rnd(1000,1500),now);
        else{state='walk';if((target-c)*dir<=20){const room=dir>0?hi()-c:c-lo();if(room>120)target=c+dir*rnd(120,room);else pickTarget();}} // cc105: keep heading the same way after a landing (no instant leap back)
      }else{
        fr=LEAP[SEQ[ti]];
        const u=Math.max(0,Math.min(1,(el-AIR0*TICK)/(AIRN*TICK)));
        c=L.c0+(L.c1-L.c0)*u;
        y=L.f0+(L.f1-L.f0)*u-Math.sin(Math.PI*u)*g.h*0.35;
      }
    }else if(state==='pose'&&now>=until&&edgeHold){
      edgeHold=false;resume(now);dir=-dir;const room=dir>0?hi()-c:c-lo();target=c+dir*Math.min(room,rnd(120,Math.max(121,room)));state='walk';frame=0;
    }else if(state==='pose'&&now>=until){
      resume(now);
      if((target-c)*dir>40&&Math.random()<0.7)state='walk'; // carry on toward the current target
      else pickTarget();
    }
    if(state!=='leap'&&!(state==='feed'&&FD&&FD.ph==='leap')&&!(state==='scare'&&SC&&SC.hop)){
      c=Math.max(lo(),Math.min(hi(),c));
      const fy=floorAt(c);y+=(fy-y)*Math.min(1,dt*14);if(Math.abs(fy-y)<0.3)y=fy;
    }
    draw();
    if(!still.matches)requestAnimationFrame(tick);
  }
  function start(){
    geom();
    if(!c)c=rnd(lo(),hi());
    y=floorAt(c);
    if(still.matches){state='pose';fr=POSE.sit;dir=1;c=hi();y=floorAt(c);draw();return;}
    pickTarget();resume(performance.now());last=0;requestAnimationFrame(tick);
  }
  let rz;window.addEventListener('resize',()=>{clearTimeout(rz);rz=setTimeout(()=>{geom();if(state==='leap'){c=L.c1;state='walk';L=null;}if(state==='feed'){FD=null;treat.hidden=true;state='walk';mark('done');}c=Math.max(lo(),Math.min(hi(),c));y=floorAt(c);if(target>hi()||target<lo())pickTarget();draw();},120);});
  window.addEventListener('load',()=>{geom();if(state!=='leap')y=floorAt(c);});
  still.addEventListener?.('change',()=>{if(!still.matches)start();else{geom();state='pose';fr=POSE.sit;L=null;draw();}});
  const applyCached=()=>{if(CAT_CACHE.has(POSE.idle.src))img.src=catUrl(POSE.idle.src);if(CAT_CACHE.has(TREAT.src))treat.src=catUrl(TREAT.src);
    const ico='/assets/cat/truffles_icon.png?v=cc134';if(CAT_CACHE.has(ico))BTNS.forEach(b=>b.querySelectorAll('img.cat-emo').forEach(i=>{i.src=catUrl(ico);}));cur=null;};
  const go=()=>{applyCached();start();};
  Promise.race([catReady,new Promise(r=>setTimeout(r,8000))]).then(go,go);
})();

/* cc112: "Rev the Car" — hold-only pedal button; overlays a spinning rear wheel + tyre smoke on the existing Jaguar (the Jaguar itself is untouched). */
(function(){
  const header=document.querySelector('.site-header'),car=header&&header.querySelector('.brand-jaguar-img');
  if(!header||!car)return;
  const B='/assets/jaguar/',V='?v=cc119'; // cc119: one-click 6 s sequence (assets replaced from Max's car package) //off after 20s
  const still=window.matchMedia('(prefers-reduced-motion: reduce)'),desk=window.matchMedia('(min-width:1024px)');
  const RW={x:.197,y:.693,d:.15}; // rear-wheel centre / diameter as fractions of the car image box (measured from jaguar-wheels)
  const btn=document.createElement('button');
  btn.type='button';btn.className='sff-rev-btn';btn.setAttribute('aria-label','Rev the car (click once to play)');btn.setAttribute('aria-pressed','false');btn.title='Rev the Car — click once';
  btn.innerHTML=`<img class="rev-pedal" src="${B}pedal.png${V}" alt="" draggable="false"><img class="rev-icon" src="${B}jaguar_icon_right.png${V}" alt="" draggable="false">`;
  header.appendChild(btn);
  const hint=document.createElement('span'); // cc114: label under the green border, arrow pointing up at the pedal (desktop)
  hint.className='sff-rev-hint';hint.setAttribute('aria-hidden','true');hint.innerHTML='<svg class="rev-arrow" viewBox="0 0 14 18" width="14" height="18" aria-hidden="true"><path d="M7 0 14 8H9.5V18h-5V8H0z" fill="currentColor"/></svg><span>Rev the Car<br>Click Once!</span>';header.appendChild(hint);
  const wheel=document.createElement('img');
  wheel.className='sff-rev-wheel';wheel.alt='';wheel.setAttribute('aria-hidden','true');wheel.draggable=false;wheel.src=B+'wheel_spin.png'+V;wheel.hidden=true;header.appendChild(wheel);
  ['smoke_light','smoke_heavy'].forEach(n=>{const i=new Image();i.src=B+n+'.png'+V;});
  const jag=car.closest('.brand-jaguar')||car;
  // cc114: procedurally synthesized V8 rev + tyre screech (Web Audio API only; no audio files). Plays only while held.
  let AC=null,snd=null;
  function audioStart(){
    try{
      const C=window.AudioContext||window.webkitAudioContext;if(!C)return;
      if(!AC)AC=(window.sffAudio&&window.sffAudio(true))||new C();if(AC.state==='suspended')AC.resume();
      if(snd)audioKill(snd,0);
      const t=AC.currentTime,master=AC.createGain();master.gain.value=0.25;master.connect(AC.destination);
      // engine: sawtooth at firing rate + square sub-octave -> soft-clip distortion -> lowpass, amplitude 'lope' from an irregular LFO
      const o1=AC.createOscillator(),o2=AC.createOscillator();o1.type='sawtooth';o2.type='square';o1.frequency.value=45;o2.frequency.value=22.5;
      const g2=AC.createGain();g2.gain.value=0.55;
      const sh=AC.createWaveShaper(),N=1024,cv=new Float32Array(N);for(let i=0;i<N;i++){const x=i/(N-1)*2-1;cv[i]=Math.tanh(2.6*x);}sh.curve=cv;
      const lp=AC.createBiquadFilter();lp.type='lowpass';lp.frequency.value=380;lp.Q.value=4;
      const eng=AC.createGain();eng.gain.value=0;
      const lope=AC.createOscillator(),ld=AC.createGain();lope.type='triangle';lope.frequency.value=11;ld.gain.value=0.35;
      lope.connect(ld);ld.connect(eng.gain);
      o1.connect(sh);o2.connect(g2);g2.connect(sh);sh.connect(lp);lp.connect(eng);eng.connect(master);
      eng.gain.setTargetAtTime(0.6,t,0.05);
      // screech: looping white noise -> two bandpasses (~2.4-3.6 kHz, wobbling) -> gain that fades in after ~0.8 s
      const nb=AC.createBuffer(1,AC.sampleRate*2,AC.sampleRate),d=nb.getChannelData(0);for(let i=0;i<d.length;i++)d[i]=Math.random()*2-1;
      const ns=AC.createBufferSource();ns.buffer=nb;ns.loop=true;
      const bp=AC.createBiquadFilter(),bp2=AC.createBiquadFilter();bp.type=bp2.type='bandpass';bp.frequency.value=2900;bp.Q.value=9;bp2.frequency.value=3100;bp2.Q.value=3;
      const wob=AC.createOscillator(),wd=AC.createGain();wob.frequency.value=6.5;wd.gain.value=350;wob.connect(wd);wd.connect(bp.frequency);
      const scr=AC.createGain();scr.gain.value=0;ns.connect(bp);bp.connect(bp2);bp2.connect(scr);scr.connect(master);
      [o1,o2,lope,ns,wob].forEach(n=>n.start(t));
      snd={master,o1,o2,lp,eng,lope,scr,nodes:[o1,o2,lope,ns,wob]};
    }catch(e){snd=null;}
  }
  function audioUpdate(u,sec){
    if(!snd||!AC)return;const t=AC.currentTime,f=45+115*u*u+(Math.random()-0.5)*6*(1-u); // firing rate 45 -> 160 Hz with the wheel-spin ramp, uneven at low revs
    snd.o1.frequency.setTargetAtTime(f,t,0.06);snd.o2.frequency.setTargetAtTime(f/2,t,0.06);
    snd.lp.frequency.setTargetAtTime(380+1700*u,t,0.08);snd.lope.frequency.setTargetAtTime(f/4*(0.85+Math.random()*0.3),t,0.05);
    snd.eng.gain.setTargetAtTime(0.55+0.35*u,t,0.1);
    snd.scr.gain.setTargetAtTime(Math.max(0,Math.min(1,(sec-1.0)/2.8))*0.42,t,0.12); // cc125: screech fades in from ~1.0s, full by ~3.8s (stops at the 5s blowout)
  }
  function audioKill(s,fade){
    if(!s||!AC)return;const t=AC.currentTime;
    try{s.o1.frequency.setTargetAtTime(40,t,0.1);s.o2.frequency.setTargetAtTime(20,t,0.1);s.lp.frequency.setTargetAtTime(300,t,0.1);
      s.master.gain.cancelScheduledValues(t);s.master.gain.setValueAtTime(s.master.gain.value,t);s.master.gain.linearRampToValueAtTime(0,t+Math.max(0.02,fade));
      s.nodes.forEach(n=>{try{n.stop(t+fade+0.05);}catch(e){}});setTimeout(()=>{try{s.master.disconnect();}catch(e){}},(fade+0.2)*1000);}catch(e){}
  }
  function audioStop(){const s=snd;snd=null;audioKill(s,0.3);} // quick rev-down + fade (~0.3 s), all nodes stopped
  // cc119: ONE CLICK plays a fixed 6.0 s sequence (Max t731u/t732u):
  //   0-3 s rear wheel spins up + tyre smoke builds (light -> heavy) | 3.0 s rear tyre blows (blowout flash -> blown tyre) + hood smoke
  //   3-6 s blown tyre + hood smoke hold | 6.0 s everything fades and resets. Clicks during the sequence are ignored (button dims).
  const T_BLOW=5000,T_END=8000, /* cc125: blowout at 5.0 s, reset at 8.0 s (Max t740u) */ T_FADE=450,BLOW_FLASH=260;
  const blowImg=mkOv('sff-rev-blow','wheel_blowout_right.png'),blownImg=mkOv('sff-rev-blow','wheel_blown_right.png'),hood=mkOv('sff-rev-hood','hood_smoke_right.png');
  function mkOv(cls,f){const i=document.createElement('img');i.className=cls;i.alt='';i.setAttribute('aria-hidden','true');i.draggable=false;i.src=B+f+V;i.hidden=true;header.appendChild(i);return i;}
  let held=false,blown=false,t0=0,raf=0,ang=0,last=0,nextPuff=0,puffs=[],endT=0;
  function box(){const hr=header.getBoundingClientRect(),r=car.getBoundingClientRect();return {hr,r,cx:r.left-hr.left+RW.x*r.width,cy:r.top-hr.top+RW.y*r.height,d:RW.d*r.width};}
  function place(){const hr=header.getBoundingClientRect(),r=car.getBoundingClientRect(),bw=btn.offsetWidth,bh=btn.offsetHeight;
    if(!r.width){btn.hidden=true;return;}btn.hidden=false;
    // behind (left of) the Jaguar's rear bumper, under the boot line and clear of the title, tabs and the cat's walking line
    const x=Math.max(2,r.left-hr.left-bw+4),y=desk.matches?r.bottom-hr.top-bh-14:r.top-hr.top+(r.height-bh)/2;
    btn.style.left=Math.round(x)+'px';btn.style.top=Math.round(y)+'px';
    const pd=btn.querySelector('.rev-pedal'),pr=pd&&pd.getBoundingClientRect(),aw=(hint.querySelector('svg')||{}).clientWidth||14; // arrow tip right under the pedal, just below the header line
    hint.style.left=Math.round(Math.max(2,(pr&&pr.width?pr.left+pr.width/2-hr.left:x+8)-aw/2))+'px';hint.style.top=Math.round(header.clientHeight+2)+'px';}
  function puff(b,u,now){
    const heavy=Math.random()<Math.max(0,(u-0.3)/0.5),el=document.createElement('img');
    el.className='sff-rev-smoke';el.alt='';el.setAttribute('aria-hidden','true');el.draggable=false;el.src=B+(heavy?'smoke_heavy':'smoke_light')+'.png'+V;
    const w=b.d*(1.1+2.6*u)*(heavy?1.25:1)*(0.85+Math.random()*0.3);
    el.style.width=w.toFixed(1)+'px';header.appendChild(el);
    puffs.push({el,born:now,life:900+700*u,x:b.cx-b.d*0.35,y:b.cy+b.d*0.45,w,vx:-b.d*(1.0+2.4*u)*(0.7+Math.random()*0.6),vy:-b.d*(0.15+0.5*u)*Math.random(),op:(heavy?0.55:0.4)+0.4*u});
    if(puffs.length>14){const p=puffs.shift();p.el.remove();}
  }
  function putWheel(el,b,k,extra){const w=b.d*k;el.style.width=el.style.height=w.toFixed(1)+'px';el.style.transform=`translate3d(${(b.cx-w/2).toFixed(1)}px,${(b.cy-w/2).toFixed(1)}px,0)${extra||''}`;}
  function putHood(b,now,a){const w=b.r.width*0.40,h=w*197/250,hx=b.r.left-b.hr.left+b.r.width*0.80,hy=b.r.top-b.hr.top+b.r.height*0.50; // smoke base sits on the bonnet, front of the car
    const bob=Math.sin(now/260)*1.2,sc=0.9+0.12*Math.min(1,a)+0.03*Math.sin(now/410);
    hood.style.width=w.toFixed(1)+'px';hood.style.transform=`translate3d(${(hx-w*0.5).toFixed(1)}px,${(hy-h*0.9+bob).toFixed(1)}px,0) scale(${sc.toFixed(3)})`;}
  function bang(){ // short synthesized blowout 'bang': noise crack + low thump
    if(!AC)return;try{const t=AC.currentTime,g=AC.createGain();g.gain.value=0.38;g.connect(AC.destination);
      const nb=AC.createBuffer(1,AC.sampleRate*0.5,AC.sampleRate),d=nb.getChannelData(0);for(let i=0;i<d.length;i++)d[i]=(Math.random()*2-1)*Math.pow(1-i/d.length,3);
      const ns=AC.createBufferSource();ns.buffer=nb;const lp=AC.createBiquadFilter();lp.type='lowpass';lp.frequency.setValueAtTime(5200,t);lp.frequency.exponentialRampToValueAtTime(500,t+0.35);
      const ng=AC.createGain();ng.gain.setValueAtTime(1,t);ng.gain.exponentialRampToValueAtTime(0.001,t+0.45);ns.connect(lp);lp.connect(ng);ng.connect(g);
      const o=AC.createOscillator();o.type='sine';o.frequency.setValueAtTime(95,t);o.frequency.exponentialRampToValueAtTime(32,t+0.3);
      const og=AC.createGain();og.gain.setValueAtTime(1.1,t);og.gain.exponentialRampToValueAtTime(0.001,t+0.4);o.connect(og);og.connect(g);
      ns.start(t);o.start(t);ns.stop(t+0.5);o.stop(t+0.45);setTimeout(()=>{try{g.disconnect();}catch(e){}},900);}catch(e){}}
  function doBlow(b,now){blown=true;wheel.hidden=true;bang();
    if(snd&&AC){const t=AC.currentTime;snd.scr.gain.cancelScheduledValues(t);snd.scr.gain.setTargetAtTime(0,t,0.04); // screech stops after the blowout
      snd.o1.frequency.setTargetAtTime(40,t,0.25);snd.o2.frequency.setTargetAtTime(20,t,0.25);snd.lp.frequency.setTargetAtTime(330,t,0.2);snd.eng.gain.setTargetAtTime(0.42,t,0.2);}
    blowImg.hidden=false;putWheel(blowImg,b,114/108*1.05,' scale(1.12)');hood.hidden=false;hood.style.opacity='0';
    jag.style.transform='translate(-2px,1.5px)';}
  function frame(now){
    const dt=Math.min(0.05,(now-(last||now))/1000);last=now;
    const b=box(),el=now-t0;
    if(held&&el>=T_END){finish(now);}
    if(held){
      if(el<T_BLOW){const u=Math.min(1,el/T_BLOW);
        ang=(ang+dt*360*(1.5+10.5*u*u))%360; // 1.5 → 12 rev/s
        audioUpdate(u,el/1000);
        wheel.style.width=wheel.style.height=b.d.toFixed(1)+'px';
        wheel.style.transform=`translate3d(${(b.cx-b.d/2).toFixed(1)}px,${(b.cy-b.d/2).toFixed(1)}px,0) rotate(${ang.toFixed(1)}deg)`;
        if(now>=nextPuff){puff(b,u,now);nextPuff=now+(260-180*u);}
        const s=u>0.15?(Math.random()-0.5)*1.6*u:0;jag.style.transform=`translate(${s.toFixed(2)}px,${(Math.random()*-0.9*u).toFixed(2)}px)`; // subtle rev shake
      }else{
        if(!blown)doBlow(b,now);
        const be=el-T_BLOW;
        if(be<BLOW_FLASH){putWheel(blowImg,b,114/108*1.05,` scale(${(1.12-0.1*be/BLOW_FLASH).toFixed(3)})`);}
        else{if(!blowImg.hidden){blowImg.hidden=true;blownImg.hidden=false;}putWheel(blownImg,b,114/108,'');}
        if(be>120)jag.style.transform='';
        const ha=Math.min(1,be/500);hood.style.opacity=(1*ha).toFixed(3);putHood(b,now,be/1500);
        if(be<900&&now>=nextPuff){puff(b,0.8,now);nextPuff=now+140;} // a last burst of rear smoke from the blowout
      }
    }else if(endT){const a=Math.max(0,1-(now-endT)/T_FADE);
      blownImg.style.opacity=blowImg.style.opacity=a.toFixed(3);hood.style.opacity=(1*a).toFixed(3);if(!hood.hidden)putHood(b,now,1);
      if(a<=0)reset();}
    puffs=puffs.filter(p=>{const a=(now-p.born)/p.life;if(a>=1||(!held&&p.fade&&now>p.fade)){p.el.remove();return false;}
      const g=1+a*0.9,x=p.x+p.vx*a*p.life/1000,y=p.y+p.vy*a*p.life/1000;
      const op=p.fade?Math.max(0,p.fop*(1-(now-p.fs)/T_FADE)):p.op*(a<0.15?a/0.15:1-(a-0.15)/0.85);
      p.el.style.opacity=op.toFixed(3);p.el.style.transform=`translate3d(${(x-p.w*g*0.85).toFixed(1)}px,${(y-p.w*g*0.33).toFixed(1)}px,0) scale(${g.toFixed(3)})`;return true;});
    if(held||endT||puffs.length)raf=requestAnimationFrame(frame);else raf=0;
  }
  function busy(on){btn.classList.toggle('is-busy',on);btn.classList.toggle('is-held',on);btn.setAttribute('aria-disabled',String(on));btn.setAttribute('aria-pressed',String(on));}
  function reset(){try{window.sffCatScare&&window.sffCatScare.end();}catch(e){}endT=0;blown=false;[wheel,blowImg,blownImg,hood].forEach(e=>{e.hidden=true;e.style.opacity='';});jag.style.transform='';
    puffs.forEach(p=>p.el.remove());puffs=[];busy(false);}
  let rmT=0;
  function start(){if(held||endT||!desk.matches)return; // cc118: desktop-only (no overlays/audio on mobile)
    held=true;blown=false;t0=performance.now();last=0;nextPuff=0;busy(true);audioStart();
    try{window.sffCatScare&&window.sffCatScare.begin(t0,T_END,T_BLOW-500);}catch(e){} // cc131: Truffles scare (if he is in the zone)
    if(still.matches){ // reduced motion: static light puff for 3 s, then the blown tyre + hood smoke (no spin/shake/drift), reset at 6 s
      const b=box();wheel.hidden=true;puff(b,0.2,t0);const p=puffs[puffs.length-1];p.life=1e9;p.vx=p.vy=0;p.el.style.opacity='0.5';
      p.el.style.transform=`translate3d(${(p.x-p.w*0.85).toFixed(1)}px,${(p.y-p.w*0.33).toFixed(1)}px,0)`;
      rmT=setTimeout(()=>{const b=box();blown=true;bang();if(snd&&AC)snd.scr.gain.setTargetAtTime(0,AC.currentTime,0.04);blownImg.hidden=false;putWheel(blownImg,b,114/108,'');hood.hidden=false;hood.style.opacity='0.85';putHood(b,0,1);},T_BLOW);
      rmT2=setTimeout(()=>{held=false;audioStop();reset();},T_END);return;}
    wheel.hidden=false;if(!raf)raf=requestAnimationFrame(frame);}
  let rmT2=0;
  function finish(now){if(!held)return;held=false;try{window.sffCatScare&&window.sffCatScare.end();}catch(e){} // cc133: car sequence over at 8.0 s -> scared Truffles hisses
    audioStop();wheel.hidden=true;jag.style.transform='';endT=now;
    puffs.forEach(p=>{p.fade=now+T_FADE;p.fs=now;p.fop=parseFloat(p.el.style.opacity)||0;});if(!raf)raf=requestAnimationFrame(frame);}
  function abort(){clearTimeout(rmT);clearTimeout(rmT2);if(held){held=false;audioStop();}if(raf){cancelAnimationFrame(raf);raf=0;}reset();}
  btn.addEventListener('click',e=>{e.preventDefault();start();}); // native button click covers mouse, touch, Enter and Space
  btn.addEventListener('contextmenu',e=>e.preventDefault());
  document.addEventListener('visibilitychange',()=>{if(document.hidden)abort();});window.addEventListener('pagehide',abort);
  desk.addEventListener('change',()=>{if(!desk.matches)abort();});
  let rz;window.addEventListener('resize',()=>{clearTimeout(rz);rz=setTimeout(place,120);});
  window.addEventListener('load',place);(car.complete?place():car.addEventListener('load',place,{once:true}));place();
})();

/* cc225 (desktop, unchanged in cc226): one slightly padded solid crop of the whole Jaguar box
   (wheels and under-body gaps included), filled with the page background, sits under the
   car image. It is a child of .brand-jaguar, so the rev-shake transform carries it.
   cc226 (mobile only, max-width 1023.98px): the backing takes the car's real outline instead.
   The silhouette is built at runtime from the car's own alpha (union of jaguar-mask.png and sampled
   WebP frames, alpha>8), interior holes flood-filled, dilated ~1.5 CSS px, and used as the backing's
   mask (solid bg fill) and by punchCar's destination-out, so semi-transparent body pixels sit on a solid fill. */
(function(){
  const car=document.querySelector('.site-header .brand-jaguar-img'),pic=car&&car.closest('.brand-jaguar');if(!car||!pic)return;
  const back=document.createElement('span');back.className='sff-jag-back';back.setAttribute('aria-hidden','true');pic.insertBefore(back,pic.firstChild);
  const PAD=6,DIL=1.5,W=720,H=232,mq=window.matchMedia('(max-width:1023.98px)');
  const S=window.__sffCarSil={ready:false,canvas:null,padCss:DIL};
  let acc=null,dirty=false,sampT=0,maskLoaded=false,builtFor=0;
  const work=document.createElement('canvas');work.width=W;work.height=H;const wctx=work.getContext('2d',{willReadFrequently:true});
  function addAlpha(minA,zeroOnly){try{wctx.clearRect(0,0,W,H);wctx.drawImage(zeroOnly,0,0,W,H);const d=wctx.getImageData(0,0,W,H).data;if(!acc)acc=new Uint8Array(W*H);
    for(let i=0,k=3;i<acc.length;i++,k+=4){if(d[k]>minA&&!acc[i]){acc[i]=1;dirty=true;}}}catch(e){}}
  function build(){ // fill interior holes, dilate, publish as mask + punch canvas
    if(!acc||!car.offsetWidth)return;
    const m=Math.max(2,Math.ceil(DIL*W/car.offsetWidth)),OW=W+2*m,OH=H+2*m;
    const sil=new Uint8Array(W*H);sil.set(acc);
    const out=new Uint8Array(W*H),q=new Int32Array(W*H);let qh=0,qt=0; // flood the outside from the image border; whatever is not reached is car
    const push=i=>{if(!sil[i]&&!out[i]){out[i]=1;q[qt++]=i;}};
    for(let x=0;x<W;x++){push(x);push((H-1)*W+x);}for(let y=0;y<H;y++){push(y*W);push(y*W+W-1);}
    while(qh<qt){const i=q[qh++],x=i%W,y=(i/W)|0;if(x>0)push(i-1);if(x<W-1)push(i+1);if(y>0)push(i-W);if(y<H-1)push(i+W);}
    for(let i=0;i<W*H;i++)if(!out[i])sil[i]=1;
    const res=new Uint8Array(OW*OH);
    for(let y=0;y<H;y++)for(let x=0;x<W;x++){const i=y*W+x;if(!sil[i])continue;
      const edge=x===0||y===0||x===W-1||y===H-1||!sil[i-1]||!sil[i+1]||!sil[i-W]||!sil[i+W];
      if(!edge){res[(y+m)*OW+x+m]=1;continue;}
      for(let dy=-m;dy<=m;dy++){const hw=Math.floor(Math.sqrt(m*m-dy*dy)),row=(y+m+dy)*OW+x+m;for(let dx=-hw;dx<=hw;dx++)res[row+dx]=1;}}
    const c=document.createElement('canvas');c.width=OW;c.height=OH;const cx=c.getContext('2d'),img=cx.createImageData(OW,OH);
    for(let i=0;i<OW*OH;i++)if(res[i]){img.data[i*4+3]=255;}
    cx.putImageData(img,0,0);
    S.canvas=c;S.padCss=m*car.offsetWidth/W;S.ready=true;builtFor=car.offsetWidth;dirty=false;
    const url='url('+c.toDataURL('image/png')+')';back.style.webkitMaskImage=url;back.style.maskImage=url;
  }
  function sample(){if(!mq.matches||!car.complete||!car.naturalWidth)return;addAlpha(8,car);if(maskLoaded&&(dirty||!S.ready||Math.abs(builtFor-car.offsetWidth)>0.5)){build();fit();}}
  function startSampling(){if(sampT||!mq.matches)return;let n=0;sample();sampT=setInterval(()=>{if(document.hidden)return;sample();if(++n>150||!mq.matches){clearInterval(sampT);sampT=0;}},100);}
  const mimg=new Image();mimg.onload=()=>{try{addAlpha(0,mimg);}catch(e){}maskLoaded=true;if(mq.matches){sample();fit();}};mimg.src='/assets/jaguar-mask.png?v=cc147';
  const fit=()=>{if(!car.offsetWidth){back.style.display='none';return;}
    let pad=PAD;
    if(mq.matches){if(!S.ready){back.style.display='none';return;}pad=S.padCss;}
    else if(back.style.maskImage){back.style.webkitMaskImage='';back.style.maskImage='';}
    back.style.display='';
    back.style.left=(car.offsetLeft-pad)+'px';back.style.top=(car.offsetTop-pad)+'px';
    back.style.width=(car.offsetWidth+pad*2)+'px';back.style.height=(car.offsetHeight+pad*2)+'px';
    // cc227 (desktop): clip the solid backing just above the header-road stroke (1.25px at y=h-0.5, plus 0.5px AA cushion)
    if(!mq.matches){const hd=document.querySelector('.site-header');if(hd){const cap=hd.getBoundingClientRect().bottom-1.625,top=back.getBoundingClientRect().top;if(cap>top)back.style.height=(cap-top)+'px';}}};
  const refit=()=>{if(mq.matches){startSampling();if(maskLoaded&&Math.abs(builtFor-car.offsetWidth)>0.5)build();}fit();};
  if(window.ResizeObserver)new ResizeObserver(refit).observe(car);
  mq.addEventListener&&mq.addEventListener('change',refit);
  window.addEventListener('resize',refit);window.addEventListener('load',refit);(car.complete?refit():car.addEventListener('load',refit,{once:true}));refit();
})();
/* cc135: desktop FX badge under the pie (between the PEP and CU outside labels):
   FX-only P&L since Nov 9 (published fx_pnl_cad = USD holdings' USD MV x (fx_now - Nov 9 baseline fx)) + currency weights. */
let FX_SEED=null,FX_SEED_T=0;
function fxSeedRefresh(){ // live PNL API only relays an allow-listed field set, so the FX fields come from the CORS-open pnl-data seed (same publisher)
  if(Date.now()-FX_SEED_T<300000)return;FX_SEED_T=Date.now();
  fetch(PNL_SEED+'?t='+Math.floor(Date.now()/300000),{cache:'no-store'}).then(r=>r.ok?r.json():null).then(d=>{if(d&&d.currency_weights){FX_SEED=d;paintFxBadge();}}).catch(()=>{});
}
function paintFxBadge(data){
  data=data||lastPnlData;
  if(!(data&&data.currency_weights&&data.fx_pnl_cad!=null)){fxSeedRefresh();data=FX_SEED;}
  const svg=document.querySelector('#native-holdings .native-donut');
  let el=document.querySelector('.fx-badge');
  const fx=data&&Number(data.fx_pnl_cad),w=data&&data.currency_weights;
  if(!svg||!Number.isFinite(fx)||!w||w.USD==null||w.CAD==null){if(el)el.hidden=true;if(svg)svg.querySelectorAll('[data-cc235-shift]').forEach(t=>{const pre=t.dataset.cc235Shift;const cur=t.getAttribute('transform')||'';if(pre&&cur.startsWith(pre))t.setAttribute('transform',cur.slice(pre.length).trim());delete t.dataset.cc235Shift;});return;}
  const host=svg.parentElement;if(!host)return;
  if(!el){el=document.createElement('div');el.className='fx-badge';host.appendChild(el);
    if(window.ResizeObserver)new ResizeObserver(()=>{try{paintFxBadge();}catch(e){}}).observe(svg);}
  else if(el.parentElement!==host)host.appendChild(el);
  const up=fx>=0,amt='$'+Math.round(Math.abs(fx)).toLocaleString('en-US');
  // cc238: build the badge once so the FX_ link (and its open tooltip) survives repaints.
  // cc239: the whole amount line "+$498 CAD FX" is one underlined link; a small "?" right after it opens the same tooltip.
  if(!el.querySelector('.fx-pnl'))el.innerHTML='<span class="fx-pnl"><button type="button" class="fx-link" aria-expanded="false" aria-describedby="fx-link-tip"></button><button type="button" class="fx-q" aria-expanded="false" aria-describedby="fx-link-tip" aria-label="About the FX amount">?</button></span><span class="fx-mix"></span>';
  el.querySelector('.fx-pnl').className='fx-pnl '+(up?'is-up':'is-down');
  el.querySelector('.fx-link').textContent=`${up?'+':'\u2212'}${amt} CAD FX`;
  el.querySelector('.fx-mix').textContent=`\u{1F1FA}\u{1F1F8} ${Math.round(w.USD)}% \u00b7 \u{1F1E8}\u{1F1E6} ${Math.round(w.CAD)}%`;
  el.removeAttribute('title'); // cc238: the FX_ link has its own tooltip
  el.hidden=false;
  // cc235: undo a previous centre-stack lift / badge shrink before re-measuring (spreadDesktopDonutLabels may already have reset it).
  svg.querySelectorAll('[data-cc235-shift]').forEach(t=>{const pre=t.dataset.cc235Shift;const cur=t.getAttribute('transform')||'';if(pre&&cur.startsWith(pre))t.setAttribute('transform',cur.slice(pre.length).trim());delete t.dataset.cc235Shift;});
  el.style.transform='';el.style.transformOrigin='';el.classList.remove('fx-nomix');delete svg.dataset.fxHoleFit;
  const op=el.offsetParent||document.body,opr=op.getBoundingClientRect(),hr={left:opr.left+op.clientLeft-op.scrollLeft,top:opr.top+op.clientTop-op.scrollTop},texts=[...svg.querySelectorAll('text')]; // host may be display:contents: position against the real containing block
  const find=t=>{const n=texts.find(x=>x.textContent.trim()===t&&x.getBoundingClientRect().width>0);return n&&n.getBoundingClientRect();};
    const pep=find('PEP'),cu=find('CU');
  const sr=svg.getBoundingClientRect();
  const slices=[...svg.children].filter(e=>e.tagName.toLowerCase()==='circle').map(q=>q.getBoundingClientRect()).filter(r=>r.width>2);
  const cx=slices.length?(Math.min(...slices.map(r=>r.left))+Math.max(...slices.map(r=>r.right)))/2:sr.left+sr.width/2;
  const cy=slices.length?(Math.min(...slices.map(r=>r.top))+Math.max(...slices.map(r=>r.bottom)))/2:sr.top+sr.height/2;
  const s=+svg.dataset.donutScale||1;
  const vb=(svg.dataset.fullOrig||svg.getAttribute('viewBox')||'0 0 720 702').split(/\s+/).map(Number);
  const ss=Math.min(sr.width/(vb[2]||720),sr.height/(vb[3]||702));
  const inner=137*s*ss;
  const asof=svg.querySelector('.donut-center-asof');
  const asofR=asof&&asof.getBoundingClientRect();
  const holeBottom=cy+inner-6;
  const fitsHole=(left,top)=>{
    const r={l:left,t:top,r:left+el.offsetWidth,b:top+el.offsetHeight};
    if(asofR&&asofR.width&&!(r.b<asofR.top||r.t>asofR.bottom||r.r<asofR.left||r.l>asofR.right))return false;
    const corners=[[r.l,r.t],[r.r,r.t],[r.l,r.b],[r.r,r.b]];
    return corners.every(([x,y])=>Math.hypot(x-cx,y-cy)<=inner-1);
  };
  let left=cx-el.offsetWidth/2, top=null;
  if(asofR&&asofR.width){
    const t=asofR.bottom+6;
    if(fitsHole(left,t))top=t;
  }
  if(top==null){
    const t=cy+8;
    if(fitsHole(left,t))top=t;
  }
  if(top==null&&MOBILE.matches&&asofR&&asofR.width){
    // cc239: mobile/tablet — badge inside the ring directly under LIVE; never move the centre text. Shrink the badge
    // (two rows, or one row without the flag line as a last resort) until its corners are inside the hole.
    const c0=[...svg.children].find(e=>e.tagName.toLowerCase()==='circle');
    let inR=inner,hx=cx,hy=cy;
    if(c0&&c0.getScreenCTM()){const m=c0.getScreenCTM(),k=Math.hypot(m.a,m.b),pt=svg.createSVGPoint();pt.x=+c0.getAttribute('cx');pt.y=+c0.getAttribute('cy');const cp=pt.matrixTransform(m);
      inR=(+c0.getAttribute('r')-(+c0.getAttribute('stroke-width'))/2)*k;hx=cp.x;hy=cp.y;}
    const inHoleM=(w,t,b)=>Math.hypot(w/2+2,t-hy)<=inR-1&&Math.hypot(w/2+2,b-hy)<=inR-1;
    const bt=asofR.bottom+3;
    const tryRows=mix=>{
      el.classList.toggle('fx-nomix',!mix);
      const bw0=el.offsetWidth,bh0=el.offsetHeight;
      for(const bs of [1,0.95,0.9,0.85,0.8,0.75,0.7,0.65,0.6,0.55,0.5]){
        if(inHoleM(bw0*bs,bt,bt+bh0*bs)){
          if(bs<1){el.style.transformOrigin='50% 0';el.style.transform=`scale(${bs})`;}
          left=hx-bw0/2;top=bt;svg.dataset.fxHoleFit=`mobile badge ${bs}${mix?'':' nomix'}`;return true;}
      }
      return false;
    };
    if(!tryRows(true))tryRows(false);
  }
  if(top==null&&asofR&&asofR.width&&!MOBILE.matches){
    // cc235: short desktop windows — move the centre text stack up inside the hole (and shrink the badge only if
    // needed) so the FX badge sits inside the ring directly below "CAD HOLDINGS" / LIVE, never outside.
    const ctr=[svg.querySelector('.donut-center-value'),svg.querySelector('.donut-center-label'),asof].filter(Boolean);
    const ctm=svg.getScreenCTM();
    const k=ctm&&ctm.d?ctm.d:ss;
    const boxes=ctr.map(t=>t.getBoundingClientRect());
    const inHole=(w,t,b)=>Math.hypot(w/2+2,t-cy)<=inner-1&&Math.hypot(w/2+2,b-cy)<=inner-1;
    const bw0=el.offsetWidth,bh0=el.offsetHeight;
    outer:
    for(const bs of [1,0.95,0.9,0.85,0.8,0.75,0.7,0.65]){
      const bw=bw0*bs,bh=bh0*bs;
      for(let d=0;d<=inner;d+=1){
        const moved=boxes.map(r=>({w:r.width,t:r.top-d,b:r.bottom-d}));
        if(!moved.every(r=>inHole(r.w,r.t,r.b)))break;
        const bt=moved[moved.length-1].b+4;
        if(inHole(bw,bt,bt+bh)){
          const dyU=-d/k;
          ctr.forEach(t=>{const cur=t.getAttribute('transform')||'';const pre=`translate(0 ${dyU.toFixed(3)})`;t.setAttribute('transform',pre+(cur?' '+cur:''));t.dataset.cc235Shift=pre;});
          if(bs<1){el.style.transformOrigin='50% 0';el.style.transform=`scale(${bs})`;}
          left=cx-bw0/2; top=bt; // layout box is bw0 wide; centred transform-origin keeps the scaled badge centred
          svg.dataset.fxHoleFit=`badge ${bs} up ${d}`;
          break outer;
        }
      }
    }
  }
  if(top==null&&MOBILE.matches){el.hidden=true;return;} // cc239: mobile — never place the badge outside the ring
  if(top==null){
    // Short windows: the hole is too small, so sit in the leftover left-column gap.
    const tickers=[...svg.querySelectorAll('.donut-labels .donut-ticker')].map(t=>t.getBoundingClientRect()).filter(r=>r.width>0);
    const col=document.querySelector('#holdings-page .cc-landing-tracker, #native-holdings .cc-landing-tracker');
    const colL=(col||svg).getBoundingClientRect().left;
    const leftEdge=tickers.length?Math.min(...tickers.map(r=>r.left)):sr.left;
    const gap=leftEdge-colL;
    if(gap>el.offsetWidth+16){
      left=colL+(gap-el.offsetWidth)/2;
      top=cy-el.offsetHeight/2;
    }else if(pep&&cu){
      left=cx-el.offsetWidth/2;
      top=((pep.top+pep.bottom)/2+(cu.top+cu.bottom)/2)/2-el.offsetHeight/2;
    }else{
      left=cx-el.offsetWidth/2;
      top=sr.bottom-20-el.offsetHeight/2;
    }
  }
  el.style.left=Math.round(left-hr.left)+'px';
  el.style.top=Math.round(top-hr.top)+'px';
}
window.addEventListener('resize',()=>{try{paintFxBadge();}catch(e){}});

// cc138: mobile header fit. The header height is a fixed CSS value; when the phone's fonts make the brand row taller
// (Android fallback fonts), the tab row spilled below the header and covered the top of the page. Grow --header-height
// to the real tab-row bottom on mobile only; where everything already fits, nothing changes. Desktop is untouched.
(()=>{try{
  const mq=window.matchMedia('(max-width:1023px)'),hd=document.querySelector('.site-header'),nav=hd&&hd.querySelector('.topnav'),root=document.documentElement;
  if(!hd||!nav)return;
  function fit(){
    if(!mq.matches){if(root.dataset.hhMobile){root.style.removeProperty('--header-height');delete root.dataset.hhMobile;}return;} // cc218: desktop height belongs to fitAudioDock
    root.style.removeProperty('--header-height');delete root.dataset.hhMobile;delete root.dataset.hhDesk;
    const h=hd.getBoundingClientRect(),need=Math.ceil(nav.getBoundingClientRect().bottom-h.top+1);
    if(need>h.height+0.5){root.style.setProperty('--header-height',need+'px');root.dataset.hhMobile='1';}
  }
  fit();
  window.addEventListener('resize',fit);window.addEventListener('orientationchange',fit);window.addEventListener('load',fit);
  if(mq.addEventListener)mq.addEventListener('change',fit);
  if(document.fonts&&document.fonts.ready)document.fonts.ready.then(fit).catch(()=>{});
  if(window.ResizeObserver){const b=hd.querySelector('.brand-row');const ro=new ResizeObserver(()=>requestAnimationFrame(fit));ro.observe(nav);if(b)ro.observe(b);}
}catch(e){}})();

// cc140: desktop — line the strike note's right edge up with the 'To strike' column of the first card row
function ccStrikeNoteAlign(){
  const n=document.querySelector('#covered-calls .cc-strike-note');if(!n)return;
  if(!window.matchMedia('(min-width:1024px)').matches){n.style.right='';return;}
  const box=n.closest('.cc-income'),col=[...document.querySelectorAll('#covered-calls .cc-card-head .cc-sum small')].find(e=>/To strike/i.test(e.textContent)&&e.getBoundingClientRect().width);
  if(!box||!col)return;const b=box.getBoundingClientRect(),q=(col.closest('.cc-sum,[class*=cc-sum]')||col).getBoundingClientRect();
  if(q.width&&b.width)n.style.right=Math.max(12,Math.round(b.right-q.right))+'px';
  // cc264: stretch the downward arrow so its tip ends ~4px above the top card.
  const card=col.closest('.cc-card')||document.querySelector('#covered-calls .cc-card');
  if(card){const nb=n.getBoundingClientRect(),ct=card.getBoundingClientRect().top;const hgt=Math.round(ct-4-(nb.bottom+2));if(nb.height&&hgt>=10)n.style.setProperty('--cc-arrow-h',hgt+'px');else n.style.removeProperty('--cc-arrow-h');}
}
// cc264: re-measure the arrow once the Covered Calls page is actually shown (cards may render while the slide is hidden).
(function(){try{const sec=document.getElementById('covered-calls');if(!sec||!window.MutationObserver)return;let last=sec.getAttribute('aria-hidden');new MutationObserver(()=>{const now=sec.getAttribute('aria-hidden');if(now!==last){last=now;if(now!=='true')requestAnimationFrame(()=>{try{ccStrikeNoteAlign();}catch(e){}});}}).observe(sec,{attributes:true,attributeFilter:['aria-hidden']});window.addEventListener('hashchange',()=>setTimeout(()=>{try{ccStrikeNoteAlign();}catch(e){}},250));}catch(e){}})();
window.addEventListener('resize',()=>{try{ccStrikeNoteAlign();}catch(e){}});

// cc160: 'Additions to the portfolio [Trades]' under The Machine — share purchases since the Nov 9 launch, from data/trades.json only.
let PORTFOLIO_TRADES=null,PA_OPEN=false;
async function loadPortfolioAdditions(){
  const host=document.getElementById('portfolio-additions');if(!host)return;
  if(!PORTFOLIO_TRADES){try{const r=await fetch('/data/trades.json',{cache:'no-store'});if(r.ok)PORTFOLIO_TRADES=await r.json();}catch(e){}}
  const list=(PORTFOLIO_TRADES&&Array.isArray(PORTFOLIO_TRADES.trades))?PORTFOLIO_TRADES.trades.slice():[];
  if(!list.length){host.hidden=true;return;}
  list.sort((a,b)=>String(b.date||'').localeCompare(String(a.date||''))||String(b.time||'').localeCompare(String(a.time||'')));
  const NR='<span class="pa-nr">not recorded</span>';
  const pre=c=>String(c||'').toUpperCase()==='USD'?'US$':'C$';
  const num=(n,min,max)=>Number(n).toLocaleString('en-US',{minimumFractionDigits:min,maximumFractionDigits:max});
  const ok=n=>n!=null&&Number.isFinite(Number(n));
  const dt=d=>{const m=/^(\d{4})-(\d{2})-(\d{2})$/.exec(String(d||''));if(!m)return NR;return esc(new Date(Date.UTC(+m[1],m[2]-1,+m[3],12)).toLocaleDateString('en-US',{month:'short',day:'numeric',year:'numeric',timeZone:'UTC'}));};
  // cc162: average-cost chip for adds to an existing position (avg_before/avg_after from data/trades.json only).
  const avgLine=t=>{
    if(!ok(t.avg_before)||!ok(t.avg_after))return '';
    const b=Number(t.avg_before),a=Number(t.avg_after),pct=(a/b-1)*100,c=pre(t.currency);
    const pctTxt=(pct<0?'−':'+')+Math.abs(pct).toFixed(2)+'%';
    const B=c+num(b,2,2),A=c+num(a,2,2);
    const inner=`<span class="pa-avg-chip${pct>0?' pa-avg-up':''}"><span aria-hidden="true">${pct<0?'▼':'▲'}</span> ${esc(pctTxt.replace(/^[−+]/,''))}</span><span class="pa-avg-new">avg ${esc(A)}</span>`;
    return `<tr class="pa-avg-row"><td colspan="6"><span class="pa-avg" title="Average cost per share ${esc(B)} before → ${esc(A)} after this buy">${inner}</span></td></tr>`;
  };
  // cc179: temporary 24h joke line under PZA trade tickers only (self-expires 2026-12-03 02:45 PT)
  const joke=t=>(t.symbol==='PZA'&&Date.now()<Date.parse('2026-12-03T09:45:00Z'))?'<span class="pa-joke">CEO Tom P.</span>':'';
  const rows=list.map(t=>{const al=avgLine(t);return `<tr${al?' class="pa-has-avg"':''}><th scope="row">${saNameLink(holdingLookup(t.symbol)||t, t.symbol||'',"sa-link")}${joke(t)}</th><td data-label="Date">${dt(t.date)}</td><td data-label="Time">${t.time?esc(t.time)+(t.time_zone?' '+esc(t.time_zone):''):NR}</td><td data-label="Total cost">${ok(t.total)?esc(pre(t.currency)+num(t.total,2,2)):NR}</td><td data-label="Shares bought">${ok(t.shares)?esc(num(t.shares,4,4)):NR}</td><td data-label="Buy price">${ok(t.price)?esc(pre(t.currency)+num(t.price,2,4)):NR}</td></tr>${al}`;}).join('');
  const open=PA_OPEN;host.classList.toggle('is-open',open);
  host.innerHTML=`<p class="pa-lead">DCA <span class="pa-lead-sub">[Dollar Cost Averaging]</span></p><button type="button" class="pa-toggle" aria-expanded="${open}" aria-controls="pa-body"><span class="pa-arrow" aria-hidden="true">▸</span><span class="pa-title">Trading log [Additions to the portfolio]</span><span class="pa-callout" aria-hidden="true"><span class="pa-callout-arrow">&#8592;</span> Click here to see most recent trades</span><span class="pa-count">${list.length}</span></button><div class="pa-body" id="pa-body" data-scroll-region${open?'':' hidden'}><div class="pa-scroll"><table class="pa-table"><thead><tr><th scope="col">Ticker</th><th scope="col">Date</th><th scope="col">Time</th><th scope="col">Total cost</th><th scope="col">Shares bought</th><th scope="col">Buy price</th></tr></thead><tbody>${rows}</tbody></table></div></div>`;
  host.hidden=false;
  if(!host.dataset.bound){host.dataset.bound='1';host.addEventListener('click',e=>{const b=e.target.closest('.pa-toggle');if(!b)return;const on=!host.classList.contains('is-open');PA_OPEN=on;host.classList.toggle('is-open',on);b.setAttribute('aria-expanded',String(on));const body=host.querySelector('.pa-body');if(body)body.hidden=!on;});}
}


/* cc165: TFSA heading '?' explainer (starts collapsed) */
(function(){
  function bindTfsaInfo(){
    const toggle=document.querySelector('.tfsa-info-toggle');
    const panel=document.querySelector('#tfsa-info-panel');
    if(!toggle||!panel||toggle.dataset.tfsaBound)return;
    toggle.dataset.tfsaBound='1';
    const setOpen=open=>{
      toggle.setAttribute('aria-expanded',open?'true':'false');
      panel.hidden=!open;
    };
    toggle.addEventListener('click',e=>{
      e.preventDefault();
      e.stopPropagation();
      setOpen(toggle.getAttribute('aria-expanded')!=='true');
    });
    /* cc179: no outside-click, Escape or timer close; closes only on '?' re-click or when the page changes */
    document.querySelectorAll('.topnav [data-page]').forEach(b=>b.addEventListener('click',()=>setOpen(false)));
    window.addEventListener('hashchange',()=>setOpen(false));
    const hp=document.querySelector('#holdings-page');
    if(hp&&window.MutationObserver)new MutationObserver(()=>{if(!panel.hidden&&(hp.hidden||hp.getAttribute('aria-hidden')==='true'))setOpen(false)}).observe(hp,{attributes:true,attributeFilter:['hidden','aria-hidden']});
  }
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',bindTfsaInfo);
  else bindTfsaInfo();
})();

/* cc188: mobile "N holdings" link scrolls to the full holdings table (The Machine) */
document.addEventListener('click',e=>{const l=e.target.closest&&e.target.closest('a.holdings-jump');if(!l)return;e.preventDefault();const t=document.getElementById('the-machine');if(t)t.scrollIntoView({behavior:'smooth',block:'start'});});

/* cc189: ambient music. Calmness autoplays (on first interaction if the browser blocks sound), Dark Ambient starts muted; binary switch, remembers the choice. */
(function(){
  const dock=document.getElementById('audio-dock');if(!dock)return;
  /* cc190: on mobile the dock lives in a zero-height slot between the page-1 title and the holdings line */
  const slot=document.getElementById('audio-slot'),home=dock.nextElementSibling,mq=window.matchMedia('(max-width:1023.98px)');
  /* cc220: on mobile, lift the Since-Nov box + pie under the title by sending the
     whole audio block (slot + "27 holdings / every dollar at work") to the bottom
     of the holdings landing page. Desktop keeps the original heading order. */
  const placeAudioBlock=()=>{
    const page=document.getElementById('holdings-page');
    const heading=page&&page.querySelector('.slide-heading');
    const count=document.getElementById('holdings-count-line');
    if(!page||!heading||!slot||!count)return;
    let wrap=document.getElementById('audio-landing-block');
    if(mq.matches){
      if(!wrap){wrap=document.createElement('div');wrap.id='audio-landing-block';}
      if(wrap.parentNode!==page)page.appendChild(wrap);
      if(slot.parentNode!==wrap)wrap.appendChild(slot);
      if(count.parentNode!==wrap)wrap.appendChild(count);
    }else{
      if(slot.parentNode!==heading)heading.appendChild(slot);
      if(count.parentNode!==heading)heading.appendChild(count);
      if(wrap&&wrap.parentNode)wrap.remove();
    }
  };
  const deskHost=()=>{let h=document.getElementById('audio-desk-host');if(!h){h=document.createElement('div');h.id='audio-desk-host';(document.querySelector('.viewport')||document.body).appendChild(h);}return h;};
  const place=()=>{if(!slot||!home)return;placeAudioBlock();if(mq.matches){const h=document.getElementById('audio-desk-host');if(h)h.remove();if(dock.parentNode!==slot)slot.appendChild(dock);}else{const h=deskHost();if(dock.parentNode!==h)h.appendChild(dock);}};
  place();(mq.addEventListener?mq.addEventListener('change',place):mq.addListener(place));
  /* cc197: center the "← Audio →" header on the gap between the two buttons */
  const lbl=dock.querySelector('.audio-label'),cb=dock.querySelector('.audio-btn');
  const db=dock.querySelectorAll('.audio-btn')[1];
  /* cc202: center "Audio" exactly between the two down arrows (the arrows sit over each button's center) */
  const centerLbl=()=>{if(lbl&&cb&&db&&cb.offsetWidth&&db.offsetWidth){lbl.style.left=((cb.offsetLeft+cb.offsetWidth/2+db.offsetLeft+db.offsetWidth/2)/2)+'px'}};
  centerLbl();if(window.ResizeObserver&&cb)new ResizeObserver(centerLbl).observe(cb);window.addEventListener('resize',centerLbl);mq.addEventListener&&mq.addEventListener('change',()=>setTimeout(centerLbl,0));if(document.fonts&&document.fonts.ready)document.fonts.ready.then(centerLbl);
  const SRC={calmness:'/assets/audio/calmness.mp3?v=cc190',dark:'/assets/audio/dark-ambient.mp3?v=cc190'};
  const NAME={calmness:'Calmness',dark:'Dark Ambient'};
  const VOL=0.35,audio={};let active='calmness',started=false,saved=null;
  try{saved=localStorage.getItem('sff-audio')}catch(e){}
  /* cc192: never autoplay on load or refresh; both buttons start muted and music starts only when a button is tapped */
  /* cc200: Calmness autoplays on load (if the browser blocks sound it starts on the first tap/key anywhere on the page); Dark Ambient stays muted until tapped */
  active='calmness';
  /* cc261: mobile (<1024px) starts fully muted: no autoplay, no start on taps elsewhere; music only when an audio button is tapped. */
  const mobAudio=()=>MOBILE.matches;
  if(mobAudio())active='off';
  const get=k=>{if(!audio[k]){const a=new Audio();a.loop=true;a.preload='none';a.volume=0;a.src=SRC[k];audio[k]=a}return audio[k]};
  const fade=(a,to,ms,done)=>{clearInterval(a._f);const from=a.volume,t0=performance.now();a._f=setInterval(()=>{const p=Math.min(1,(performance.now()-t0)/ms);a.volume=from+(to-from)*p;if(p>=1){clearInterval(a._f);done&&done()}},40)};
  const remember=()=>{try{localStorage.setItem('sff-audio',active)}catch(e){}};
  const paint=()=>{dock.querySelectorAll('.audio-btn').forEach(b=>{const k=b.dataset.track,on=active===k; /* cc203: Calmness shows as ON from load; if the browser blocks sound it starts on the first tap/key */b.classList.toggle('is-on',on);b.setAttribute('aria-pressed',on?'true':'false');b.setAttribute('aria-label',NAME[k]+(on?', music on. Click to mute':', muted. Click to play'))});const m=document.getElementById('audio-mute-all');if(m){const all=active==='off';m.classList.toggle('is-muted',all);m.setAttribute('aria-pressed',all?'true':'false')}};
  const stopOthers=k=>Object.keys(audio).forEach(o=>{if(o!==k&&!audio[o].paused)fade(audio[o],0,350,()=>audio[o].pause())});
  const play=k=>{const a=get(k);stopOthers(k);const p=a.play();if(p&&p.then)return p.then(()=>{if(active!==k){a.pause();a.volume=0;return false}started=true;fade(a,VOL,700);paint();return true}).catch(()=>false);started=true;fade(a,VOL,700);return Promise.resolve(true)};
  const gesture=e=>{if(mobAudio())return;if(dock.contains(e.target))return;if(active==='off'||started)return cleanup();play(active).then(ok=>{if(ok)cleanup()})};
  const evs=['pointerdown','keydown','touchend'];
  const cleanup=()=>evs.forEach(n=>document.removeEventListener(n,gesture,true));
  dock.addEventListener('click',e=>{const b=e.target.closest('.audio-btn');if(!b)return;const k=b.dataset.track;
    const a=get(k);
    if(active===k&&!a.paused){active='off';fade(a,0,350,()=>a.pause())}
    else{active=k;play(k)}
    remember();paint();cleanup();});
  /* cc207: master mute — icon-only button centered above the "Audio" label; silences both tracks whatever their state. Per-track buttons are unchanged. */
  const mAll=document.createElement('button');mAll.type='button';mAll.id='audio-mute-all';mAll.className='audio-mute-all';mAll.setAttribute('aria-label','Mute all audio');mAll.title='Mute all';
  mAll.innerHTML='<svg viewBox="0 0 24 24" width="100%" height="100%" aria-hidden="true" focusable="false"><path d="M3 9v6h4l5 4V5L7 9H3z" fill="currentColor"/><path d="M16 9l5 6M21 9l-5 6" stroke="#ff4d5a" stroke-width="2.4" stroke-linecap="round" fill="none"/></svg>';
  dock.appendChild(mAll);
  /* cc214: parented to the audio dock so the mute scrolls with the controls.
     Sized to the cap-height of a capital I in the "Audio" label. Placed to the
     right of the Dark Ambient down-arrow (~6px gap), vertically centred on that
     arrow, which puts it in the space above the word "Ambient". No viewport
     pinning, no scrollTop compensation, no 400ms timer. */
  const capI=()=>{const sp=lbl&&(lbl.querySelector('span')||lbl);if(!sp)return{w:12,h:12};const cs=getComputedStyle(sp),c=document.createElement('canvas').getContext('2d');c.font=(cs.fontWeight||'700')+' '+cs.fontSize+' '+cs.fontFamily;const m=c.measureText('I'),h=Math.round(m.actualBoundingBoxAscent||parseFloat(cs.fontSize)*0.75),w=Math.max(10,h);return{w,h}};
  const arrowBox=(btn,k=1)=>{const D=btn.getBoundingClientRect(),cs=getComputedStyle(btn,'::before'),c=document.createElement('canvas').getContext('2d');c.font=(cs.fontWeight||'700')+' '+cs.fontSize+' '+(cs.fontFamily||'ui-monospace, monospace');const md=c.measureText('\u2193'),ink=(md.actualBoundingBoxLeft||0)+(md.actualBoundingBoxRight||0),aw=(ink>0?ink:md.width)*k,cx=D.left+D.width/2,top=D.top+(parseFloat(cs.top)||0)*k,h=(parseFloat(cs.lineHeight)||parseFloat(cs.fontSize)||0)*k;return{l:cx-aw/2,r:cx+aw/2,t:top,b:top+h,w:aw,h}};
  const placeMute=()=>{if(!lbl||!db||!dock)return;const dockR=dock.getBoundingClientRect();if(!dockR.width)return;
    const svg=mAll.querySelector('svg');
    let size;
    if(mq.matches){
      size=capI();size.w=Math.round(size.w*1.45);size.h=Math.round(size.h*1.45); /* cc220: mobile mute 45% larger, same left edge and vertical centre */
      if(svg)svg.setAttribute('viewBox','0 0 24 24');
    }else{
      /* cc221: desktop mute-all matches the rendered size of the speaker icons in the Calmness / Dark Ambient buttons */
      const ico=dock.querySelector('.audio-btn .audio-ico');const k0=parseFloat(dock.dataset.s)||1;
      const ir=ico&&ico.getBoundingClientRect();
      if(ir&&ir.width){size={w:ir.width/k0,h:ir.height/k0};}else{size=capI();}
      if(svg)svg.setAttribute('viewBox','2 4 21.2 16');
    }
    mAll.style.position='absolute';mAll.style.transform='none';mAll.style.width=size.w+'px';mAll.style.height=size.h+'px';
    const k=parseFloat(dock.dataset.s)||1,A=arrowBox(db,k),gap=6,x=(A.r-dockR.left)/k+gap,y=(A.t+A.h/2-dockR.top)/k-size.h/2;
    if(mAll._x!==x||mAll._y!==y){mAll._x=x;mAll._y=y;mAll.style.left=x+'px';mAll.style.top=y+'px'}};
  placeMute();window.addEventListener('resize',placeMute);if(document.fonts&&document.fonts.ready)document.fonts.ready.then(placeMute);if(window.ResizeObserver)new ResizeObserver(placeMute).observe(dock);mq.addEventListener&&mq.addEventListener('change',()=>setTimeout(placeMute,0));
  /* cc217: desktop audio dock never collides. Rule-based: measure every header piece
     (brand, car, nav tabs, heading lines, treat buttons + cat icons, TFSA copy, clocks, SFF, rev button),
     then take the largest scale (1 down to .5) at which the dock fits either in its home slot
     (right of the brand, bottom kept above the nav tabs) or in the right gutter (right of the tabs,
     under the clock, sitting on the road). Home slot wins ties and keeps full size whenever it fits,
     so wide screens look exactly as before. Mobile is untouched. */
  const fitDock=()=>{
    const clear=()=>{dock.style.left='';dock.style.top='';dock.style.transform='';dock.style.transformOrigin='';dock.dataset.s='';dock.classList.remove('is-gutter');};
    const R=document.documentElement;
    if(mq.matches){
      if(R.dataset.hhDesk){R.style.removeProperty('--header-height');delete R.dataset.hhDesk;}
      if(document.getElementById('div-landing-earned'))document.getElementById('div-landing-earned').dataset.dockPush='';
      if(dock.dataset.s||dock.style.left){clear();placeMute();}
      return;
    }
    /* cc221: desktop dock lives just below the header's green road, left-aligned
       above Dividends Earned. The cc217/cc218 measured header placement and the
       extra header height it forced are no longer used. */
    if(R.dataset.hhDesk){R.style.removeProperty('--header-height');delete R.dataset.hhDesk;}
    const host=deskHost();
    if(dock.parentNode!==host)host.appendChild(dock);
    clear();
    dock.style.left='0px';dock.style.top='0px';
    centerLbl();placeMute();
    const box=()=>{const els=[dock,lbl,mAll,...dock.querySelectorAll('.audio-btn, .audio-label, .audio-label i')].filter(Boolean);
      const rs=els.map(e=>e.getBoundingClientRect()).filter(r=>r.width&&r.height);
      if(!rs.length)return null;
      return{l:Math.min(...rs.map(r=>r.left)),r:Math.max(...rs.map(r=>r.right)),t:Math.min(...rs.map(r=>r.top)),b:Math.max(...rs.map(r=>r.bottom))};};
    const U=box();if(!U)return;
    const H=document.querySelector('.site-header');if(!H)return;
    const hr=H.getBoundingClientRect(),GAP=8;
    const natW=U.r-U.l,natH=U.b-U.t,offX=U.l-0,offY=U.t-0; /* dock origin is currently (0,0) */
    const ov=(a,b,g=GAP)=>a&&b&&a.r+g>b.l&&a.l-g<b.r&&a.b+g>b.t&&a.t-g<b.b;
    const hint=document.querySelector('.sff-rev-hint');
    const hR=hint&&hint.getBoundingClientRect().width?hint.getBoundingClientRect():null;
    const hang=[];
    ['.header-market-stack','.header-holdings-heading','#header-launch-pnl','#index-strip-header','#daily-pnl-hot-header','#daily-pnl-strip-header'].forEach(sel=>{
      document.querySelectorAll(sel).forEach(e=>{
        if(e.hidden)return;
        const walk=n=>{if(!n||n.nodeType!==1)return;const cs=getComputedStyle(n);if(cs.display==='none'||cs.visibility==='hidden')return;
          if(n.children.length&&(cs.display==='flex'||cs.display==='grid'||cs.display==='contents'||n.matches('.header-market-stack,.header-holdings-heading'))){ [...n.children].forEach(walk);return; }
          const r=n.getBoundingClientRect();
          if(r.width>2&&r.height>2&&r.bottom>hr.bottom-2)hang.push({l:r.left,r:r.right,t:r.top,b:r.bottom});
        };walk(e);
      });
    });
    const dv=document.getElementById('div-landing-earned');
    if(dv){dv.dataset.dockPush='';dv.style.marginTop='';}
    const hp=document.getElementById('holdings-page');
    let prefL=36;
    if(hp){
      const col=document.getElementById('div-landing-earned')||hp.querySelector('.native-donut');
      if(col){
        const cr=col.getBoundingClientRect(),pr=hp.getBoundingClientRect();
        if(cr.width>2){const inset=cr.left-pr.left;prefL=(document.getElementById('portfolio-deck')||hp).getBoundingClientRect().left+inset;}
      }
    }
    const at=(X,Y,k)=>({l:X+offX*k,t:Y+offY*k,r:X+offX*k+natW*k,b:Y+offY*k+natH*k});
    const dvr0=dv&&!dv.hidden?dv.getBoundingClientRect():null;
    const dvr=(dvr0&&dvr0.width>2&&dvr0.left>-1000)?dvr0:null;
    const dvrT=dvr?dvr.top:1e9;
    const hangAbove=hang.filter(h=>h.b<dvrT+8);
    const hangB=Math.max(hr.bottom,hR?hR.bottom:0,...hangAbove.map(h=>h.b));
    const tries=[];
    for(const k of [1,0.95,0.9,0.85,0.8,0.75,0.7]){
      for(const mode of ['home','below']){
        let X=prefL-offX*k;
        const Y=(mode==='home'?hr.bottom:hangB)+GAP-offY*k;
        let u=at(X,Y,k);
        if(hR&&ov(u,{l:hR.left,r:hR.right,t:hR.top,b:hR.bottom})){
          X=hR.right+GAP-offX*k;u=at(X,Y,k);
          if(hR&&ov(u,{l:hR.left,r:hR.right,t:hR.top,b:hR.bottom}))continue;
        }
        if(hang.some(h=>ov(u,h)))continue;
        if(u.l<GAP||u.r>window.innerWidth-GAP)continue;
        const dOK=!dvr||u.b+GAP<=dvr.top||u.r<dvr.left||u.l>dvr.right;
        const push=dOK?0:Math.ceil(u.b+GAP-dvr.top);
        tries.push({k,X,Y,push,mode,score:k-0.004*push+(mode==='home'?0.05:0)});
      }
    }
    tries.sort((a,b)=>b.score-a.score);
    const pick=tries[0]||{k:0.7,X:prefL-offX*0.7,Y:hangB+GAP-offY*0.7,push:0};
    dock.style.left=Math.round(pick.X)+'px';
    dock.style.top=Math.round(pick.Y)+'px';
    dock.style.transformOrigin='0 0';
    dock.style.transform=pick.k===1?'':'scale('+pick.k+')';
    dock.dataset.s=String(pick.k);
    if(dv&&pick.push>0)dv.dataset.dockPush=String(pick.push);
    placeMute();
    try{if(typeof fitFoldRow==='function')fitFoldRow();}catch(e){}
    try{if(typeof fitRevClear==='function')fitRevClear();}catch(e){}
  };
  window.fitAudioDock=fitDock;
  {let t;const later=()=>{clearTimeout(t);t=setTimeout(fitDock,180);};window.addEventListener('resize',later);window.addEventListener('load',later);mq.addEventListener&&mq.addEventListener('change',later);if(document.fonts&&document.fonts.ready)document.fonts.ready.then(later);later();setTimeout(fitDock,1500);window.addEventListener('load',()=>[3500,7000].forEach(t=>setTimeout(()=>{fitDock._n=0;fitDock();},t)));} /* cc218: late re-fits once data, fonts and treat buttons have settled */
  mAll.addEventListener('click',e=>{e.stopPropagation();active='off';Object.keys(audio).forEach(k=>{const a=audio[k];fade(a,0,350,()=>a.pause())});remember();paint();cleanup();});
  paint();
  evs.forEach(n=>document.addEventListener(n,gesture,true));
  if(mobAudio()){cleanup();paint()}else play(active).then(ok=>{if(ok)cleanup();paint()});
  /* cc261: mobile - pause music when the page is hidden/closed so the phone's media bar does not keep running. */
  const mobPause=()=>{if(!mobAudio())return;Object.keys(audio).forEach(k=>{const a=audio[k];try{clearInterval(a._f);a.pause()}catch(e){}})};
  document.addEventListener('visibilitychange',()=>{if(document.hidden)mobPause()});
  window.addEventListener('pagehide',mobPause);
})();

/* cc217: desktop heading row never collides. "Get Rich Slowly." stays centred when there is room;
   on narrow desktops the TFSA copy slides right (up to the clock) and the heading slides left
   (not past the brand/car) until nothing touches. Uses the CSS `translate` property so the
   existing transform-based treat-button shift on the TFSA block still composes. */
function fitHeaderRow(){
  const H=document.querySelector('.site-header');if(!H)return;
  const head=H.querySelector('.header-holdings-heading'),aside=H.querySelector('.header-holdings-aside');
  const nav=H.querySelector('.topnav');
  if(head){head.style.translate='';head.style.scale='';head.style.transformOrigin='';}if(aside)aside.style.translate='';if(nav)nav.style.left='';
  if(!window.matchMedia('(min-width:1024px)').matches||!head)return;
  if(nav){nav.classList.remove('is-tight');if(nav.scrollWidth>nav.clientWidth+1)nav.classList.add('is-tight');}
  {const car=H.querySelector('.brand-jaguar-img'),cr=car&&car.getBoundingClientRect(),nr=nav&&nav.getBoundingClientRect();if(cr&&nr&&cr.width&&cr.right+12>nr.left)nav.style.left=Math.round(cr.right+12-H.getBoundingClientRect().left)+'px';}
  if(nav&&nav.style.left&&!nav.classList.contains('is-tight')&&nav.scrollWidth>nav.clientWidth+1)nav.classList.add('is-tight'); // tabs never slide under the car
  const rg=e=>{if(!e||e.hidden)return null;const cs=getComputedStyle(e);if(cs.display==='none'||cs.visibility==='hidden')return null;const q=document.createRange();q.selectNodeContents(e);const a=q.getBoundingClientRect();return a.width?a:null;};
  const un=a=>{a=a.filter(Boolean);return a.length?{left:Math.min(...a.map(r=>r.left)),right:Math.max(...a.map(r=>r.right)),top:Math.min(...a.map(r=>r.top)),bottom:Math.max(...a.map(r=>r.bottom))}:null;};
  const hb=un(['.header-holdings-kicker','.header-holdings-title','.header-holdings-launch','#header-launch-pnl'].map(q=>rg(H.querySelector(q))));if(!hb)return;
  const hr=H.getBoundingClientRect(),GAP=12;
  const left=un([rg(H.querySelector('.brand-title-block h1')),(e=>e&&e.getBoundingClientRect().width?e.getBoundingClientRect():null)(H.querySelector('.brand-jaguar-img'))]);
  const ck=un([rg(H.querySelector('.market-clock-open')),rg(H.querySelector('.market-clock-close'))]);
  const minL=left?left.right+GAP:hr.left+8,maxR=ck?ck.left-GAP:hr.right-8;
  const copyEl=aside&&aside.querySelector('.page-one-heading-copy');
  let cb=copyEl?un([rg(copyEl),(e=>e&&e.getBoundingClientRect().width?e.getBoundingClientRect():null)(aside.querySelector('.tfsa-info-toggle'))]):null;
  if(cb&&cb.top>hr.bottom-4)cb=null; // TFSA block parked under the clocks (session hours): not in this row
  let ha=0,aa=0;
  if(cb){
    if(cb.right>maxR)aa=maxR-cb.right; // keep the TFSA block clear of the clock
    const need=hb.right+GAP-(cb.left+aa);
    if(need>0){const room=Math.max(0,maxR-(cb.right+aa)),m=Math.min(need,room);aa+=m;const rest=need-m;if(rest>0)ha=-Math.min(rest,Math.max(0,hb.left-minL));}
  }else if(hb.right>maxR)ha=-Math.min(hb.right-maxR,Math.max(0,hb.left-minL));
  if(hb.left+ha<minL)ha=minL-hb.left;
  const limR=cb?cb.left+aa-GAP:maxR;
  if(hb.right+ha>limR&&limR-minL>40){const k=Math.max(0.6,(limR-minL)/(hb.right-hb.left));head.style.transformOrigin='50% 0';head.style.scale=String(+k.toFixed(3));ha=(minL+limR)/2-(hb.left+hb.right)/2;} // no room at all: shrink the heading into the gap
  if(ha)head.style.translate=Math.round(ha)+'px 0';
  if(aa&&aside)aside.style.translate=Math.round(aa)+'px 0';
}

/* cc218: the "SFF vs Indices" pill hangs centred under the header; on narrower desktops it ran over
   "Dividends earned … See Dividends →". Slide the pill right just far enough (12px gap), never past
   the right page margin; if that is still not enough, the dividends row moves down below the pill. */
function fitFoldRow(){
  const idx=document.getElementById('index-strip-header'),dv=document.getElementById('div-landing-earned');
  if(idx)idx.style.translate='';if(dv)dv.style.marginTop='';
  if(!window.matchMedia('(min-width:1024px)').matches)return;
  if(dv&&!dv.hidden&&idx&&!idx.hidden){
    const ir=idx.getBoundingClientRect();
    if(ir.width){
      const kids=[...dv.children].filter(e=>e.getBoundingClientRect().width>0);
      const rs=kids.map(e=>{const q=document.createRange();q.selectNodeContents(e);return q.getBoundingClientRect();}).filter(r=>r.width);
      if(rs.length){
        const L={left:Math.min(...rs.map(r=>r.left)),right:Math.max(...rs.map(r=>r.right)),top:Math.min(...rs.map(r=>r.top)),bottom:Math.max(...rs.map(r=>r.bottom))};
        if(L.bottom+4>ir.top&&L.top-4<ir.bottom){
          const need=L.right+12-ir.left;
          if(need>0){
            const room=Math.max(0,window.innerWidth-36-ir.right);
            if(need<=room)idx.style.translate=Math.ceil(need)+'px 0';
            else dv.style.marginTop=Math.ceil(ir.bottom+6-L.top)+'px';
          }
        }
      }
    }
  }
  const push=parseFloat(dv&&dv.dataset.dockPush||0);
  if(dv&&push)dv.style.marginTop=(parseFloat(dv.style.marginTop)||0)+push+'px';
}
(function(){let q=0;const run=()=>{q=0;try{fitFoldRow();}catch(e){}};const later=()=>{if(!q)q=requestAnimationFrame(run);};
  window.addEventListener('resize',later);window.addEventListener('load',later);if(document.fonts&&document.fonts.ready)document.fonts.ready.then(later);
  const go=()=>{const t=document.getElementById('portfolio-deck'),h=document.querySelector('.header-market-stack');if(window.MutationObserver){const mo=new MutationObserver(later);if(t)mo.observe(t,{childList:true,subtree:true,characterData:true});if(h)mo.observe(h,{childList:true,subtree:true,characterData:true,attributes:true,attributeFilter:['hidden']});}later();};
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',go);else go();})();

/* cc219: pages 2-5 on desktop: the Rev hint hangs below the header at the far left and used to sit on the
   "CONTENT PAGE n / 5" eyebrow when the header grows. Push each of those pages' content down just far enough
   (8px clear of the hint). Holdings has its own layout and is left alone. */
function fitRevClear(){
  const desk=window.matchMedia('(min-width:1024px)').matches,hint=document.querySelector('.sff-rev-hint');
  const slides=[...document.querySelectorAll('.content-slide')].filter(x=>x.id!=='holdings-page');
  const setPad=(x,add)=>{const cur=x._revAdd||0;if(add===cur)return;const st=x.scrollTop,base=parseFloat(getComputedStyle(x).paddingTop)-cur;x.style.paddingTop=add?(base+add)+'px':'';x._revAdd=add;x.scrollTop=st;};
  const hr=hint&&hint.getBoundingClientRect();
  const dockEl=document.getElementById('audio-dock');
  let dr=null;
  if(desk&&dockEl&&dockEl.closest('#audio-desk-host')){
    const els=[dockEl,dockEl.querySelector('.audio-label'),document.getElementById('audio-mute-all'),...dockEl.querySelectorAll('.audio-btn')].filter(Boolean);
    const rs=els.map(e=>e.getBoundingClientRect()).filter(r=>r.width&&r.height);
    if(rs.length)dr={left:Math.min(...rs.map(r=>r.left)),right:Math.max(...rs.map(r=>r.right)),top:Math.min(...rs.map(r=>r.top)),bottom:Math.max(...rs.map(r=>r.bottom))};
  }
  if(!desk||((!hr||!hr.width)&&!dr)){slides.forEach(x=>{setPad(x,0);x.classList.remove('rev-mask');});return;}
  const header=document.querySelector('.site-header');
  const headerB=header?header.getBoundingClientRect().bottom:0;
  const dl=(document.getElementById('portfolio-deck')||document.body).getBoundingClientRect().left;
  const obs=[hr&&hr.width?hr:null,dr].filter(Boolean);
  const obsR=Math.max(...obs.map(o=>o.right)),obsB=Math.max(...obs.map(o=>o.bottom));
  slides.forEach(x=>{const e=x.querySelector('.eyebrow');if(!e){x.classList.remove('rev-mask');return;}
    const q=document.createRange();q.selectNodeContents(e);const r=q.getBoundingClientRect(),sr=x.getBoundingClientRect();
    if(!r.width){x.classList.remove('rev-mask');return;}
    /* compare in slide-local x so off-screen (transformed) pages still get padded */
    const relL=r.left-sr.left,relR=r.right-sr.left;
    const hit=obs.filter(o=>{const oL=o.left-dl,oR=o.right-dl;return relL<oR+8&&relR>oL-8;});
    if(!hit.length){setPad(x,0);x.classList.remove('rev-mask');return;}
    const bottom=Math.max(...hit.map(o=>o.bottom));
    const naturalRel=r.top-sr.top+x.scrollTop-(x._revAdd||0);
    setPad(x,Math.max(0,Math.ceil(bottom+8-(headerB+naturalRel))));
    x.style.setProperty('--rev-x',Math.ceil(obsR+8-dl)+'px');x.style.setProperty('--rev-y',Math.ceil(obsB+8-headerB)+'px');
    /* a page taller than the window scrolls inside itself: keep scrolled content from passing under the hint / dock */
    x.classList.toggle('rev-mask',x.scrollHeight>x.clientHeight+1);});
}
(function(){let t;const later=d=>{clearTimeout(t);t=setTimeout(()=>{try{fitRevClear();}catch(e){}},d||350);};
  window.addEventListener('resize',()=>later(500));window.addEventListener('load',()=>{later(300);[1500,3800,7300].forEach(d=>setTimeout(()=>later(10),d));});
  if(document.fonts&&document.fonts.ready)document.fonts.ready.then(()=>later(100));
  document.querySelectorAll('.topnav [data-page]').forEach(b=>b.addEventListener('click',()=>later(50)));
  window.addEventListener('hashchange',()=>later(50));})();

/* cc238: "FX_" link in the FX badge — hover shows the FX tooltip, click/tap pins it (closes on re-click or page change). */
(function(){
  const FX_TIP_TEXT='Amount in Canadian dollars earned from USD holdings increasing in value. This can fluctuate daily.';
  let tip=null,pinned=false,hovering=false;
  function getTip(){
    if(tip)return tip;
    tip=document.createElement('div');tip.className='fx-link-tip';tip.id='fx-link-tip';tip.setAttribute('role','tooltip');tip.hidden=true;tip.textContent=FX_TIP_TEXT;
    document.body.appendChild(tip);return tip;
  }
  function place(link){
    const t=getTip(),badge=link.closest('.fx-badge')||link,r=badge.getBoundingClientRect(),lr=link.getBoundingClientRect();
    t.hidden=false;
    const tw=t.offsetWidth,th=t.offsetHeight;
    let left=lr.left+lr.width/2-tw/2; // centred under the FX_ link, below the whole badge
    left=Math.max(8,Math.min(left,window.innerWidth-tw-8));
    let top=r.bottom+8;
    if(top+th>window.innerHeight-8)top=r.top-th-8;
    t.style.left=Math.round(left)+'px';t.style.top=Math.round(top)+'px';
  }
  function sync(){
    const link=document.querySelector('.fx-badge .fx-link');
    const t=getTip();
    if(!link||link.offsetParent===null&&getComputedStyle(link.closest('.fx-badge')).display==='none'){t.hidden=true;return;}
    link.closest('.fx-badge').querySelectorAll('.fx-link,.fx-q').forEach(x=>x.setAttribute('aria-expanded',pinned?'true':'false'));
    if(pinned||hovering)place(link);else t.hidden=true;
  }
  const linkOf=e=>e.target&&e.target.closest?e.target.closest('.fx-badge .fx-link, .fx-badge .fx-q'):null;
  document.addEventListener('mouseover',e=>{if(linkOf(e)){hovering=true;sync();}});
  document.addEventListener('mouseout',e=>{if(linkOf(e)){hovering=false;sync();}});
  document.addEventListener('focusin',e=>{if(linkOf(e)){hovering=true;sync();}});
  document.addEventListener('focusout',e=>{if(linkOf(e)){hovering=false;sync();}});
  document.addEventListener('click',e=>{
    if(linkOf(e)){e.preventDefault();e.stopPropagation();pinned=!pinned;sync();return;}
    if((pinned||hovering)&&!(e.target.closest&&e.target.closest('.fx-link-tip'))){pinned=false;hovering=false;sync();} // cc239: tap-away closes
  },true);
  // cc239: some controls swallow the tap's click, so close on an outside press (pointerdown) as well.
  document.addEventListener('pointerdown',e=>{
    if(linkOf(e))return;
    if((pinned||hovering)&&!(e.target.closest&&e.target.closest('.fx-link-tip'))){pinned=false;hovering=false;sync();}
  },true);
  const close=()=>{pinned=false;hovering=false;sync();};
  document.querySelectorAll('.topnav [data-page]').forEach(b=>b.addEventListener('click',close));
  window.addEventListener('hashchange',close);
  window.addEventListener('resize',()=>{if(pinned||hovering)sync();});
  window.addEventListener('scroll',()=>{if(pinned||hovering)sync();},true);
})();

// cc264: Covered Calls history - "?" help button left of EXPIRED WORTHLESS toggles an explanatory popover.
(function(){
 const TEXT='Expiring worthless is the best-case outcome for a covered call seller. The buyer\'s contract goes to $0, so I keep 100% of the upfront cash premium and still own all my shares.';
 let pop=null, btn=null;
 function close(){ if(pop) pop.hidden=true; if(btn) btn.setAttribute('aria-expanded','false'); btn=null; }
 function place(b){
  const r=b.getBoundingClientRect();
  pop.hidden=false;
  const pw=pop.offsetWidth, ph=pop.offsetHeight, vw=window.innerWidth, vh=window.innerHeight;
  let left=Math.min(Math.max(8, r.left + r.width/2 - pw/2), vw-pw-8);
  let top=r.top-ph-8;
  if(top<8) top=r.bottom+8;
  if(top+ph>vh-8) top=Math.max(8, vh-ph-8);
  pop.style.left=Math.round(left)+'px'; pop.style.top=Math.round(top)+'px';
 }
 document.addEventListener('click',e=>{
  const b=e.target&&e.target.closest?e.target.closest('.cc-xw-help'):null;
  if(b){
   e.preventDefault(); e.stopPropagation();
   if(btn===b && pop && !pop.hidden){ close(); return; }
   if(!pop){ pop=document.createElement('div'); pop.className='cc-xw-pop'; pop.id='cc-xw-pop'; pop.setAttribute('role','tooltip'); pop.textContent=TEXT; document.body.appendChild(pop); }
   if(btn) btn.setAttribute('aria-expanded','false');
   btn=b; b.setAttribute('aria-expanded','true'); b.setAttribute('aria-describedby','cc-xw-pop'); place(b); return;
  }
  if(pop && !pop.hidden && !(e.target&&pop.contains(e.target))) close();
 },true);
 document.addEventListener('keydown',e=>{ if(e.key==='Escape' && pop && !pop.hidden) close(); });
 window.addEventListener('resize',()=>{ if(pop && !pop.hidden && btn && btn.isConnected) place(btn); else if(pop && !pop.hidden) close(); });
 window.addEventListener('scroll',()=>{ if(pop && !pop.hidden){ if(btn && btn.isConnected) place(btn); else close(); } },true);
})();

/* cc270: place the One Lap Daily pill ahead of the Jaguar's front bumper, just above the green road line and left of 1 · Holdings. */
(()=>{
  const link=document.getElementById('jag-race-link');
  const header=document.querySelector('.site-header');
  if(!link||!header)return;
  const place=()=>{
    const car=header.querySelector('.brand-jaguar-img');
    const hold=header.querySelector('.topnav button[data-page="0"]');
    if(!car||!hold)return;
    const hr=link.offsetParent?link.offsetParent.getBoundingClientRect():header.getBoundingClientRect();
    const cr=car.getBoundingClientRect();
    const hd=hold.getBoundingClientRect();
    if(!cr.width||!hr.width)return;
    const mobile=window.matchMedia('(max-width:1023.98px)').matches;
    link.classList.remove('is-three','is-compact','is-mobile','is-two','is-large');
    link.style.width='';link.style.height='';
    link.classList.add('is-placed');
    link.hidden=false;
    if(mobile){
      link.classList.add('is-two','is-mobile');
      const clock=header.querySelector('.market-clock-open')||header.querySelector('.market-clock');
      const left=cr.right+4;
      const top=Math.max(2,cr.top-2);
      link.style.left=Math.round(left-hr.left)+'px';
      link.style.top=Math.round(top-hr.top)+'px';
      const pr=link.getBoundingClientRect();
      let limit=hr.right-6;
      if(clock){
        const kr=clock.getBoundingClientRect();
        if(kr.width){
          // countdown digits sit on the right of the clock block; the date line starts further left, lower down
          const date=clock.querySelector('#open-at')||clock.querySelector('span:last-child');
          const count=clock.querySelector('#open-countdown')||clock.querySelector('strong');
          const dr=date&&date.getBoundingClientRect();
          const nr=count&&count.getBoundingClientRect();
          if(dr&&dr.width&&pr.bottom>dr.top-1) limit=Math.min(limit,dr.left-3);
          else if(nr&&nr.width) limit=Math.min(limit,nr.left-4);
          else limit=Math.min(limit,kr.left-4);
        }
      }
      if(pr.right>limit||pr.bottom>header.querySelector('.topnav').getBoundingClientRect().top-1||pr.left<cr.right+1){
        link.classList.remove('is-placed');
        return;
      }
      link.classList.add('is-placed');
      return;
    }
    const desktop=window.matchMedia('(min-width:1700px)').matches;
    if(desktop){
      const zoneL=cr.right+4;
      const zoneR=hd.left-19;
      const roadY=header.getBoundingClientRect().bottom-1;
      const top=roadY-70;
      const bottom=roadY-6;
      const width=zoneR-zoneL;
      const height=bottom-top;
      if(width>=168&&height>=48){
        link.classList.add('is-two','is-large');
        link.style.width=Math.round(width)+'px';
        link.style.height=Math.round(height)+'px';
        link.style.left=Math.round(zoneL-hr.left)+'px';
        link.style.top=Math.round(top-hr.top)+'px';
        link.classList.add('is-placed');
        return;
      }
    }
    const zoneL=cr.right+5;
    const zoneR=hd.left-10;
    const roadY=hr.bottom-1;
    const short=hr.height<130;
    const zoneTop=roadY-(short?58:68);
    const zoneB=roadY-4;
    const fit=(cls)=>{
      link.classList.remove('is-two','is-three','is-compact');
      cls.forEach(c=>link.classList.add(c));
      link.style.left='0px';link.style.top='0px';
      return link.getBoundingClientRect();
    };
    let pr=fit(['is-two']);
    if(pr.width>zoneR-zoneL-6) pr=fit(['is-three','is-compact']);
    if(pr.width>zoneR-zoneL-2||zoneR-zoneL<36){
      link.classList.remove('is-placed');
      return;
    }
    const left=zoneL+(zoneR-zoneL-pr.width)/2;
    const top=zoneTop+Math.max(0,(zoneB-zoneTop-pr.height)/2);
    link.style.left=Math.round(left-hr.left)+'px';
    link.style.top=Math.round(top-hr.top)+'px';
    link.classList.add('is-placed');
  };
  let t;
  const later=()=>{clearTimeout(t);t=setTimeout(place,120);};
  window.addEventListener('resize',later);
  window.addEventListener('load',()=>{place();setTimeout(place,600);setTimeout(place,1800);});
  if(document.fonts&&document.fonts.ready)document.fonts.ready.then(place);
  place();
})();
