(function(root){
  'use strict';
  const T=typeof module==='object'&&module.exports?require('./torsion'):root.Torsion;
  const col={blue:'#1954b2',ink:'#182f47',muted:'#587085',teal:'#04766f',hot:'#b5442d',grid:'#dbe4eb',light:'#eef3f6',paper:'#ffffff'};
  const n=x=>+x.toFixed(3);
  const fmt=(x,d=2)=>Math.abs(x)<1e-11?(0).toFixed(d):Math.abs(x)>=1e5||Math.abs(x)<.5*10**-d?
    x.toExponential(1):x.toFixed(d);
  const signed=(v,d=1)=>(v>1e-11?'+':'')+fmt(v,d);
  const text=(t,x,y,color=col.ink,size=14,align='start',bold=500)=>
    `<text x="${n(x)}" y="${n(y)}" fill="${color}" font-size="${size}" text-anchor="${align}" font-weight="${bold}">${t}</text>`;
  const line=(x,y,x2,y2,c=col.grid,w=1,dash='')=>
    `<line x1="${n(x)}" y1="${n(y)}" x2="${n(x2)}" y2="${n(y2)}" stroke="${c}" stroke-width="${w}" stroke-dasharray="${dash||'none'}"/>`;
  const rect=(x,y,w,h,fill,extra='')=>`<rect x="${n(x)}" y="${n(y)}" width="${n(w)}" height="${n(h)}" fill="${fill}" ${extra}/>`;
  const circle=(x,y,r,c,edge=c,w=1)=>`<circle cx="${n(x)}" cy="${n(y)}" r="${n(r)}" fill="${c}" stroke="${edge}" stroke-width="${w}"/>`;
  const wrapper=(w,h,contents,label)=>`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" role="img" aria-label="${label}" font-family="Arial, Microsoft YaHei, sans-serif" style="font-variant-numeric:tabular-nums"><rect width="${w}" height="${h}" fill="white"/>${contents}</svg>`;
  const left=80,right=838;
  const px=(r,x)=>left+x/r.length*(right-left);
  function restraint(x,rev){
    return `<g transform="translate(${x} 123) scale(${rev?-1:1} 1)">${line(0,-51,0,51,col.ink,3)}
    ${Array.from({length:12},(_,i)=>line(-9,i*8-39,0,i*8-48,col.muted,1.2)).join('')}</g>`;
  }
  function axis(r,index){
    const c=col,mid=123,maxD=Math.max(...r.segments.map(s=>s.D)),scale=72/maxD;
    const maxT=Math.max(...r.segments.map(s=>Math.abs(s.T)))||1;
    const tY=T=>244-40*T/maxT,phiY=v=>368-42*v/(r.maxAngle||1);
    const out=[text('沿轴长度',16,24,c.ink,14,'start',700),
      text(`L = ${fmt(r.length,1)} mm  ·  ${T.labels[r.support]}`,left+13,24,c.muted),
      text('外力矩 M / N·m',right,24,c.muted,13,'end'),
      `<defs><linearGradient id="steel" x2="0" y2="1">
       <stop offset="0" stop-color="#9cafbe"/><stop offset=".25" stop-color="#e2ebf1"/>
       <stop offset=".65" stop-color="#adc2cf"/><stop offset="1" stop-color="#8199ac"/>
       </linearGradient><linearGradient id="active" x2="0" y2="1">
       <stop offset="0" stop-color="#2563b8"/><stop offset=".28" stop-color="#8cbbe9"/>
       <stop offset=".68" stop-color="#4383cd"/><stop offset="1" stop-color="#184a8c"/>
       </linearGradient></defs>`];
    const sel=r.segments[index],a=px(r,sel.start),b=px(r,sel.end);
    out.push(rect(a,69,b-a,350,'#eef5ff'));
    for(const node of r.nodes){
      const x=px(r,node.x);
      out.push(line(x,68,x,419,c.grid,1,'4 4'));
    }
    out.push(text('内扭矩',14,212,c.ink,14,'start',700),text('N·m',14,231,c.muted,13),
      text('转角 φ',14,336,c.ink,14,'start',700),text('°',15,356,c.muted,14),
      line(left,244,right,244,'#98aaba'),line(left,368,right,368,'#98aaba'),
      line(13,304,861,304,c.grid),line(13,189,861,189,c.grid));
    for(const [i,s] of r.segments.entries()){
      const x=px(r,s.start),u=px(r,s.end),w=u-x,h=s.D*scale,y=mid-h/2;
      const selected=i===index;
      const tc=s.T<0?c.hot:c.blue,yp=tY(s.T);
      out.push(rect(x,y,w,h,selected?'url(#active)':'url(#steel)',`stroke="${selected?c.blue:c.muted}" stroke-width="1.1"`));
      if(s.d)for(const sign of [-1,1]){
        const y0=mid+sign*s.d*scale/2;
        out.push(line(x,y0,u,y0,c.ink,1,'6 3'));
      }
      if(w>42)out.push(text('S'+(i+1),(x+u)/2,179,selected?c.blue:c.ink,14,'middle',700));
      if(w>69){
        out.push(line(u,59,u,mid-h/2-4,c.muted,1,'3 3'),circle(u,58,2.4,c.muted),
          text(signed(s.M),u,49,s.M<0?c.hot:c.ink,14,'middle',600));
      }
      out.push(rect(x,Math.min(244,yp),w,Math.abs(yp-244),tc,'fill-opacity=".11"'),
        line(x,yp,u,yp,tc,2.4),
        line(x,i?tY(r.segments[i-1].T):244,x,yp,tc,1.6));
      if(w>78)out.push(text(signed(s.T,1),(x+u)/2,yp+(s.T<0?-8:16),tc,13,'middle',600));
      if(i===r.segments.length-1)out.push(line(u,yp,u,244,tc,1.4));
      out.push(line(x,phiY(s.phi0),u,phiY(s.phi),c.teal,2.7),
        circle(u,phiY(s.phi),4,c.teal,'white',1.4));
      if(w>85)out.push(text(signed(s.phi*T.degrees,3)+'°',u,phiY(s.phi)+(s.phi>0?19:-9),c.teal,13,'end',600));
    }
    out.push(line(left-14,mid,right+15,mid,c.ink,1,'12 3 2 3'),restraint(left,false));
    if(r.support==='fixed')out.push(restraint(right,true));
    if(r.support==='spring')out.push(`<path d="M838 123h4l2-10 4 20 4-20 4 20 3-10h6m0-23v46" fill="none" stroke="${c.ink}" stroke-width="2"/>`);
    out.push(circle(left,368,4,c.teal,'white',1.2),
      text('0',left,440,c.muted,12,'middle'),text('x / mm',15,440,c.muted,12));
    for(const [i,s] of r.segments.entries()){
      const a=px(r,s.start),b=px(r,s.end);
      if(b-a>54)out.push(text(+s.end.toFixed(2),b,440,c.muted,12,'middle'));
      out.push(rect(a,34,b-a,386,'transparent',`data-pick="${i}" style="cursor:pointer"`));
    }
    return out.join('');
  }
  function cut(r,index,portion=1){
    const s=r.segments[index],c=col;
    const x=169,y=162,R=100,r0=R*s.d/s.D;
    const radius=portion===1?s.D/2:(s.d+portion*(s.D-s.d))/2;
    const px=x+2*R*radius/s.D;
    const tau=T.stress(s,radius),color=s.T<0?c.hot:c.blue;
    const out=[text('S'+(index+1)+' 端面',16,24,c.ink,15,'start',700),
      text(s.d?`Ø${fmt(s.D,1)} / Ø${fmt(s.d,1)} mm`:`实心 Ø${fmt(s.D,1)} mm`,320,24,c.muted,13,'end'),
      `<defs><radialGradient id="shear"><stop offset="0" stop-color="#f1f5fa"/>
       <stop offset="1" stop-color="${color}" stop-opacity="${s.T ? .83 : 0}"/></radialGradient></defs>`,
      circle(x,y,R,'url(#shear)',color,1.3)];
    if(r0)out.push(circle(x,y,r0,'white',color,1.15));
    for(let i=0;i<8&&s.T;i++){
      const a=Math.PI*i/4,sn=Math.sin(a),cs=Math.cos(a);
      const xx=x+(R+12)*cs,yy=y-(R+12)*sn;
      const u=-sn*Math.sign(s.T),v=-cs*Math.sign(s.T);
      out.push(line(xx-9*u,yy-9*v,xx+9*u,yy+9*v,color,1.9));
      for(const sign of [-1,1])
        out.push(line(xx+10*u,yy+10*v,xx+3*u+sign*4*v,yy+3*v-sign*4*u,color,1.9));
    }
    out.push(line(x-R-4,y,x+R+5,y,c.ink,.8,'3 4'),line(x,y-R-4,x,y+R+4,c.ink,.8,'3 4'),
      line(x,y,px,y,c.ink,2),circle(px,y,5.1,'#ffd35e',c.ink,1.4),
      text('从 +x 端看向左端，正扭矩逆时针',x,298,c.muted,12,'middle'),
      text('r = '+fmt(radius,2)+' mm',x,328,c.ink,16,'middle',600),
      text('τ = '+fmt(tau,3)+' MPa',x,358,color,22,'middle',700),
      text((s.d?'内表面 ':'轴心 ')+fmt(s.inner)+' MPa',x,390,c.muted,14,'middle'),
      text('外表面 '+fmt(s.tau)+' MPa',x,413,c.muted,14,'middle'));
    return out.join('');
  }
  const shaft=(r,i)=>wrapper(878,457,axis(r,i),'阶梯轴内扭矩和转角');
  const cross=(r,i,p)=>wrapper(338,445,cut(r,i,p),'轴段端面与切应力');
  const sheet=(r,i=r.critical,p=1)=>wrapper(1224,515,[
    axis(r,i),line(877,20,877,451),`<g transform="translate(885 0)">${cut(r,i,p)}</g>`,
    line(15,463,1209,463),text('TorqueLine',18,494,col.ink,18,'start',700),
    text(`左端反扭矩 ${fmt(r.left)} N·m     右端反扭矩 ${fmt(r.right)} N·m     最大 |τ| ${fmt(r.maxStress)} MPa     最大 |φ| ${fmt(r.maxAngle*T.degrees,3)}°`,1207,494,col.ink,15,'end')
  ].join(''),'圆轴纯扭转分析');
  const api={shaft,cross,sheet,fmt};
  if(typeof module==='object'&&module.exports)module.exports=api;else root.TorqueDraw=api;
})(globalThis);
