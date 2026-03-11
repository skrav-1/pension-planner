// Pension Planner script.js
// Modular functions, localStorage, Chart.js usage, PDF export, validation, and animations.

// Helpers
const fmt = (v) => new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 }).format(v||0);
const yearEl = document.getElementById('year'); if(yearEl) yearEl.textContent = new Date().getFullYear();

// Animated counter
function animateValue(el, start, end, duration=800){
  let startTime=null; const step=(ts)=>{
    if(!startTime) startTime=ts; const progress=Math.min((ts-startTime)/duration,1);
    const value=Math.round(start + (end-start)*progress);
    el.textContent = fmt(value);
    if(progress<1) requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
}

// Financial formulas
// Validation helpers
function showError(inputEl, msg){ if(!inputEl) return; clearError(inputEl); const span = document.createElement('div'); span.className='error'; span.textContent = msg; inputEl.parentNode.appendChild(span); }
function clearError(inputEl){ if(!inputEl) return; const p = inputEl.parentNode.querySelector('.error'); if(p) p.remove(); }

function fvLumpSum(pv, r, n){ return pv * Math.pow(1 + r, n); }
function fvSeries(pmt, r, m){ // pmt monthly, r annual decimal, m months
  const rm = r/12; return pmt * ((Math.pow(1+rm, m) -1)/rm) * (1+rm);
}
function annuityPV(paymentAnnual, r, n){ // present value of n-year annuity
  if(r===0) return paymentAnnual * n; return paymentAnnual * (1 - Math.pow(1 + r, -n)) / r;
}
function solveMonthlyPayment(target, r, m){ // return monthly payment to reach target in m months at annual r
  const rm = r/12; if(rm===0) return target / m; return target * rm / (Math.pow(1+rm,m) - 1);
}

// LocalStorage helpers
const save = (k,v)=> localStorage.setItem(k, JSON.stringify(v));
const load = (k,def=null)=>{ const v=localStorage.getItem(k); return v?JSON.parse(v):def };

// Pension Calculator
let corpusChart, invVsInterestChart, withdrawalChart;
function initCharts(){
  const ctx1 = document.getElementById('corpusChart').getContext('2d');
  corpusChart = new Chart(ctx1, { type:'line', data:{labels:[],datasets:[{label:'Corpus',data:[],borderColor:'#0f6efd',fill:true,backgroundColor:'rgba(15,110,253,0.08)'}]}, options:{responsive:true}});

  const ctx2 = document.getElementById('invVsInterestChart').getContext('2d');
  invVsInterestChart = new Chart(ctx2, { type:'doughnut', data:{labels:['Invested','Interest'],datasets:[{data:[0,0],backgroundColor:['#0f6efd','#0b7a4d']}]});

  const ctx3 = document.getElementById('withdrawalChart').getContext('2d');
  withdrawalChart = new Chart(ctx3, { type:'line', data:{labels:[],datasets:[{label:'Balance',data:[],borderColor:'#0b7a4d',fill:true,backgroundColor:'rgba(11,122,77,0.06)'}]}});
}
function calculatePension(){
  console.log('calculatePension called');
  try {
    // Read inputs
    const currentAgeEl = document.getElementById('currentAge');
    const retirementAgeEl = document.getElementById('retirementAge');
    if(!currentAgeEl || !retirementAgeEl) {
      console.error('Pension inputs not found (elements missing)');
      return;
    }
    const currentAge = Number(currentAgeEl.value);
    const retirementAge = Number(retirementAgeEl.value);
    console.log('inputs:', {currentAge, retirementAge});
    const lifeExpectancy = Number(document.getElementById('lifeExpectancy').value);
    const currentExpense = Number(document.getElementById('currentExpense').value);
    const inflation = Number(document.getElementById('inflationRate').value)/100;
    const rBefore = Number(document.getElementById('returnBefore').value)/100;
    const rAfter = Number(document.getElementById('returnAfter').value)/100;
    const existing = Number(document.getElementById('existingSavings').value);
    const sip = Number(document.getElementById('monthlySIP').value);

    // simple validation
    if(!currentAge || !retirementAge){ showError(retirementAgeEl, 'Enter valid ages'); return }
    if(retirementAge<=currentAge){ showError(retirementAgeEl, 'Retirement age must be greater than current age'); return }

    const yearsToRetire = retirementAge - currentAge;
    const yearsOfRetirement = Math.max(1, lifeExpectancy - retirementAge);

    // Expense at retirement (monthly) adjusted for inflation
    const expenseAtRetirement = currentExpense * Math.pow(1 + inflation, yearsToRetire);

    // Required corpus using annuity PV formula (annual withdrawal)
    const annualWithdrawal = expenseAtRetirement * 12;
    const requiredCorpus = annuityPV(annualWithdrawal, rAfter, yearsOfRetirement);

    // Build-up: FV of existing + FV of SIP
    const fvExisting = fvLumpSum(existing, rBefore, yearsToRetire);
    const months = yearsToRetire * 12;
    const fvSip = fvSeries(sip, rBefore, months);
    const totalCorpus = fvExisting + fvSip;

    // Monthly pension possible from total corpus
    const annualPayout = (rAfter===0)? totalCorpus / yearsOfRetirement : totalCorpus * rAfter / (1 - Math.pow(1 + rAfter, -yearsOfRetirement));
    const monthlyPayout = annualPayout / 12;

    const shortfall = totalCorpus - requiredCorpus;

    // Update UI with animated counters
    animateValue(document.getElementById('requiredCorpus'), 0, Math.round(requiredCorpus));
    animateValue(document.getElementById('monthlyPension'), 0, Math.round(monthlyPayout));
    const shortEl = document.getElementById('shortfall');
    if(shortEl) {
      if(shortfall<0){ shortEl.style.color='var(--danger)'; animateValue(shortEl,0,Math.abs(Math.round(shortfall))); } 
      else { shortEl.style.color='var(--success)'; animateValue(shortEl,0,Math.round(shortfall)); }
    }

    // Chart: corpus growth by year
    if(corpusChart){
      const labels=[]; const balances=[]; let bal=existing; for(let y=1;y<=yearsToRetire;y++){ bal = bal*(1+rBefore) + sip*12; labels.push(retirementAge - yearsToRetire + y); balances.push(Math.round(bal)); }
      corpusChart.data.labels = labels; corpusChart.data.datasets[0].data = balances; corpusChart.update();
    }

    // Inv vs interest
    if(invVsInterestChart){
      const invested = existing + sip*months;
      const interest = Math.max(0, Math.round(totalCorpus - invested));
      invVsInterestChart.data.datasets[0].data = [Math.round(invested), interest]; invVsInterestChart.update();
    }

    // Withdrawal projection during retirement
    if(withdrawalChart){
      const wLabels=[]; const wBalances=[]; let bal2 = totalCorpus; for(let y=1;y<=yearsOfRetirement;y++){ bal2 = bal2*(1+rAfter) - annualWithdrawal; wLabels.push(retirementAge + y -1); wBalances.push(Math.max(0, Math.round(bal2))); }
      withdrawalChart.data.labels = wLabels; withdrawalChart.data.datasets[0].data = wBalances; withdrawalChart.update();
    }

    // Save snapshot in localStorage
    save('pension_last_input', {currentAge, retirementAge, lifeExpectancy, currentExpense, inflation, rBefore, rAfter, existing, sip});
    save('pension_last_result', {requiredCorpus:Math.round(requiredCorpus), monthlyPayout:Math.round(monthlyPayout), shortfall:Math.round(shortfall)});
  } catch(err){
    console.error('Error in calculatePension:', err);
    alert('Something went wrong while calculating. Please check your inputs.');
  }
}

// SWP Calculator
let swpChart;
function calculateSwp(){
  const corpus = Number(document.getElementById('swpCorpus').value);
  const withdrawal = Number(document.getElementById('swpWithdrawal').value);
  const r = Number(document.getElementById('swpReturn').value)/100;
  const years = Number(document.getElementById('swpDuration').value);
  const months = years*12;
  let bal = corpus; const labels=[], balances=[];
  for(let m=1;m<=months;m++){
    bal = bal*(1 + r/12) - withdrawal; labels.push(m); balances.push(Math.max(0,Math.round(bal)));
  }
  // show
  document.getElementById('swpRemaining').textContent = fmt(Math.max(0,Math.round(bal)));
  document.getElementById('swpLast').textContent = fmt(bal>=0?Math.round(bal):0);
  document.getElementById('swpStatus').textContent = bal>=0? 'Yes':'No';

  // Chart
  const ctx = document.getElementById('swpChart').getContext('2d');
  if(swpChart) swpChart.destroy();
  swpChart = new Chart(ctx, { type:'line', data:{labels:labels,datasets:[{label:'Balance',data:balances,borderColor:'#0f6efd',fill:true,backgroundColor:'rgba(15,110,253,0.06)'}]}});
  // expose balances for export
  window._swpBalances = balances;
}

// Inflation calculator
function calculateInflation(){
  const current = Number(document.getElementById('infCurrentExpense').value);
  const r = Number(document.getElementById('infRate').value)/100;
  const years = Number(document.getElementById('infYears').value);
  const future = current * Math.pow(1 + r, years);
  document.getElementById('futureExpense').textContent = fmt(Math.round(future));
  document.getElementById('inflationFactor').textContent = (Math.pow(1+r,years)).toFixed(2) + 'x';

  // table
  const tableDiv = document.getElementById('inflationTable'); tableDiv.innerHTML='';
  const table = document.createElement('table'); const thead = document.createElement('thead'); thead.innerHTML='<tr><th>Year</th><th>Monthly Expense</th></tr>'; table.appendChild(thead);
  const tbody = document.createElement('tbody'); for(let y=1;y<=years;y++){ const val = current * Math.pow(1+r,y); const tr=document.createElement('tr'); tr.innerHTML=`<td style="text-align:left">${y}</td><td>${fmt(Math.round(val))}</td>`; tbody.appendChild(tr);} table.appendChild(tbody); tableDiv.appendChild(table);
}

// Retirement Goal Planner: suggest SIP
function suggestSIP(){
  const target = Number(document.getElementById('goalCorpus').value);
  const years = Number(document.getElementById('goalYears').value);
  const r = Number(document.getElementById('goalReturn').value)/100;
  const months = years*12;
  const sip = Math.ceil(solveMonthlyPayment(target, r, months));
  document.getElementById('suggestedSip').textContent = fmt(sip);
}

// UI bindings
document.addEventListener('DOMContentLoaded', ()=>{
  console.log('DOM fully loaded');
  initCharts();
  // load previous inputs
  const last = load('pension_last_input'); if(last){ Object.keys(last).forEach(k=>{ const el=document.getElementById(k); if(el) el.value = last[k]; }); }

  const calcP = document.getElementById('calcPension');
  if(calcP){ calcP.addEventListener('click', calculatePension); console.log('attached pension calc listener'); }
  const resetP = document.getElementById('resetPension');
  if(resetP) resetP.addEventListener('click', ()=>{ const form = document.getElementById('pensionForm'); if(form) form.reset(); localStorage.removeItem('pension_last_input'); });
  const saveP = document.getElementById('savePension');
  if(saveP) saveP.addEventListener('click', ()=>{ alert('Inputs saved locally.'); });
  const downloadP = document.getElementById('downloadPension');
  if(downloadP) downloadP.addEventListener('click', ()=>{
    const el = document.getElementById('pensionResults'); if(el) html2pdf().set({ margin:10, filename:'pension-results.pdf' }).from(el).save();
  });

  const calcS = document.getElementById('calcSwp');
  if(calcS) calcS.addEventListener('click', calculateSwp);
  const resetS = document.getElementById('resetSwp');
  if(resetS) resetS.addEventListener('click', ()=>{ const form=document.getElementById('swpForm'); if(form) form.reset(); if(swpChart) swpChart.destroy(); });

  const calcI = document.getElementById('calcInflation');
  if(calcI) calcI.addEventListener('click', calculateInflation);
  const resetI = document.getElementById('resetInflation');
  if(resetI) resetI.addEventListener('click', ()=>{ const form=document.getElementById('inflationForm'); if(form) form.reset(); const table=document.getElementById('inflationTable'); if(table) table.innerHTML=''; });

  const calcG = document.getElementById('calcGoal');
  if(calcG) calcG.addEventListener('click', suggestSIP);

  // Theme toggle (persisted)
  const themeBtn = document.getElementById('themeToggle');
  if(themeBtn){
    const savedTheme = load('theme_pref'); if(savedTheme === 'dark') { document.body.classList.add('dark'); themeBtn.textContent = '☀️ Light'; }
    themeBtn.addEventListener('click', ()=>{
      const isDark = document.body.classList.toggle('dark'); themeBtn.textContent = isDark? '☀️ Light':'🌙 Dark'; save('theme_pref', isDark? 'dark':'light');
    });
  }

  // Smooth scroll for nav
  document.querySelectorAll('.nav-links a').forEach(a=> a.addEventListener('click', (e)=>{ const href = a.getAttribute('href'); if(href.startsWith('#')){ e.preventDefault(); const id=href.slice(1); document.getElementById(id).scrollIntoView({behavior:'smooth'}); } }));

  // Login button (placeholder for future Firebase/PHP integration)
  const loginBtn = document.getElementById('loginBtn');
  if(loginBtn){
    loginBtn.addEventListener('click', ()=>{
      alert('Login functionality will be integrated with Firebase/PHP soon.');
      // TODO: Add Firebase or PHP login integration here
    });
  }

  // Mobile nav toggle (keyboard accessible)
  const mobileBtn = document.getElementById('mobileMenuBtn');
  const navbar = document.querySelector('.navbar');
  if(mobileBtn && navbar){
    mobileBtn.setAttribute('aria-expanded', 'false');
    mobileBtn.addEventListener('click', ()=>{ const open = navbar.classList.toggle('nav-open'); mobileBtn.setAttribute('aria-expanded', open); });
    mobileBtn.addEventListener('keydown', (e)=>{ if(e.key==='Enter' || e.key===' ') { e.preventDefault(); mobileBtn.click(); } });
    // close menu when a nav link is clicked
    document.querySelectorAll('.nav-links a').forEach(a=> a.addEventListener('click', ()=>{ if(navbar.classList.contains('nav-open')) { navbar.classList.remove('nav-open'); mobileBtn.setAttribute('aria-expanded','false'); } }));
  }

  // Auto-save inputs for all number inputs in forms
  document.querySelectorAll('form.card input[type=number]').forEach(inp=>{
    const key = inp.id ? `auto_${inp.id}` : null;
    if(!key) return;
    // restore
    const saved = load(key); if(saved !== null) inp.value = saved;
    // save on change
    inp.addEventListener('input', ()=>{ if(inp.value<0) inp.value = 0; save(key, inp.value); clearError(inp); });
  });

  // Small input validation: prevent negative numbers (fallback)
  document.querySelectorAll('input[type=number]').forEach(inp=>inp.addEventListener('input', ()=>{ if(inp.value<0) inp.value = 0;}));

  // Copy pension results
  const copyBtn = document.getElementById('copyPension'); if(copyBtn){ copyBtn.addEventListener('click', ()=>{
    const req = load('pension_last_result'); if(!req){ alert('Please calculate first'); return }
    const txt = `Required Corpus: ${fmt(req.requiredCorpus)}\nMonthly Pension: ${fmt(req.monthlyPayout)}\nShortfall/Surplus: ${fmt(req.shortfall)}`;
    navigator.clipboard.writeText(txt).then(()=>{ alert('Results copied to clipboard'); }).catch(()=>{ alert('Copy failed'); });
  }); }

  // Export SWP CSV
  const exportBtn = document.getElementById('exportSwp'); if(exportBtn){ exportBtn.addEventListener('click', ()=>{
    const data = window._swpBalances || null; if(!data){ alert('Run SWP calculation first to generate data'); return }
    // build CSV
    let csv = 'Month,Balance\n'; data.forEach((row,idx)=> csv += `${idx+1},${row}\n`);
    const blob = new Blob([csv], {type: 'text/csv'}); const url = URL.createObjectURL(blob);
    const a = document.createElement('a'); a.href = url; a.download = 'swp-balances.csv'; document.body.appendChild(a); a.click(); a.remove(); URL.revokeObjectURL(url);
  }); }

});

// Expose some functions for debugging/testing
window._pension = {calculatePension, calculateInflation, calculateSwp, suggestSIP};
