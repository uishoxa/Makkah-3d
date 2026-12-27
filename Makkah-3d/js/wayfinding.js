import * as THREE from 'three';
import { configure, metal } from './textures.js';

// Inscriptions and illuminated direction boards. Amiri Bold (OFL, bundled in
// vendor/fonts) keeps the Arabic identical on every machine. The canvases are
// painted once at startup, so wait for the face before any of them is drawn.
export const ARABIC='"Haram Naskh","Noto Naskh Arabic","Traditional Arabic",serif';
try {
  const url=new URL('../vendor/fonts/amiri-arabic-700-normal.woff2',import.meta.url);
  const face=new FontFace('Haram Naskh',`url("${url}")`,{weight:'700'});
  document.fonts.add(await face.load());
} catch (error) {
  console.info('Using a system Arabic font',error.message);
}

export function sheet(w,h,draw) {
  const canvas=document.createElement('canvas');
  canvas.width=w;canvas.height=h;
  draw(canvas.getContext('2d',{willReadFrequently:true}),w,h);
  return canvas;
}
// Scale a line of Arabic to an exact box, centred on its ink.
export function inscribe(ctx,text,x,y,width,height,stroke=0) {
  ctx.save();
  ctx.direction='rtl';ctx.textAlign='center';ctx.lineJoin='round';
  ctx.font='700 200px '+ARABIC;
  const b=ctx.measureText(text),ink=b.actualBoundingBoxLeft+b.actualBoundingBoxRight;
  const rise=b.actualBoundingBoxAscent+b.actualBoundingBoxDescent;
  // Tall Thuluth-like proportions, without distorting short names.
  const v=height/rise,u=Math.min(width/ink,v*1.12);
  ctx.translate(x,y);ctx.scale(u,Math.min(v,u*1.35));
  const at=(b.actualBoundingBoxAscent-b.actualBoundingBoxDescent)/2;
  if(stroke) {ctx.lineWidth=stroke/u;ctx.strokeText(text,0,at);}
  else ctx.fillText(text,0,at);
  ctx.restore();
}

// Rows of the atlas. `ahead` lies along the walk, `side` beside it.
const MATAF=['المطاف','Mataf'],ENDS=[['باب الفتح','Al-Fath Gate'],['المسعى / الصفا','Mas’a / Safa'],
  ['باب الملك عبد العزيز','King Abdulaziz Gate'],['باب الملك فهد','King Fahd Gate']];
const EXITS={'Al-Fath':ENDS[0],'Al-Salam':['باب السلام','Al-Salam Gate'],'King Abdulaziz':ENDS[2],
  Umrah:['باب العمرة','Umrah Gate'],'King Fahd':ENDS[3]};
const faces=[];
// Clockwise walkers have the Kaaba on their right, the others on their left.
for(let i=0;i<4;i++) faces.push([ENDS[(i+1)%4],1],[ENDS[i],-1]);
for(const name in EXITS) faces.push([EXITS[name],0]);
faces.push([MATAF,0]);
const ROWS=faces.length;
export const exitRow=name=>8+Object.keys(EXITS).indexOf(name);
export const MATAF_ROW=ROWS-1;
export const BOARD=Object.freeze({width:4.6,height:.575});

let finish;
export function boardFinishes() {
  if(finish) return finish;
  const W=1536,H=192;
  const canvas=sheet(W,H*ROWS,ctx=>{
    function arrow(x,y,angle) {
      ctx.save();ctx.translate(x,y);ctx.rotate(angle);
      ctx.lineWidth=15;ctx.lineJoin=ctx.lineCap='round';ctx.strokeStyle='#ffe9ae';
      ctx.beginPath();ctx.moveTo(0,46);ctx.lineTo(0,-44);ctx.moveTo(-37,-8);ctx.lineTo(0,-46);ctx.lineTo(37,-8);ctx.stroke();
      ctx.restore();
    }
    function label([arabic,english],x,width) {
      ctx.fillStyle='#fffdf2';
      inscribe(ctx,arabic,x,67,width,84);
      ctx.textAlign='center';ctx.direction='ltr';ctx.fillStyle='#f3dfa4';
      ctx.font='600 45px "Segoe UI",Arial,sans-serif';
      ctx.fillText(english,x,160,width);
    }
    faces.forEach(([ahead,side],i)=>{
      ctx.save();ctx.translate(0,i*H);
      const fill=ctx.createLinearGradient(0,0,0,H);
      fill.addColorStop(0,'#04543c');fill.addColorStop(.5,'#077a55');fill.addColorStop(1,'#04543c');
      ctx.fillStyle=fill;ctx.fillRect(0,0,W,H);
      ctx.strokeStyle='#d9b25f';ctx.lineWidth=4;ctx.strokeRect(9,9,W-18,H-18);
      if(!side) {arrow(220,96,0);label(ahead,820,980);}
      else {
        const main=side>0?0:510;
        arrow(main+92,96,0);label(ahead,main+585,790);
        ctx.fillStyle='#d9b25f';ctx.fillRect(side>0?1024:508,30,4,H-60);
        arrow(side>0?1440:96,96,side*Math.PI/2);label(MATAF,side>0?1210:326,300);
      }
      ctx.restore();
    });
  });
  const map=configure(new THREE.CanvasTexture(canvas),true,false);
  return finish={
    board:new THREE.MeshStandardMaterial({name:'Illuminated direction board',map,roughness:.42}),
    frame:new THREE.MeshStandardMaterial({name:'Dark bronze sign frame',color:0x4a3524,...metal(.40,.84)})
  };
}
export function boardFace(row,yaw=0,scale=1) {
  const g=new THREE.PlaneGeometry(BOARD.width*scale,BOARD.height*scale),uv=g.attributes.uv;
  for(let i=0;i<4;i++) uv.setY(i,1-(row+1-uv.getY(i))/ROWS);
  return g.translate(0,0,.063).rotateY(yaw);
}
// +Z and −Z read the two rows. The caller hangs the board from its rods.
export function directionBoard(part,front,back,yaw=0) {
  const m=boardFinishes(),{width:w,height:h}=BOARD;
  const box=(bw,bh,bd,x,y)=>part.add(m.frame,new THREE.BoxGeometry(bw,bh,bd).translate(x,y,0).rotateY(yaw),0,0,0);
  box(w,h,.115,0,0);
  for(const s of [-1,1]) {box(w+.12,.06,.16,0,s*(h/2+.03));box(.06,h,.16,s*(w/2+.03),0);}
  part.add(m.board,boardFace(front,yaw),0,0,0);
  part.add(m.board,boardFace(back,yaw+Math.PI),0,0,0);
}
