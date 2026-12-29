'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const T=require('./torsion'),Draw=require('./diagram');
const fs=require('node:fs'),path=require('node:path');
const near=(a,b,tol=1e-8)=>assert.ok(Math.abs(a-b)<=tol*Math.max(1,Math.abs(b)),`${a} vs ${b}`);
const single={L:500,D:40,d:0,G:80,M:240};
function shaft(segments=[single],support='free',spring=12000){
  return T.solve({segments,support,spring});
}

test('solid shaft matches closed formulas in SI units',()=>{
  const r=shaft(),s=r.segments[0];
  near(r.left,-240);near(r.right,0);
  near(r.maxStress,16*240/(Math.PI*.04**3)/1e6);
  near(r.maxAngle,32*240*.5/(Math.PI*80e9*.04**4));
  near(s.energy,240*r.endAngle/2);
  near(T.stress(s,0),0);near(T.stress(s,10),s.tau/2);
});
test('a tube carries shear only in the annular material',()=>{
  const r=shaft([{...single,d:20}]),s=r.segments[0];
  near(s.J,Math.PI*(20**4-10**4)/2);
  near(T.stress(s,10),s.tau*.5);
  near(s.inner,T.stress(s,10));near(T.stress(s,20),s.tau);
  for(const x of [-1,0,9.99,20.01,Infinity])assert.throws(()=>T.stress(s,x),RangeError);
});
test('equal geometry with different G shares the central couple by stiffness',()=>{
  const r=T.solve(T.presets.bridge);
  near(r.left,-160);near(r.right,-80);
  near(r.endAngle,0);near(r.segments[0].delta,-r.segments[1].delta);
  near(r.maxAngle,r.nodes[1].phi);
  near(r.segments[0].T-r.segments[1].T,240);
});
test('an applied torque at a fully restrained end is reacted locally',()=>{
  const r=shaft([single],'fixed');
  near(r.left,0);near(r.right,-240);near(r.maxStress,0);
  near(r.maxAngle,0);near(r.energy,0);
});
test('an end spring and shaft form a parallel pair of torsional springs',()=>{
  const K=20000,r=shaft([single],'spring',K);
  const k=r.segments[0].stiffness;
  near(r.endAngle,single.M/(K+k));
  near(r.right,-K*r.endAngle);near(r.left,-k*r.endAngle);
  near(r.springEnergy,.5*K*r.endAngle**2);
});
test('a pure restraint load is exactly local even at non-binary compliance',()=>{
  const end={L:237,D:39,d:25,G:41,M:511};
  for(const rows of [[end],[{...single,M:0},end]]){
    const r=shaft(rows,'fixed');
    assert.equal(r.right,-511);
    for(const s of r.segments)assert.ok(s.T===0&&s.tau===0&&s.phi===0);
    assert.equal(r.maxAngle,0);assert.equal(r.maxStress,0);
  }
});
test('signed multi-station torques and work balance',()=>{
  for(const [key,m] of Object.entries(T.presets)){
    const r=T.solve(m);
    near(r.applied+r.left+r.right,0);
    near(r.energy+r.springEnergy,r.work);
    for(const v of Object.values(r.residual))near(v,0);
    for(const [i,s] of r.segments.entries()){
      near(s.T-(r.segments[i+1]?.T??r.right),s.M);
      near(s.phi0,r.nodes[i].phi);near(s.phi,r.nodes[i+1].phi);
    }
    if(key==='spring'){
      assert.equal(r.peakNode,2);assert.ok(r.maxAngle>Math.abs(r.endAngle));
    }
  }
});
test('equal-area variants redistribute load and conserve volume',()=>{
  const r=T.solve(T.presets.bridge),rows=T.sweep(r,0);
  assert.equal(rows.length,9);
  for(const v of rows)near(v.volume,r.volume,1e-12);
  const row=rows.find(s=>s.ratio===.8);
  near(row.D,60);near(row.d,48);
  near(row.torque,216.263736264);near(row.stress,8.636816882);
  assert.ok(row.torque>160&&row.maxStress<r.maxStress);
  const s=T.solve(T.presets.line);
  assert.equal(T.sweep(s,2).find(v=>v.ratio===.8).critical,1);
});
test('zero torque and load reversal',()=>{
  const r=shaft([{...single,M:0}]);
  near(r.energy,0);near(r.endAngle,0);
  assert.ok(!/Infinity|NaN/.test(Draw.sheet(r)));
  const p=T.presets.spring,u=T.solve(p);
  const v=T.solve({...p,segments:p.segments.map(s=>({...s,M:-s.M}))});
  near(u.energy,v.energy);near(u.left,-v.left);near(u.right,-v.right);
  near(u.endAngle,-v.endAngle);near(u.maxStress,v.maxStress);
});
test('invalid geometry, support and out-of-material requests',()=>{
  for(const fn of [()=>shaft([]),()=>shaft(Array(7).fill(single)),
    ()=>shaft([single],'spring',0),()=>shaft([single],'bad'),
    ()=>shaft([{...single,G:0}]),()=>shaft([{...single,d:40}]),
    ()=>shaft([{...single,d:-1}]),()=>shaft([{...single,L:Infinity}]),
    ()=>T.reshape(shaft(),0,1)])assert.throws(fn,RangeError);
});

