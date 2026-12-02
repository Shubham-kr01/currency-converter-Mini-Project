'use strict';

const API = 'https://api.frankfurter.dev/v1';
const CURRENCIES = {
  AUD:['Australian Dollar','🇦🇺'], BGN:['Bulgarian Lev','🇧🇬'], BRL:['Brazilian Real','🇧🇷'],
  CAD:['Canadian Dollar','🇨🇦'], CHF:['Swiss Franc','🇨🇭'], CNY:['Chinese Yuan','🇨🇳'],
  CZK:['Czech Koruna','🇨🇿'], DKK:['Danish Krone','🇩🇰'], EUR:['Euro','🇪🇺'],
  GBP:['British Pound','🇬🇧'], HKD:['Hong Kong Dollar','🇭🇰'], HUF:['Hungarian Forint','🇭🇺'],
  IDR:['Indonesian Rupiah','🇮🇩'], ILS:['Israeli New Shekel','🇮🇱'], INR:['Indian Rupee','🇮🇳'],
  ISK:['Icelandic Króna','🇮🇸'], JPY:['Japanese Yen','🇯🇵'], KRW:['South Korean Won','🇰🇷'],
  MXN:['Mexican Peso','🇲🇽'], MYR:['Malaysian Ringgit','🇲🇾'], NOK:['Norwegian Krone','🇳🇴'],
  NZD:['New Zealand Dollar','🇳🇿'], PHP:['Philippine Peso','🇵🇭'], PLN:['Polish Złoty','🇵🇱'],
  RON:['Romanian Leu','🇷🇴'], SEK:['Swedish Krona','🇸🇪'], SGD:['Singapore Dollar','🇸🇬'],
  THB:['Thai Baht','🇹🇭'], TRY:['Turkish Lira','🇹🇷'], USD:['US Dollar','🇺🇸'],
  ZAR:['South African Rand','🇿🇦']
};
const $ = id => document.getElementById(id);
const store = {
  get(key, fallback=[]) { try { const value=JSON.parse(localStorage.getItem('cosmic_'+key)); return value ?? fallback; } catch { return fallback; } },
  set(key, value) { try { localStorage.setItem('cosmic_'+key, JSON.stringify(value)); } catch { showToast('Browser storage is unavailable.'); } }
};
let currentRate = null, rateDate = null, currentRates = {}, toastTimer;
const fmt = (value, currency, maximum=4) => new Intl.NumberFormat(undefined,{style:'currency',currency,maximumFractionDigits:maximum}).format(value);
const numberFmt = value => new Intl.NumberFormat(undefined,{maximumFractionDigits:8}).format(value);
const currencyName = code => `${code} — ${CURRENCIES[code]?.[0] || code}`;
const flagFor = code => CURRENCIES[code]?.[1] || '🌐';

