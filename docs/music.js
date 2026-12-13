(function(root){'use strict';
const names=['Do','Do♯','Re','Mi♭','Mi','Fa','Fa♯','Sol','La♭','La','Si♭','Si'];
const fingers={54:'123',55:'13',56:'23',57:'12',58:'1',59:'2',60:'',61:'123',62:'13',63:'23',64:'12',65:'1',66:'2',67:'',68:'23',69:'12',70:'1',71:'2',72:'',73:'12',74:'1',75:'2',76:'',77:'1',78:'2',79:'',80:'23',81:'12',82:'1',83:'2',84:''};
function name(m){return names[(m%12+12)%12]}
function octave(m){return Math.floor(m/12)-1}
function frequency(m,a=440){return a*2**((m-69)/12)}
function pitch(data,sr){let rms=0;for(const v of data)rms+=v*v;if(Math.sqrt(rms/data.length)<.008)return null;
const lo=Math.max(2,Math.floor(sr/1700)),hi=Math.min(Math.floor(sr/80),Math.floor(data.length/2)-1),count=Math.min(1100,data.length-hi),d=new Float32Array(hi+1),c=new Float32Array(hi+1);let sum=0;
for(let t=1;t<=hi;t++){let s=0;for(let j=0;j<count;j++){const v=data[j]-data[j+t];s+=v*v}d[t]=s;sum+=s;c[t]=sum? s*t/sum:1}
let best=-1;for(let t=lo;t<hi;t++){if(c[t]<.12){while(t+1<=hi&&c[t+1]<c[t])t++;best=t;break}}
if(best<0)return null;let tau=best;if(best>lo&&best<hi){const den=c[best-1]-2*c[best]+c[best+1];if(Math.abs(den)>1e-9)tau+=Math.max(-.8,Math.min(.8,.5*(c[best-1]-c[best+1])/den))}
return sr/tau}
function match(midi,target,voice,tolerance){const diff=(midi-target)*100;const cents=voice?diff-Math.round(diff/1200)*1200:diff;return Math.abs(cents)<=tolerance}
root.Music={names,fingers,name,octave,frequency,pitch,match};
})(typeof window==='undefined'?globalThis:window);