// Reference method: assemble GJ/L stiffness in metre, pascal and newton units.
// It does not use the closed-form reaction or any section routines in torsion.js.
function independent(model){
  const n=model.segments.length;
  const A=Array.from({length:n+1},()=>Array(n+1).fill(0));
  const forces=[0,...model.segments.map(s=>s.M)];
  const k=model.segments.map(s=>{
    const ro=s.D/2000,ri=s.d/2000;
    return s.G*1e9*Math.PI*(ro**4-ri**4)/(2*s.L/1000);
  });
  for(let i=0;i<n;i++){
    A[i][i]+=k[i];A[i+1][i+1]+=k[i];
    A[i][i+1]-=k[i];A[i+1][i]-=k[i];
  }
  if(model.support==='spring')A[n][n]+=model.spring;
  const last=model.support==='fixed'?n-1:n;
  // Eliminate the interior rows then back-substitute. Positive GJ makes
  // the constrained tridiagonal matrix positive definite.
  for(let i=2;i<=last;i++){
    const f=A[i][i-1]/A[i-1][i-1];
    A[i][i]-=f*A[i-1][i];forces[i]-=f*forces[i-1];
  }
  const angles=Array(n+1).fill(0);
  for(let i=last;i>=1;i--)angles[i]=(forces[i]-(i<last?A[i][i+1]*angles[i+1]:0))/A[i][i];
  const internal=k.map((c,i)=>c*(angles[i+1]-angles[i]));
  return {angles,internal};
}
test('independent global stiffness solution for 180 stepped shafts',()=>{
  let seed=6831;
  const random=()=>{seed=(seed*16807)%2147483647;return seed/2147483647};
  for(const support of ['free','fixed','spring'])for(let i=0;i<60;i++){
    const segments=Array.from({length:1+i%6},()=>{
      const D=23+37*random();
      return {L:140+430*random(),D,d:D*.8*random(),G:24+62*random(),M:500*random()-250};
    });
    const m={segments,support,spring:100+50000*random()};
    const r=T.solve(m),a=independent(m);
    for(const [j,s] of r.segments.entries()){
      near(s.T,a.internal[j]);near(s.phi,a.angles[j+1],1e-10);
    }
    near(r.left,-a.internal[0]);near(r.right,a.internal.at(-1)-segments.at(-1).M);
    near(r.work,r.energy+r.springEnergy);
  }
});
test('analysis accepts its own editable input without copying results',()=>{
  const r=T.solve(T.presets.line),plain=T.plain(r);
  assert.deepEqual(T.solve(plain),r);
  plain.segments[0].M=-5;assert.equal(r.segments[0].M,90);
});
test('example files reproduce the solved model',()=>{
  const read=f=>fs.readFileSync(path.join(__dirname,f),'utf8').trim().replace(/\r/g,'');
  const r=T.solve(T.presets.line);
  assert.equal(read('segments.csv'),T.csv(r).replace(/\r/g,''));
  assert.equal(read('shaft.svg'),Draw.sheet(r));
  const values=read('equal-area.csv').split('\n').slice(1);
  const ref=T.sweep(T.solve(T.presets.bridge),0);
  assert.equal(values.length,ref.length);
  for(const [i,row] of values.entries()){
    const columns=row.split(',').map(Number);
    near(columns[4],ref[i].torque);near(columns[7],ref[i].maxAngle);
  }
});
