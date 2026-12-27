import {HDRLoader} from 'three/addons/loaders/HDRLoader.js';
import * as THREE from 'three';
import {execFileSync} from 'node:child_process';
import fs from 'node:fs';
process.chdir(new URL('.',import.meta.url).pathname);
for(let n of ['sunset','day','dusk']){
 const {data:d,width:w,height:h}=new HDRLoader().setDataType(THREE.FloatType).parse(fs.readFileSync(n+'.hdr').buffer);
 const N=w*h/2;let samp=[],mx=0,mi=0;
 for(let i=0;i<N;i++){
  if(i%153===0)samp.push(d[i*4+1]);
  if(d[i*4]>mx){mx=d[i*4];mi=i}
 }
 samp.sort((a,b)=>a-b)
 let mid=samp[samp.length>>1];
 console.log(n,'sun',mi%w,mi/w|0,(mi%w)/w,.5-(mi/w|0)/h,'rgb at sun',d.slice(mi*4,mi*4+3),[.1,.3,.5,.7,.93,.99].map(t=>samp[Math.floor(samp.length*t)]));
 const packed=Buffer.alloc(N*3);
 for(let i=0;i<N;i++)for(let c=0;c<3;c++){
  const t=Math.sqrt(Math.max(.000001,d[4*i+c]/mid));
  packed[i*3+c]=Math.round(255*t/(1+t));
 }
 execFileSync('ffmpeg',['-loglevel','error','-y','-f','rawvideo','-pixel_format','rgb24','-video_size',w+'x'+(h/2),'-i','pipe:0','-frames:v','1','sky-'+n+'.png'],{input:packed});
 execFileSync('cwebp',['-quiet','-q','95','sky-'+n+'.png','-o','sky-'+n+'.webp']);
 execFileSync('ffmpeg',['-loglevel','error','-y','-i','sky-'+n+'.webp','-vf','scale=1100:-1','-frames:v','1',n+'-thumb.jpg']);
}
