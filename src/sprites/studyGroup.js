import { circle, ellipse, box } from './shapes.js';
const P = [['#4ea8de','#f2b134','#2b1e16','#d1966a'],['#52b788','#e76f51','#1e1815','#c48358']];
function student(c,x,y,ph,[s,pk,h,sk]){
  const v=Math.sin(ph)*0.09,b=Math.abs(Math.cos(ph))*0.025;
  ellipse(c,x,y+0.24,0.16,0.045,'rgba(0,0,0,0.32)');
  c.save();c.translate(x,y-b);
  for(const[a,f]of[[-v,v],[v,-v]]){
    box(c,-0.03+a,0.02,0.065,0.19,0.02,'#264653');
    box(c,-0.03+a,0.19,0.095,0.045,0.015,'#1d1e22');
    box(c,-0.02+f*0.78,-0.15,0.055,0.15,0.02,sk);
  }
  box(c,-0.16,-0.18,0.1,0.18,0.03,pk);
  box(c,-0.08,-0.18,0.16,0.22,0.035,s);
  circle(c,0,-0.27,0.095,sk);
  ellipse(c,-0.01,-0.325,0.105,0.06,h);
  c.restore();
}
export function drawStudyGroup(c,e){
  const l=e.look||0,p=(e.phase||0)*8;
  student(c,-0.14,-0.06,p+1.57,P[(l+1)%2]);
  student(c,0.12,0.06,p,P[l%2]);
}