function showToast(message) {
  const el=$('toast'); el.textContent=message; el.classList.add('show');
  clearTimeout(toastTimer); toastTimer=setTimeout(()=>el.classList.remove('show'),2600);
}
function populateSelect(select, selected) {
  select.innerHTML='';
  Object.keys(CURRENCIES).sort().forEach(code=>{
    const option=document.createElement('option'); option.value=code; option.textContent=currencyName(code);
    option.selected=code===selected; select.appendChild(option);
  });
}
function updateFlags() {
  $('fromFlag').textContent=flagFor($('fromCurrency').value);
  $('toFlag').textContent=flagFor($('toCurrency').value);
}
function validAmount() {
  const raw=$('amountInput').value.trim();
  if(raw==='') return {ok:false,message:'Enter an amount to convert.'};
  const amount=Number(raw);
  if(!Number.isFinite(amount)) return {ok:false,message:'Enter a valid number.'};
  if(amount<0) return {ok:false,message:'Amount cannot be negative.'};
  if(amount>1e15) return {ok:false,message:'Amount is too large to convert.'};
  return {ok:true,amount};
}
async function fetchRate(from,to) {
  if(from===to) return {rate:1,date:new Date().toISOString().slice(0,10)};
  const response=await fetch(`${API}/latest?base=${encodeURIComponent(from)}&symbols=${encodeURIComponent(to)}`,{headers:{Accept:'application/json'}});
  if(!response.ok) throw new Error(response.status===404?'Currency pair is not available.':`Rate service returned ${response.status}.`);
  const data=await response.json();
  const rate=data?.rates?.[to];
  if(!Number.isFinite(rate)||rate<=0) throw new Error('The rate service returned an invalid exchange rate.');
  return {rate,date:data.date};
}
async function convert({record=true}={}) {
  const amountCheck=validAmount(), from=$('fromCurrency').value, to=$('toCurrency').value;
  updateFlags();
  if(!amountCheck.ok) { $('errorMessage').textContent=amountCheck.message; $('resultOutput').textContent='—'; return; }
  $('errorMessage').textContent=''; $('statusText').textContent='Updating exchange rate…';
  if(from===to) {
    currentRate=1; rateDate=new Date().toISOString().slice(0,10); renderConversion(amountCheck.amount,from,to,1);
    if(record) addHistory(amountCheck.amount,from,to,1,amountCheck.amount);
    $('statusText').textContent='Same-currency conversion'; return;
  }
  $('resultOutput').textContent='…';
  try {
    const result=await fetchRate(from,to);
    currentRate=result.rate; rateDate=result.date;
    renderConversion(amountCheck.amount,from,to,result.rate);
    $('statusText').textContent='Latest available reference rate loaded';
    if(record) addHistory(amountCheck.amount,from,to,result.rate,amountCheck.amount*result.rate);
    checkAlerts(from,to,result.rate);
  } catch(error) {
    $('resultOutput').textContent='—'; $('errorMessage').textContent=`Unable to load rates. ${error.message} Check your connection and try again.`;
    $('statusText').textContent='Rate service unavailable';
  }
}
function renderConversion(amount,from,to,rate) {
  const result=amount*rate;
  $('resultOutput').textContent=fmt(result,to,Math.min(8,Math.max(2,rate<0.01?6:4)));
  $('rateLine').textContent=`1 ${from} = ${numberFmt(rate)} ${to}`;
  $('rateChange').textContent='• Reference rate';
  $('updatedAt').textContent=`◷ Rate date: ${rateDate || '—'}`;
}
function resetConversion() {
  currentRate=null;rateDate=null;
  $('resultOutput').textContent='—';
  $('rateLine').textContent='Select currencies, then click Convert.';
  $('rateChange').textContent='';
  $('updatedAt').textContent='◷ Waiting to convert';
  $('statusText').textContent='Ready to convert';
  $('errorMessage').textContent='';
}
function addHistory(amount,from,to,rate,result) {
  const history=store.get('history');
  history.unshift({amount,from,to,rate,result,date:new Date().toISOString()});
  store.set('history',history.slice(0,30));
}
function renderHistory() {
  const rows=store.get('history'); $('historyTable').innerHTML='';
  $('historyEmpty').hidden=rows.length>0;
  rows.forEach(item=>{
    const tr=document.createElement('tr');
    const date=new Date(item.date);
    [date.toLocaleString(),`${numberFmt(item.amount)} ${item.from} → ${fmt(item.result,item.to,4)}`,item.to,numberFmt(item.rate)].forEach((value,i)=>{
      const td=document.createElement('td'); td.textContent=value; tr.appendChild(td);
    });
    $('historyTable').appendChild(tr);
  });
}
async function loadRates(base=$('ratesBase').value||'USD') {
  $('ratesTable').innerHTML='<tr><td colspan="4">Loading exchange rates…</td></tr>';
  try {
    const response=await fetch(`${API}/latest?base=${encodeURIComponent(base)}`,{headers:{Accept:'application/json'}});
    if(!response.ok) throw new Error(`Rate service returned ${response.status}.`);
    const data=await response.json(); currentRates=data.rates||{};
    const tbody=$('ratesTable');tbody.innerHTML='';
    Object.entries(currentRates).sort(([a],[b])=>a.localeCompare(b)).forEach(([code,rate])=>{
      const tr=document.createElement('tr');
      const name=document.createElement('td');name.textContent=`${flagFor(code)}  ${CURRENCIES[code]?.[0]||code}`;
      const codeCell=document.createElement('td');codeCell.textContent=code;
      const rateCell=document.createElement('td');rateCell.textContent=numberFmt(rate);
      const action=document.createElement('td');const button=document.createElement('button');button.className='table-action';button.textContent='Use pair';
      button.addEventListener('click',()=>{ $('fromCurrency').value=base; $('toCurrency').value=code; updateFlags(); navigate('convert'); convert(); });action.appendChild(button);
      tr.append(name,codeCell,rateCell,action);tbody.appendChild(tr);
    });
    $('ratesNote').textContent=`Base: ${base} · Rate date: ${data.date}. Indicative reference rates, not guaranteed transaction prices.`;
  } catch(error) {
    $('ratesTable').innerHTML=`<tr><td colspan="4">Could not load rates. ${error.message}</td></tr>`;
  }
}
function navigate(page) {
  const pages={convert:'convertPage',rates:'ratesPage',history:'historyPage'};
  if(!pages[page]) return;
  document.querySelectorAll('.page-view').forEach(el=>el.classList.toggle('active',el.id===pages[page]));
  document.querySelectorAll('.nav-link').forEach(el=>el.classList.toggle('active',el.dataset.page===page));
  $('main').scrollIntoView({behavior:'smooth',block:'start'});
  $('main').classList.toggle('content-active',page!=='convert');
  $('main').querySelector('.hero-copy').style.display=page==='convert'?'':'none';
  $('main').querySelector('.quote-card').style.display=page==='convert'?'':'none';
  $('main').querySelector('.quick-actions').style.display=page==='convert'?'':'none';
  $('main').querySelector('.convert-layout').style.display=page==='convert'?'':'none';
  $('main').querySelector('.main-nav')?.classList.remove('open');
  if(page==='rates')loadRates();
  if(page==='history')renderHistory();
}
function openAlert() {
  $('alertFrom').textContent=$('fromCurrency').value;$('targetRate').value='';
  $('alertFeedback').textContent='';$('alertDialog').showModal();
}
function saveAlert() {
  const target=Number($('targetRate').value);
  if(!Number.isFinite(target)||target<=0){$('alertFeedback').textContent='Please enter a target rate greater than zero.';return;}
  const from=$('fromCurrency').value,to=$('toCurrency').value;
  const alerts=store.get('alerts');alerts.push({from,to,target,created:new Date().toISOString()});store.set('alerts',alerts);
  $('alertDialog').close();showToast(`Alert saved for ${from} / ${to}.`);
}
function checkAlerts(from,to,rate) {
  const alerts=store.get('alerts');let hit=[];
  const remaining=alerts.filter(a=>{
    if(a.from===from&&a.to===to&&rate>=a.target){hit.push(a);return false;}return true;
  });
  if(hit.length){store.set('alerts',remaining);showToast(`Target rate reached: ${from} / ${to} is ${numberFmt(rate)}.`);}
}
function applyTheme(theme) {
  const light=theme==='light';
  document.body.classList.toggle('light',light);
  $('themeToggle').textContent=light?'☾':'☀';
  $('themeToggle').title=`Switch to ${light?'dark':'light'} mode`;
  $('themeToggle').setAttribute('aria-label',`Switch to ${light?'dark':'light'} mode`);
  $('themeToggle').setAttribute('aria-pressed',String(light));
}
function init() {
  populateSelect($('fromCurrency'),'INR');populateSelect($('toCurrency'),'USD');populateSelect($('ratesBase'),'USD');
  applyTheme(store.get('theme','dark')==='light'?'light':'dark');
  updateFlags();
  $('fromCurrency').addEventListener('change',()=>{updateFlags();resetConversion();});
  $('toCurrency').addEventListener('change',()=>{updateFlags();resetConversion();});
  $('amountInput').addEventListener('input',resetConversion);
  $('swapButton').addEventListener('click',()=>{const from=$('fromCurrency').value;$('fromCurrency').value=$('toCurrency').value;$('toCurrency').value=from;updateFlags();resetConversion();});
  $('convertButton').addEventListener('click',()=>convert());
  $('refreshButton').addEventListener('click',()=>convert({record:false}));
  $('ratesBase').addEventListener('change',e=>loadRates(e.target.value));
  document.querySelectorAll('[data-page]').forEach(el=>el.addEventListener('click',()=>navigate(el.dataset.page)));
  $('alertShortcut').addEventListener('click',openAlert);
  $('clearHistory').addEventListener('click',()=>{if(confirm('Clear all saved conversion history?')){store.set('history',[]);renderHistory();showToast('History cleared.');}});
  $('saveAlert').addEventListener('click',saveAlert);$('cancelAlert').addEventListener('click',()=>$('alertDialog').close());
  $('aboutButton').addEventListener('click',()=>$('aboutDialog').showModal());
  $('closeAbout').addEventListener('click',()=>$('aboutDialog').close());
  $('themeToggle').addEventListener('click',()=>{
    const theme=document.body.classList.contains('light')?'dark':'light';
    applyTheme(theme);store.set('theme',theme);
  });
  $('mobileMenu').addEventListener('click',()=>$('main').querySelector('.main-nav').classList.toggle('open'));
  for(let i=0;i<65;i++){const star=document.createElement('i');star.className='tiny-star';star.style.left=`${Math.random()*100}%`;star.style.top=`${Math.random()*100}%`;star.style.animationDelay=`${Math.random()*4}s`;$('starField').appendChild(star);}
}
document.addEventListener('DOMContentLoaded',init);
