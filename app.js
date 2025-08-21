// Bulk & Cut Planner JS
(function(){
  const $ = s => document.querySelector(s);
  const $$ = s => Array.from(document.querySelectorAll(s));

  // --- Calculation helpers ---
  function bmrMifflin({sex, weight, height, age}){
    // kg, cm, years
    // Mifflin-St Jeor
    const s = sex === 'male' ? 5 : -161;
    return (10*weight) + (6.25*height) - (5*age) + s;
  }

  function round(n){ return Math.round(n); }
  function clamp(n,min,max){ return Math.min(Math.max(n,min),max); }

  function compute(){
    const goal = $$('input[name=goal]').find(i=>i.checked)?.value || 'bulk';
    const sex = $('#sex').value;
    const age = clamp(parseInt($('#age').value||'0',10),10,100);
    const height = clamp(parseFloat($('#height_cm').value||'0'),100,250);
    const weight = clamp(parseFloat($('#weight_kg').value||'0'),30,250);
    const activity = parseFloat($('#activity').value||'1.375');
    const proteinPerKg = parseFloat($('#proteinScheme').value||'1.8');

    const bmr = bmrMifflin({sex,weight,height,age});
    const tdee = bmr * activity;

    let adj = 0;
    if(goal === 'bulk') adj = 0.10; // +10%
    if(goal === 'cut') adj = -0.20; // -20%
    const calories = round(tdee * (1 + adj));

    const proteinG = round(weight * proteinPerKg);
    const fatCals = Math.max(0.20, Math.min(0.35, 0.25)) * calories; // 25% default
    const fatG = round(fatCals / 9);
    const remainingCals = Math.max(0, calories - (proteinG*4 + fatG*9));
    const carbsG = round(remainingCals / 4);

    return {goal, sex, age, height, weight, activity, bmr:round(bmr), tdee:round(tdee), calories, proteinG, fatG, carbsG};
  }

  function renderResults(r){
    const el = $('#results');
    if(!r){ el.innerHTML = '<p class="muted">Fill in your stats and hit Calculate.</p>'; return; }
    el.innerHTML = `
      <div class="grid-3">
        <div><span class="badge">Calories</span><div><strong>${r.calories}</strong> kcal/day (${r.goal})</div></div>
        <div><span class="badge">Macros</span><div><strong>${r.proteinG}g</strong> protein • <strong>${r.fatG}g</strong> fat • <strong>${r.carbsG}g</strong> carbs</div></div>
        <div><span class="badge">TDEE</span><div>BMR <strong>${r.bmr}</strong> → TDEE <strong>${r.tdee}</strong></div></div>
      </div>
    `;
    localStorage.setItem('planner_results', JSON.stringify(r));
  }

  // --- Food database (per 100g unless noted) ---
  const FOODS = [
    {name:'Chicken breast (cooked)', g:100, kcal:165, p:31, c:0, f:3.6},
    {name:'Lean ground beef 90/10', g:100, kcal:176, p:26, c:0, f:8},
    {name:'Eggs (1 large = 50g)', g:50, kcal:72, p:6, c:0.4, f:5},
    {name:'Greek yogurt 0%', g:170, kcal:100, p:17, c:6, f:0},
    {name:'Oats (dry)', g:40, kcal:154, p:5, c:27, f:3},
    {name:'Rice (cooked)', g:150, kcal:195, p:4, c:42, f:0.4},
    {name:'Pasta (cooked)', g:140, kcal:220, p:8, c:43, f:1.3},
    {name:'Potato (baked)', g:173, kcal:161, p:4.3, c:36, f:0.2},
    {name:'Olive oil (1 tbsp=14g)', g:14, kcal:119, p:0, c:0, f:13.5},
    {name:'Almonds', g:28, kcal:164, p:6, c:6, f:14},
    {name:'Banana (medium=118g)', g:118, kcal:105, p:1.3, c:27, f:0.4},
    {name:'Apple (medium=182g)', g:182, kcal:95, p:0.5, c:25, f:0.3},
    {name:'Broccoli', g:100, kcal:35, p:2.4, c:7.2, f:0.2},
    {name:'Peanut butter (2 tbsp=32g)', g:32, kcal:188, p:8, c:6, f:16},
    {name:'Whey protein (1 scoop=30g)', g:30, kcal:120, p:24, c:3, f:1.5},
  ];

  function initFoodList(){
    const list = $('#foodList');
    list.innerHTML = '';
    FOODS.forEach((f,i)=>{
      const card = document.createElement('div');
      card.className = 'food-card';
      card.innerHTML = `
        <div class="food-info">
          <strong>${f.name}</strong>
          <span class="food-macros">${f.kcal} kcal • P ${f.p} • C ${f.c} • F ${f.f} (per ${f.g}g)</span>
        </div>
        <button data-add="${i}">Add</button>
      `;
      list.appendChild(card);
    });
    list.addEventListener('click', e=>{
      const idx = e.target?.dataset?.add;
      if(idx==null) return;
      addDayItem(parseInt(idx,10));
    });
  }

  // --- Day builder ---
  let dayItems = JSON.parse(localStorage.getItem('planner_day')||'[]');
  function addDayItem(idx){
    dayItems.push({idx, qty:1});
    saveDay(); renderDay();
  }
  function removeDayItem(i){
    dayItems.splice(i,1);
    saveDay(); renderDay();
  }
  function saveDay(){ localStorage.setItem('planner_day', JSON.stringify(dayItems)); }

  function renderDay(){
    const wrap = $('#dayItems');
    wrap.innerHTML = '';
    let totals = {kcal:0,p:0,c:0,f:0};
    dayItems.forEach((it,i)=>{
      const f = FOODS[it.idx];
      const kcal = f.kcal*it.qty;
      const p = f.p*it.qty, c = f.c*it.qty, g = f.f*it.qty;
      totals.kcal += kcal; totals.p += p; totals.c += c; totals.f += g;
      const row = document.createElement('div');
      row.className = 'item-row';
      row.innerHTML = `
        <span>${f.name}</span>
        <input type="number" min="0" step="0.25" value="${it.qty}" data-qty="${i}">
        <span>${Math.round(kcal)}</span>
        <span>${Math.round(p)}g</span>
        <span>${Math.round(c)}g</span>
        <span>${Math.round(g)}g</span>
        <button class="remove" data-remove="${i}">×</button>
      `;
      wrap.appendChild(row);
    });
    $('#dayTotals').innerHTML = `<strong>Totals:</strong> ${Math.round(totals.kcal)} kcal • P ${Math.round(totals.p)} • C ${Math.round(totals.c)} • F ${Math.round(totals.f)}`;
  }

  $('#dayItems')?.addEventListener('input', e=>{
    const i = e.target?.dataset?.qty;
    if(i==null) return;
    const v = Math.max(0, parseFloat(e.target.value||'1'));
    dayItems[i].qty = v;
    saveDay(); renderDay();
  });
  $('#dayItems')?.addEventListener('click', e=>{
    const i = e.target?.dataset?.remove;
    if(i==null) return;
    removeDayItem(parseInt(i,10));
  });
  $('#clearDay')?.addEventListener('click', ()=>{
    dayItems = [];
    saveDay(); renderDay();
  });

  // --- Progress log ---
  let logs = JSON.parse(localStorage.getItem('planner_logs')||'[]');
  function saveLogs(){ localStorage.setItem('planner_logs', JSON.stringify(logs)); }
  function renderLogs(){
    const wrap = $('#logTableWrap');
    if(!logs.length){ wrap.innerHTML = '<p class="muted">No entries yet.</p>'; return; }
    const rows = logs.map(l=>`<tr><td>${l.date}</td><td>${l.weight}</td></tr>`).join('');
    wrap.innerHTML = `<table><thead><tr><th>Date</th><th>Bodyweight (kg)</th></tr></thead><tbody>${rows}</tbody></table>`;
  }

  $('#addLog')?.addEventListener('click', ()=>{
    const d = $('#logDate').value || new Date().toISOString().slice(0,10);
    const w = parseFloat($('#logWeight').value||'0');
    if(!w || w<20) return alert('Enter a valid weight.');
    logs.push({date:d, weight:w});
    logs.sort((a,b)=>a.date.localeCompare(b.date));
    saveLogs(); renderLogs();
  });
  $('#clearLogs')?.addEventListener('click', ()=>{
    if(!confirm('Clear all logs?')) return;
    logs = []; saveLogs(); renderLogs();
  });
  $('#exportLogs')?.addEventListener('click', ()=>{
    const header = 'date,weight\n';
    const body = logs.map(l=>`${l.date},${l.weight}`).join('\n');
    const blob = new Blob([header+body], {type:'text/csv'});
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url; a.download = 'progress_logs.csv'; a.click();
    URL.revokeObjectURL(url);
  });

  // --- Buttons ---
  $('#calcBtn')?.addEventListener('click', ()=>renderResults(compute()));
  $('#resetBtn')?.addEventListener('click', ()=>{
    localStorage.removeItem('planner_results');
    renderResults(null);
  });

  // --- Restore ---
  initFoodList();
  renderDay();
  renderLogs();
  const saved = localStorage.getItem('planner_results');
  renderResults(saved ? JSON.parse(saved) : null);
})();