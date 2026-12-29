'use strict';
const fs=require('node:fs'),path=require('node:path');
const T=require('./torsion'),D=require('./diagram');
function save(file,txt){fs.writeFileSync(path.join(__dirname,file),txt.trim().replace(/\r/g,'')+'\n')}
const line=T.solve(T.presets.line),bridge=T.solve(T.presets.bridge);
save('shaft.svg',D.sheet(line));
save('segments.csv',T.csv(line));
const variants=T.sweep(bridge,0);
const cols=['ratio','D','d','J','torque','stress','maxStress','maxAngle','right','critical','volume'];
save('equal-area.csv',[cols.join(','),...variants.map(v=>cols.map(k=>+v[k].toPrecision(11)).join(','))].join('\n'));
for(const [key,p] of Object.entries(T.presets)){
  const r=T.solve(p);
  console.log(key,{left:r.left,right:r.right,maxTau:r.maxStress,maxPhiDeg:r.maxAngle*T.degrees,
    energyError:r.residual.energy});
}
