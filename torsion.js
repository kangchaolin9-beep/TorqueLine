/* Torsion of stepped circular shafts. Geometry in mm, shear modulus in GPa,
   applied torque in N m. Positive = right hand about the left-to-right axis.
   Each segment carries one applied couple at its RIGHT node. */
(function(root){
  'use strict';
  const degrees=180/Math.PI;
  const presets={
    line:{support:'free',spring:15000,segments:[
      {L:320,D:42,d:18,G:80,M:90},
      {L:450,D:36,d:16,G:80,M:-40},
      {L:280,D:30,d:0,G:80,M:160}
    ]},
    bridge:{support:'fixed',spring:15000,segments:[
      {L:400,D:36,d:0,G:80,M:240},
      {L:400,D:36,d:0,G:40,M:0}
    ]},
    spring:{support:'spring',spring:9000,segments:[
      {L:280,D:37,d:17,G:80,M:125},
      {L:420,D:30,d:12,G:27,M:-190},
      {L:220,D:33,d:12,G:80,M:30},
      {L:170,D:28,d:0,G:80,M:95}
    ]}
  };
  const labels={free:'右端自由',fixed:'两端固定',spring:'右端弹簧'};
  const limits={L:[1,5000],D:[2,500],d:[0,499.9],G:[.5,300],M:[-50000,50000]};
  const range=(x,a,b)=>Number.isFinite(x)&&x>=a&&x<=b;
  function properties(s,i=0){
    const {L,D,d,G,M}=s;
    for(const [k,[lo,hi]] of Object.entries(limits))if(!range(s[k],lo,hi))
      throw new RangeError(`第 ${i+1} 段的 ${k} 需在 ${lo}～${hi} 之间`);
    if(D-d<.1-1e-9)throw new RangeError(`第 ${i+1} 段需满足外径至少比内径大 0.1 mm`);
    const area=Math.PI*(D**2-d**2)/4;
    const J=Math.PI*(D**4-d**4)/32;
    const compliance=L/(G*J); // N m to N mm and GPa to MPa both bring a factor of 1000
    return {L,D,d,G,M,J,area,compliance,stiffness:1/compliance};
  }
  function solve(model){
    if(!model||!Array.isArray(model.segments)||model.segments.length<1||model.segments.length>6)
      throw new RangeError('模型需要 1 到 6 段圆轴');
    const {support}=model;
    if(typeof support!=='string'||!Object.hasOwn(labels,support))throw new RangeError('右端支承类型无效');
    if(support==='spring'&&!range(model.spring,1,1e8))throw new RangeError('弹簧刚度应在 1～10⁸ N·m/rad 之间');
    const spring=range(model.spring,1,1e8)?model.spring:15000;
    if(model.segments.some(s=>!s||typeof s!=='object'))throw new RangeError('轴段参数无效');
    const segments=model.segments.map(properties);
    // Suffix sums Q describe the free-right-end solution.
    let Q=0,C=0,phiFree=0;
    for(let i=segments.length-1;i>=0;i--){
      const s=segments[i];
      Q+=s.M;s.Q=Q;
      C+=s.compliance;phiFree+=Q*s.compliance;
    }
    // For a restrained shaft, evaluate Q_i + B in difference form.
    // Directly summing two almost opposite torques can turn a pure support
    // load into a tiny false torque which would fill an auto-scaled graph.
    const extra=support==='spring'?1/spring:0;
    for(const s of segments){
      const weighted=segments.reduce((sum,u)=>sum+(s.Q-u.Q)*u.compliance,0);
      s.T=support==='free'?s.Q:(weighted+s.Q*extra)/(C+extra);
    }
    const end=segments[segments.length-1];
    const right=support==='free'?0:support==='fixed'?end.T-end.M:-phiFree/(C+extra);
    const left=-segments[0].T;
    let phi=0,x=0,volume=0,energy=0,work=0;
    let critical=0,peakNode=0;
    const nodes=[{x,phi,applied:0}];
    for(const [i,s] of segments.entries()){
      const T=s.T;
      const delta=T*s.compliance;
      const tau=1000*T*(s.D/2)/s.J;
      const inner=1000*T*(s.d/2)/s.J;
      const u=.5*T*delta;
      const start=x,phi0=phi;
      phi+=delta;x+=s.L;
      energy+=u;work+=.5*s.M*phi;volume+=s.area*s.L;
      Object.assign(s,{T,delta,tau,inner,energy:u,start,end:x,phi0,phi,
        strain:tau/(s.G*1000),rate:delta*degrees*1000/s.L});
      nodes.push({x,phi,applied:s.M});
      if(Math.abs(tau)>Math.abs(segments[critical].tau))critical=i;
      if(Math.abs(phi)>Math.abs(nodes[peakNode].phi))peakNode=i+1;
    }
    const springEnergy=support==='spring' ? .5*right**2/spring : 0;
    const closure=support==='free'?0:phi+(support==='spring'?right/spring:0);
    const residual={torque:left+right+Q,angle:closure,energy:energy+springEnergy-work};
    return {segments,nodes,support,spring,left,right,applied:Q,length:x,volume,critical,peakNode,
      maxStress:Math.abs(segments[critical].tau),maxAngle:Math.abs(nodes[peakNode].phi),
      endAngle:phi,phiFree,compliance:C,energy,springEnergy,work,residual};
  }
  // Return a tangential stress on actual material only.
  function stress(s,radius){
    if(!range(radius,s.d/2,s.D/2))throw new RangeError('所选半径不在截面材料内');
    return 1000*s.T*radius/s.J;
  }
  function plain(solution){
    const segments=solution.segments.map(({L,D,d,G,M})=>({L,D,d,G,M}));
    return {support:solution.support,spring:solution.spring,segments};
  }
  function reshape(solution,index,ratio){
    const model=plain(solution);
    const s=model.segments[index];
    if(!s||!range(ratio,0,.95))throw new RangeError('请选择轴段和合适的内外径比');
    const D=Math.sqrt((s.D*s.D-s.d*s.d)/(1-ratio*ratio));
    s.D=D;s.d=D*ratio;
    return model;
  }
  function sweep(solution,index){
    const options=[];
    for(const ratio of [0,.2,.4,.5,.6,.7,.8,.85,.9]){
      const model=reshape(solution,index,ratio);
      const section=model.segments[index];
      if(!range(section.D,2,500)||section.D-section.d<.1-1e-9||section.d>499.9)continue;
      const r=solve(model),s=r.segments[index];
      options.push({ratio,D:s.D,d:s.d,J:s.J,torque:s.T,stress:Math.abs(s.tau),maxStress:r.maxStress,
        maxAngle:r.maxAngle*degrees,right:r.right,critical:r.critical+1,volume:r.volume});
    }
    return options;
  }
  function csv(r){
    const fields='segment,start_mm,end_mm,outer_mm,inner_mm,G_GPa,external_at_right_Nm,internal_Nm,J_mm4,outer_MPa,inner_MPa,delta_deg,phi_right_deg,rate_deg_m,energy_J,left_reaction_Nm,right_reaction_Nm,support,spring_Nm_rad';
    const values=r.segments.map((s,i)=>[i+1,s.start,s.end,s.D,s.d,s.G,s.M,s.T,s.J,s.tau,s.inner,
      s.delta*degrees,s.phi*degrees,s.rate,s.energy,r.left,r.right,r.support,r.support==='spring'?r.spring:'']
      .map(v=>typeof v==='number'?(Math.abs(v)<1e-12?0:+v.toPrecision(11)):v).join(','));
    return [fields,...values].join('\r\n');
  }
  const api={presets,labels,limits,degrees,properties,solve,plain,stress,reshape,sweep,csv};
  if(typeof module==='object'&&module.exports)module.exports=api;else root.Torsion=api;
})(globalThis);
