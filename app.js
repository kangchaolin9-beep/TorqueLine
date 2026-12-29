(() => {
  'use strict';
  const T=Torsion,D=TorqueDraw,$=id=>document.getElementById(id);
  const f=D.fmt,cases=[...document.querySelectorAll('[data-case]')];
  const keys=Object.keys(T.limits);
  const rowInputs=(i,k)=>$('s'+i+k);
  let r,idx=0,last=null,valid=false;
  function editor(rows){
    const body=rows.map((s,i)=>{
      const numeric=keys.map(k=>{
        const [min,max]=T.limits[k];
        return `<td><input id="s${i}${k}" type="number" min="${min}" max="${max}" step="any" aria-label="S${i+1} ${k}" value="${s[k]}" required></td>`;
      }).join('');
      return `<tr id="row${i}"><td><button type="button" id="choose${i}" data-pick="${i}">S${i+1}</button></td>
        ${numeric}<td id="torque${i}"></td><td id="stress${i}"></td><td id="change${i}"></td>
        <td id="end${i}"></td><td><button type="button" data-drop="${i}" aria-label="删除 S${i+1}" ${rows.length===1?'disabled':''}>删除</button></td></tr>`;
    });
    $('editor').innerHTML=`<table aria-label="分段参数"><thead><tr><th>轴段</th><th>L / mm</th><th>D / mm</th>
      <th>d / mm</th><th>G / GPa</th><th>M / N·m</th><th>内扭矩 / N·m</th><th>外缘 τ / MPa</th>
      <th>段扭角 / °</th><th>右端角 / °</th><th></th></tr></thead><tbody>${body.join('')}</tbody></table>`;
    $('add').disabled=rows.length>=6;
  }
  function read(){
    const segments=[...$('editor').querySelectorAll('tbody tr')].map((row,i)=>
      Object.fromEntries(keys.map(k=>[k,rowInputs(i,k).valueAsNumber])));
    return {segments,support:$('support').value,spring:$('spring').valueAsNumber};
  }
  function stats(){
    const items=[['左端反扭矩 / N·m',f(r.left)],['右端反扭矩 / N·m',f(r.right)],
      ['最大 |τ| / MPa',f(r.maxStress)],['最大 |φ| / °',f(T.degrees*r.maxAngle,4)],['右端转角 / °',f(T.degrees*r.endAngle,4)]];
    $('stats').innerHTML=items.map(([label,v])=>`<div><span>${label}</span><b>${v}</b></div>`).join('');
    const err=Math.abs(r.residual.energy);
    const notes=[`轴储能 ${f(r.energy,5)} J`,`弹簧储能 ${f(r.springEnergy,5)} J`,
      `功与储能之差 ${err.toExponential(1)} J`,`最大 |φ| 位于 x = ${f(r.nodes[r.peakNode].x,1)} mm`];
    const high=r.segments.some(s=>Math.abs(s.strain)>.01);
    if(high)notes.push('局部名义剪应变超过 1%，请复查线弹性小变形假设。');
    $('feedback').innerHTML=notes.map(s=>'<span>'+s+'</span>').join('');
    $('feedback').classList.toggle('warn',high);
  }
  function compare(){
    $('caseTitle').textContent='S'+(idx+1)+' · 等面积空心轴对比';
    const s=r.segments[idx];
    $('explanation').textContent=`当前截面积 ${f(s.area,1)} mm²，极惯性矩 ${f(s.J,1)} mm⁴，单位长度扭角 ${f(s.rate,4)} °/m。点击“替换”应用一组尺寸。`;
    const items=T.sweep(r,idx).map(v=>`<tr class="${Math.abs(s.d/s.D-v.ratio)<1e-7?'active':''}">
      <td>${v.ratio.toFixed(2)}</td><td>${f(v.D)}</td><td>${f(v.d)}</td><td>${f(v.torque)}</td>
      <td>${f(v.stress)}</td><td>${f(v.maxStress)}</td><td>S${v.critical}</td><td>${f(v.maxAngle,4)}</td>
      <td><button data-ratio="${v.ratio}" aria-label="替换为内外径比 ${v.ratio}">替换</button></td></tr>`);
    $('options').innerHTML=items.length?`<table aria-label="截面替换对比"><thead><tr>
      <th>d / D</th><th>D / mm</th><th>d / mm</th><th>该段 T / N·m</th>
      <th>该段 |τ| / MPa</th><th>全轴最大 |τ| / MPa</th><th>应力峰值段</th><th>最大 |φ| / °</th>
      <th></th></tr></thead><tbody>${items.join('')}</tbody></table>`:'<p>候选直径超出范围，请调整原截面尺寸。</p>';
  }
  function cut(){
    if(valid)$('section').innerHTML=D.cross(r,idx,$('radius').valueAsNumber/100);
  }
  function select(i){
    if(!valid)return;
    idx=i;
    $('shaft').innerHTML=D.shaft(r,idx);
    cut();
    for(const [i,s] of r.segments.entries()){
      $('row'+i).classList.toggle('active',i===idx);
      $('choose'+i).setAttribute('aria-pressed',i===idx);
      $('torque'+i).textContent=f(s.T);$('stress'+i).textContent=f(s.tau);
      $('change'+i).textContent=f(s.delta*T.degrees,4);$('end'+i).textContent=f(s.phi*T.degrees,4);
    }
    compare();
  }
  function clearUndo(){last=null;$('undo').disabled=true}
  function compute(){
    $('springLabel').hidden=$('spring').disabled=$('support').value!=='spring';
    cases.forEach(b=>b.setAttribute('aria-pressed','false'));
    try{
      if(!$('editor').checkValidity()||!$('spring').checkValidity())
        throw new RangeError('请检查标红字段的范围及空值');
      r=T.solve(read());
      if(idx>=r.segments.length)idx=r.segments.length-1;
      valid=true;
      $('error').hidden=true;
      stats();select(idx);
    }catch(e){
      valid=false;
      $('error').textContent=e.message+'。图表保留上次有效结果，修正后可导出。';
      $('error').hidden=false;
      $('options').replaceChildren();$('feedback').replaceChildren();
      $('explanation').textContent='输入有误，已暂停截面对比。';
      for(const td of $('editor').querySelectorAll('td[id]'))td.textContent='—';
    }
    for(const id of ['images','stats'])$(id).classList.toggle('stale',!valid);
    for(const id of ['svg','csv','radius','max'])$(id).disabled=!valid;
  }
  function load(p,i){
    idx=i;$('support').value=p.support;$('spring').value=p.spring;
    editor(p.segments);compute();
  }
  function preset(key){
    clearUndo();
    const p=T.presets[key];$('radius').value=100;
    load(p,T.solve(p).critical);
    cases.find(b=>b.dataset.case===key).setAttribute('aria-pressed','true');
  }
  $('editor').onsubmit=e=>e.preventDefault();
  $('editor').oninput=e=>{
    clearUndo();
    const current=e.target.closest('tbody tr');
    if(current)idx=current.sectionRowIndex;
    compute();
  };
  $('support').onchange=$('spring').oninput=()=>{clearUndo();compute()};
  for(const b of cases)b.onclick=()=>preset(b.dataset.case);
  $('reset').onclick=()=>preset('line');
  $('max').onclick=()=>{select(r.critical);$('radius').value=100;cut()};
  $('radius').oninput=cut;
  $('shaft').onclick=$('editor').onclick=e=>{
    const {pick,drop}=e.target.dataset;
    if(pick!==undefined)select(+pick);
    if(drop!==undefined){
      const m=read();
      if(m.segments.length<=1)return;
      clearUndo();m.segments.splice(+drop,1);
      idx=Math.max(0,idx-(+drop<=idx?1:0));editor(m.segments);compute();
    }
  };
  $('add').onclick=()=>{
    const rows=read().segments;
    if(rows.length>=6)return;
    clearUndo();
    rows.push({L:250,D:32,d:0,G:80,M:50});idx=rows.length-1;
    editor(rows);compute();
  };
  $('options').onclick=e=>{
    if(!valid||!e.target.dataset.ratio)return;
    last={model:T.plain(r),index:idx};
    const next=T.reshape(r,idx,+e.target.dataset.ratio);
    for(const key of ['D','d'])next.segments[idx][key]=+next.segments[idx][key].toPrecision(12);
    load(next,idx);$('undo').disabled=false;
  };
  $('undo').onclick=()=>{if(last)load(last.model,last.index);clearUndo()};
  function save(name,type,txt){
    const link=document.createElement('a');link.download=name;
    link.href=URL.createObjectURL(new Blob([txt],{type}));link.click();
    setTimeout(()=>URL.revokeObjectURL(link.href),1100);
  }
  $('csv').onclick=()=>save('TorqueLine.csv','text/csv;charset=utf-8','\ufeff'+T.csv(r));
  $('svg').onclick=()=>save('TorqueLine.svg','image/svg+xml',D.sheet(r,idx,$('radius').valueAsNumber/100));
  preset('line');
})();
