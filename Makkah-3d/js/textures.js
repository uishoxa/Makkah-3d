import * as THREE from 'three';

// One cache for the life of the viewer. All outputs are mipmapped CanvasTextures
// so the GLB exporter can also read their exact texels without a GPU readback.
const cache = new Map();
let anisotropy = 1;
let probe;
export function initTextures(renderer) {
  anisotropy = renderer.capabilities.getMaxAnisotropy();
}
export function setCourtyardProbe(texture) { probe = texture; }
export function reflection(intensity) { return {envMap: probe, envMapIntensity: intensity}; }

export function configure(texture, color = true, repeat = true) {
  texture.colorSpace = color ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  texture.wrapS = texture.wrapT = repeat ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.magFilter = THREE.LinearFilter;
  texture.generateMipmaps = true;
  texture.anisotropy = anisotropy;
  return texture;
}
function canvas(w, h=w) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  return c.getContext('2d', {willReadFrequently: true});
}
function image(name, bytes, w, color = false, h = w) {
  const ctx = canvas(w, h);
  ctx.putImageData(new ImageData(bytes, w, h), 0, 0);
  const texture = configure(new THREE.CanvasTexture(ctx.canvas), color);
  texture.name = name;
  return texture;
}

// Canvas rows point down. With flipY=true, +V on the surface points up,
// so the second tangent component is +dH/dRow. The 1/8 Sobel scale gives
// unit slope for a one-unit ramp. Sample across both edges of the repeat.
export function sobelNormals(height, w, h, intensity = 1, flipY = true) {
  const rgb = new Uint8ClampedArray(w*h*4);
  const s = intensity / 8;
  for (let y=0, i=0; y<h; y++) {
    const a = (y ? y-1 : h-1)*w, b = y*w, c = (y+1===h ? 0 : y+1)*w;
    for (let x=0; x<w; x++, i+=4) {
      const l = x ? x-1 : w-1, r = x+1===w ? 0 : x+1;
      const tl=height[a+l], tr=height[a+r], bl=height[c+l], br=height[c+r];
      const nx = s*(tl+bl-tr-br+2*(height[b+l]-height[b+r]));
      const ny = s*(bl+br-tl-tr+2*(height[c+x]-height[a+x]))*(flipY ? 1 : -1);
      const k = 127.5 / Math.sqrt(1+nx*nx+ny*ny);
      rgb[i]=127.5+nx*k; rgb[i+1]=127.5+ny*k; rgb[i+2]=127.5+k; rgb[i+3]=255;
    }
  }
  return rgb;
}

function seeded(seed) {
  return () => (seed = (Math.imul(1664525,seed)+1013904223)>>>0) / 4294967296;
}

// Lattice periods are integers. Domain warps also tile, including derivatives.
function field(seed) {
  const table = Float32Array.from({length:65536}, seeded(seed));
  return (u,v,n,m=n) => {
    const x=u*n, y=v*m, i=Math.floor(x), j=Math.floor(y);
    const l=i<0 || i>=n ? ((i%n)+n)%n : i, a=j<0 || j>=m ? ((j%m)+m)%m : j;
    const r=l+1===n ? 0 : l+1, b=a+1===m ? 0 : a+1;
    let s=x-i, t=y-j;
    s*=s*(3-2*s); t*=t*(3-2*t);
    return (1-t)*((1-s)*table[256*a+l]+s*table[256*a+r])
          + t*((1-s)*table[256*b+l]+s*table[256*b+r]);
  };
}
const clamp = x => Math.min(1,Math.max(0,x));
const pixels = n => new Uint8ClampedArray(4*n*n);
const TAU = 2*Math.PI;

// One height field and one linear occlusion/roughness/metalness image.
// Dielectrics use the scalar zero and need no extra metalness sampler.
// These are local cavities, sampled on UV0 along with the recesses.
// `aspect` is width over height, for the artwork that is not square.
function layers(name, base, height, orm, strength, ao=true, mixed=false, aspect=1) {
  const across = count => Math.round(Math.sqrt(count*aspect));
  const w = across(orm.length/4), n = across(height.length);
  const packed = image(name+' • ORM',orm,w,false,orm.length/4/w);
  const normalMap = image(name+' • relief',sobelNormals(height,n,height.length/n,strength),n,false,height.length/n);
  for (const t of [normalMap,packed]) {
    t.repeat.copy(base.repeat);
    t.wrapS=base.wrapS; t.wrapT=base.wrapT;
  }
  return {map:base, normalMap, roughnessMap:packed, roughness:1,
    metalness:mixed ? 1 : 0, metalnessMap:mixed ? packed : null, aoMap:ao ? packed : null};
}

// Distance to the nearest joint of a jittered block pattern: straight-sided
// fractures, unlike the folded veins that noise contours give.
function joints(seed, nx, ny) {
  const random=seeded(seed), jitter=Float32Array.from({length:2*nx*ny},()=>.12+.76*random());
  return (u,v)=>{
    const x=u*nx, y=v*ny, cx=Math.floor(x), cy=Math.floor(y);
    let a=9, b=9;
    for (let j=-1;j<2;j++) for (let i=-1;i<2;i++) {
      const k=2*(((cy+j)%ny+ny)%ny*nx+((cx+i)%nx+nx)%nx);
      const dx=cx+i+jitter[k]-x, dy=cy+j+jitter[k+1]-y, d=dx*dx+dy*dy;
      if (d<a) { b=a; a=d; } else if (d<b) b=d;
    }
    return Math.sqrt(b)-Math.sqrt(a);
  };
}

// Marble, limestone and granite are laid as two blocks across and four courses
// up in each repeat. varyLargeSurfaces deals those blocks out again per site.
function stone(kind) {
  const paving=kind==='paving', marble=kind==='marble' || paving;
  const granite=kind==='granite', rock=kind==='outcrop', jointed=!rock && !paving;
  const n=paving ? 2048 : 1024, size=1024, step=n/size;
  const noise=field(rock ? 2127 : granite ? 726 : marble ? 419 : 85);
  const random=seeded(91324), major=rock && joints(5521,4,7), minor=rock && joints(8117,11,17);
  // The paving keeps its veins at full size. Its polish varies slowly and its
  // joints are cut in metres by the floor shaders, so every second texel is
  // enough for the relief and the finish.
  const rgb=pixels(n), orm=pixels(size), h=new Float32Array(size*size);
  const pitch=2;
  const edge=x=>Math.abs(x-Math.round(x));
  for (let y=0,k=0;y<n;y++) for(let x=0;x<n;x++,k++) {
    const i=k*4, u=(x+.5)/n, v=(y+.5)/n;
    // One joint profile drives colour, depth, occlusion and finish.
    const d=jointed ? Math.min(edge(u*pitch),.5*edge(v*pitch*2)) : 1;
    const gap=clamp(1.45-d*385), bevel=clamp(1-d*130), arris=clamp(1-Math.abs(d-.0105)*190);
    const dust=random()-.5, cloud=noise(u,v,6)-.5;
    let r,g,b,height,rough,cavity=0;
    if (marble) {
      // Two calcite fronts share a folded path. A secondary branch separates
      // from the first, thins, and fades within the mineral cloud. A net of
      // hairlines and a sugary crystal grain fill the finer scales.
      const warp=cloud*.29+.087*(noise(u,v,17)-.5)+.029*(noise(u,v,53)-.5)+.009*(noise(u,v,157)-.5);
      const path=u+v+warp, bend=v-warp*.54;
      const flow=noise(path,bend,5,3)-.49, branch=noise(u,v,8,4);
      const t=flow/(.013+.028*branch), fork=(flow+.33*Math.max(0,branch-.32))/.017;
      const hair=(noise(u-v+.6*warp,v+.5*warp,13,9)-.5)/.0075;
      const vein=.80*(.36+branch)*(.80+.42*noise(u,v,92))*(31/(1+t*t)+12/(1+.045*t*t)+21*branch/(1+fork*fork))
        +13*clamp(noise(u,v,7,11)*2.2-1.05)/(1+hair*hair);
      const sugar=clamp((noise(u,v,233,251)-.60)*2.6), drift=noise(u,v,3,4)-.5;
      const tone=241+17*cloud-vein+dust*6+5*sugar;
      r=tone-2+7*drift; g=tone+1*drift; b=tone+1+vein*.064-9*drift;
      // Mineral lines are flush, but calcite takes a lower polish. The lap of
      // the wheel, open crystals and rolled edges shape the normal.
      const lap=(x%step || y%step) ? 0 : noise(u,v,9,184)-.5, soft=clamp(vein/34);
      height=.019*lap+.014*dust+.030*cloud-.030*sugar;
      rough=clamp((.180+.050*lap+.026*dust+.034*cloud+.052*soft+.030*sugar-.14)/.14)*.14+.14;
      cavity=.05*sugar;
    } else if (rock) {
      // Beds dip across the face, two sets of straight fractures cut them into
      // blocks, and dust lodges wherever one opens.
      const fold=noise(u+.16*cloud,v,9,6), wobble=.020*(noise(u,v,31)-.5)+.007*(noise(u,v,113)-.5);
      const split=clamp(1.05-major(u+wobble,v+wobble)*13)*clamp(noise(u,v,7,5)*3-.75);
      const shear=clamp(1-minor(u-wobble,v+1.3*wobble)*8.5)*clamp(noise(u,v,8,11)*3.4-1.35)*.75;
      const dip=(2*v+u)*7+1.1*noise(u,v,5)+.7*noise(u,v,23), bed=dip-Math.floor(dip);
      const ledge=clamp(bed*1.25)-clamp((bed-.86)*7), shade=clamp((bed-.84)*7)*clamp(noise(u,v,12)*2.6-.8);
      const grit=noise(u,v,188)-.5, mica=random()**8, open=Math.max(split,shear,.60*shade);
      const speck=clamp((noise(u,v,241,229)-.67)*7), biotite=clamp((.25-noise(u,v,211,239))*8);
      const tone=214+28*cloud+21*(fold-.5)+31*grit+22*dust+16*mica+17*speck-30*biotite-74*open+9*(ledge-.5);
      r=tone+6; g=tone; b=tone-8+10*grit;
      height=2.1*fold+.75*ledge+.52*(noise(u,v,43)-.5)+.23*grit+.10*dust-1.25*split-.8*shear;
      const worn=clamp(1.1*fold-.18+.35*cloud);
      rough=clamp((.90-.22*worn+.05*grit+.05*dust+.14*open-.07*speck-.66)/.31)*.31+.66;
      cavity=.62*open+.10*biotite;
    } else if (granite) {
      // Interlocking pale feldspar, translucent quartz and dark biotite.
      const feldspar=clamp((noise(u+.06*cloud,v,78,104)-.65)*7);
      const quartz=clamp((noise(u,v,189)-.66)*6);
      const mica=clamp((.26-noise(u,v,225,201))*7);
      const crystal=.65*feldspar+.58*quartz-.52*mica;
      const line=(noise(u+v,v+.1*cloud,11,7)-.5)/.006, flaw=clamp(noise(u,v,9)*2.4-1.3)/(1+line*line);
      const tone=133+31*cloud+68*crystal+30*dust-34*flaw;
      r=tone+5*feldspar; g=tone; b=tone+3-8*feldspar;
      height=.046*crystal+.024*dust-.05*mica-.05*flaw;
      rough=.33-.11*quartz-.05*feldspar+.16*mica+.05*dust+.06*(noise(u,v,13)-.5)+.12*flaw;
      cavity=.16*mica;
    } else {
      // Bedded limestone, dressed with a toothed chisel in slanting strokes.
      const bed=noise(u+.15*cloud,v+.031*cloud,6,56)-.5;
      const pore=clamp((noise(u,v,183)-.72)*5+dust*.5), pit=clamp((noise(u,v,67,71)-.79)*9);
      const area=clamp(noise(u+.3,v,7,9)*2.1-.62), tooth=noise(u+v,v-u,31,223)-.5;
      const shell=clamp((noise(u,v,131,97)-.80)*8);
      const tone=240+15*cloud+17*bed+dust*10-30*pore-26*pit+15*tooth*area+9*shell;
      const drift=noise(u,v,4,5)-.5;
      r=tone+3+4*drift; g=tone; b=tone-6-4*bed-8*drift;
      height=.13*bed+.045*dust-.24*pore-.34*pit+.20*tooth*area+.05*shell;
      rough=.845+.055*bed+.044*dust+.075*pore+.05*pit-.07*shell;
      cavity=.15*pore+.30*pit;
    }
    // Rolled arrises catch a little more light than the sunk, dry joint.
    const tint=1-(marble ? .40 : .36)*gap-.056*bevel+.018*arris;
    rgb[i]=tint*r; rgb[i+1]=tint*g; rgb[i+2]=tint*b; rgb[i+3]=255;
    if (x%step || y%step) continue;
    const dst=(y/step)*size+x/step;
    h[dst]=height-.62*bevel-.42*gap;
    orm[4*dst]=255*(1-cavity-.34*gap-.07*bevel);
    orm[4*dst+1]=255*(rough+((marble ? .78 : .94)-rough)*gap);
    orm[4*dst+3]=255;
  }
  const base=image(kind,rgb,n,true);
  if(paving) base.repeat.setScalar(1/8);
  return layers(kind,base,h,orm,rock?1.9:granite?1.5:1.25,!paving);
}

// Keep the existing artwork and every row/atlas UV. The actual laid threads
// define the metal boundary. Never use an independently generated stencil.
function cloth(kind, map) {
  if (kind==='brocade') return brocade(map);
  const silk=kind==='silk', n=silk ? 2048 : 1024, half=n/2, ctx=canvas(n);
  ctx.drawImage(map.image,0,0,n,n);
  const src=ctx.getImageData(0,0,n,n).data, orm=pixels(half), h=new Float32Array(n*n);
  const random=seeded(721), noise=field(3307);
  for(let y=0,k=0;y<n;y++) for(let x=0;x<n;x++,k++) {
    const i=k*4, fiber=random()-.5, keep=!((x|y)&1), j=4*((y>>1)*half+(x>>1));
    if(silk) {
      // Raised warp floats of the damask over a sunk 2/2 twill ground.
      const motif=clamp((src[i]-84)/120), rib=((x+y)&3)<2 ? 1 : -1, float=(x%3)-1;
      h[k]=.62*motif+.055*rib*(1-motif)+.060*float*motif+.034*fiber;
      if(keep) {
        orm[j]=255*(.80+.20*motif);
        orm[j+1]=255*(.945-.385*motif+.03*fiber);
      }
    } else {
      // Cut pile in staggered tufts that all lean the same way, in clumps.
      const row=y>>2, tuft=((x+(row&1)*2)%4)/3-.5, lean=(y%4)/3-.5, clump=noise(x/n,y/n,57,43)-.5;
      const nap=.62*lean-.55*Math.abs(tuft)+.85*fiber+.9*clump, light=src[i+1]/255;
      h[k]=.17*nap+.20*light;
      if(keep) {
        orm[j]=255*(.70+.30*clamp(.5+nap));
        orm[j+1]=255*(.935+.045*nap-.05*light);
      }
    }
    if(keep) orm[j+3]=255;
  }
  return layers(kind,map,h,orm,silk ? 1.7 : 2.7,!silk);
}

// Laid metal thread. The artwork keeps its full size and shape. Its relief and
// finish are resolved at half that size by averaging 2 x 2 texels, so that
// subpixel fibres do not sparkle. The shader sharpens the edge of the metal
// again from the albedo.
function brocade(map) {
  const {width,height}=map.image, w=width/2, h=height/2;
  const src=map.image.getContext('2d').getImageData(0,0,width,height).data;
  const orm=new Uint8ClampedArray(4*w*h), lay=new Float32Array(w*h), random=seeded(721);
  for(let y=0,k=0;y<h;y++) for(let x=0;x<w;x++,k++) {
    let mask=0;
    for(const j of [2*y,2*y+1]) for(const i of [2*x,2*x+1]) mask+=.25*clamp((src[4*(j*width+i)]-34)/95);
    // Couched wire runs across the padding in short slanted stitches.
    const winding=.105*Math.sin(TAU*(x+.5*y)/5)+.070*(random()-.5), i=4*k;
    lay[k]=mask*(.56+winding);
    orm[i]=255;
    orm[i+1]=255*(.92+mask*(.335+.45*winding-.92));
    orm[i+2]=255*.965*mask;
    orm[i+3]=255;
  }
  return layers(map.name,map,lay,orm,1.7,false,true,width/height);
}

// Chased metal from one grey height drawing: white stands highest. The ground
// keeps a darker, rougher tone where polish never reaches it.
export function chased(name, drawing, {low, high, polish=[.38,.21], strength=3}) {
  const {width:w,height:h}=drawing.canvas;
  const src=drawing.getImageData(0,0,w,h).data, height=new Float32Array(w*h), random=seeded(1187);
  const at=(x,y)=>src[4*(Math.min(h-1,Math.max(0,y))*w+Math.min(w-1,Math.max(0,x)))]/255;
  const rgb=new Uint8ClampedArray(4*w*h), orm=new Uint8ClampedArray(w*h);
  for(let y=0,k=0;y<h;y++) for(let x=0;x<w;x++,k++) {
    // A 3 x 3 tent rounds every struck edge.
    const v=.25*at(x,y)+.125*(at(x-1,y)+at(x+1,y)+at(x,y-1)+at(x,y+1))+
      .0625*(at(x-1,y-1)+at(x+1,y-1)+at(x-1,y+1)+at(x+1,y+1));
    const grain=random()-.5, t=clamp(v*1.12-.04);
    height[k]=v+.018*grain;
    for(let c=0;c<3;c++) rgb[4*k+c]=low[c]+(high[c]-low[c])*t+5*grain;
    rgb[4*k+3]=255;
  }
  const a=w/2, b=h/2, packed=new Uint8ClampedArray(4*a*b);
  for(let y=0,i=0;y<b;y++) for(let x=0;x<a;x++,i+=4) {
    const v=height[2*y*w+2*x];
    packed[i]=255*(.48+.52*v);
    packed[i+1]=255*(polish[0]+(polish[1]-polish[0])*v+.05*(random()-.5));
    packed[i+2]=255*.98;
    packed[i+3]=255;
  }
  const base=configure(image(name,rgb,w,true,h),true,false);
  return layers(name,base,height,packed,strength,true,true,w/h);
}

// Relief, cavity shade and finish from any drawn height plate, or from the
// brightness of painted ornament. Raised ground is rubbed smooth and the
// hollows keep dust or patina. The roughness is relative to the material's
// own value. `cast` marks metal, which also takes the grain below.
export function relief(source, strength, {cast=false, depth=1}={}) {
  const key=source.source.uuid+strength+cast;
  if (cache.has(key)) return cache.get(key);
  const {width:w,height:h}=source.image, a=Math.max(1,w>>1), b=Math.max(1,h>>1);
  const read=(cw,ch,from)=>{ const c=canvas(cw,ch); c.imageSmoothingQuality='high'; c.drawImage(from,0,0,cw,ch); return c; };
  const full=read(w,h,source.image).getImageData(0,0,w,h).data, height=new Float32Array(w*h);
  for(let i=0;i<height.length;i++) height[i]=(.30*full[4*i]+.59*full[4*i+1]+.11*full[4*i+2])/255;
  // The mean level round each point, from a small copy drawn back up.
  const small=read(Math.max(2,w>>5),Math.max(2,h>>5),read(Math.max(2,w>>3),Math.max(2,h>>3),source.image).canvas).canvas;
  const wide=read(a,b,small).getImageData(0,0,a,b).data, orm=new Uint8ClampedArray(4*a*b), random=seeded(1511);
  for(let y=0,i=0;y<b;y++) for(let x=0;x<a;x++,i+=4) {
    const rise=height[2*y*w+2*x]-(.30*wide[i]+.59*wide[i+1]+.11*wide[i+2])/255;
    const low=clamp(-rise*2.6)*depth, high=clamp(rise*2.4), grain=random()-.5;
    orm[i]=255*(1-.62*low);
    orm[i+1]=255*(cast ? .80+.20*low-.18*high+.10*grain : .90+.10*low-.13*high+.05*grain);
    orm[i+2]=orm[i+3]=255;
  }
  const name=cast ? 'Cast metal' : 'Carving';
  const normalMap=image(name+' • relief',sobelNormals(height,w,h,strength),w,false,h);
  const packed=image(name+' • ORM',orm,a,false,b);
  for (const t of [normalMap,packed]) {
    t.repeat.copy(source.repeat); t.wrapS=source.wrapS; t.wrapT=source.wrapT;
  }
  const set={normalMap,roughnessMap:packed,aoMap:packed};
  cache.set(key,set);
  return set;
}

// Three small shared layers carry the detail that no single map can hold at
// building scale. RG is a tangent normal. The rest are finish masks, stored
// without a canvas because alpha is data here.
function layer(name, n, height, strength, blue, alpha) {
  const rgba=new Uint8Array(sobelNormals(height,n,n,strength,false).buffer);
  for (let i=0;i<n*n;i++) { rgba[4*i+2]=255*clamp(blue[i]); rgba[4*i+3]=255*clamp(alpha[i]); }
  const t=configure(new THREE.DataTexture(rgba,n,n,THREE.RGBAFormat),false);
  t.name=name; t.needsUpdate=true;
  return t;
}
function scratch(n, random, count, length, visit) {
  for (let i=0;i<count;i++) {
    let x=random()*n, y=random()*n; const a=random()*TAU, bend=(random()-.5)*.012, long=length*(.3+random()), force=.35+.65*random();
    for (let s=0,q=a;s<long;s++,q+=bend) {
      visit((Math.floor(y+n)%n)*n+Math.floor(x+n)%n,force*Math.sin(Math.PI*s/long));
      x=(x+Math.cos(q)+n)%n; y=(y+Math.sin(q)+n)%n;
    }
  }
}
// Stone at arm's length, about 0.6 m a repeat: pores, open crystals and hair
// scratches. B is scuffing round .5 and A the rings of dried water.
function stoneMicro() {
  const n=512, noise=field(7019), random=seeded(60013), h=new Float32Array(n*n), scuff=new Float32Array(n*n), spots=new Float32Array(n*n);
  for (let y=0,k=0;y<n;y++) for (let x=0;x<n;x++,k++) {
    const u=x/n, v=y/n, grain=random()-.5;
    const pore=clamp((noise(u,v,151,163)-.77)*8), crystal=noise(u,v,223,239)-.5;
    h[k]=.24*crystal+.16*grain-.75*pore+.35*(noise(u,v,37)-.5);
    scuff[k]=.5+.42*(noise(u,v,7)-.5)+.34*(noise(u,v,23,29)-.5)+.22*pore+.10*grain;
  }
  scratch(n,random,130,150,(k,f)=>{ h[k]-=.40*f; scuff[k]+=.34*f; });
  for (let i=0;i<46;i++) {
    const cx=random()*n, cy=random()*n, r=5+25*random()**2, f=.35+.65*random(), soft=1.1+r*.07;
    for (let y=-Math.ceil(r+5);y<=r+5;y++) for (let x=-Math.ceil(r+5);x<=r+5;x++) {
      const d=Math.hypot(x,y*(.86+.02*(i%9))), ring=Math.exp(-(((d-r)/soft)**2)), film=.28*clamp(r-d);
      const k=((Math.floor(cy+y)+n)%n)*n+(Math.floor(cx+x)+n)%n;
      spots[k]=Math.max(spots[k],f*Math.max(ring,film));
    }
  }
  return layer('Stone micro surface',n,h,1.15,scuff,spots);
}
// Metal at arm's length: drawn grain along U. B is brown patina in clouds and
// pits, A the finer smears and handling marks round .5.
function metalMicro() {
  const n=512, noise=field(8803), random=seeded(12007), h=new Float32Array(n*n), patina=new Float32Array(n*n), smear=new Float32Array(n*n);
  for (let y=0,k=0;y<n;y++) {
    const line=random()-.5;
    for (let x=0;x<n;x++,k++) {
      const u=x/n, v=y/n, grain=random()-.5, draw=noise(u,v,9,251)-.5, pit=clamp((noise(u,v,197,189)-.86)*9);
      h[k]=.17*draw+.13*line+.09*grain-.10*pit+.12*(noise(u,v,17,19)-.5);
      patina[k]=clamp((.75*noise(u,v,4,5)+.25*noise(u,v,17,31)-.34)*1.7)*(.85+.3*noise(u,v,61,53))+.12*pit;
      smear[k]=.5+.5*draw+.26*(noise(u,v,13,5)-.5)+.12*grain;
    }
  }
  scratch(n,random,60,120,(k,f)=>{ h[k]-=.22*f; smear[k]+=.22*f; });
  return layer('Metal micro surface',n,h,1.0,patina,smear);
}
// Four plied metal cords side by side. Every strand winds round a silk core.
function braidMicro() {
  const n=128, h=new Float32Array(n*n), wind=new Float32Array(n*n), flat=new Float32Array(n*n).fill(1), random=seeded(3511);
  for (let y=0,k=0;y<n;y++) for (let x=0;x<n;x++,k++) {
    const across=(y%32)/32-.5, round=Math.sqrt(Math.max(0,1-4*across*across)), s=(y>>5)&1 ? 1 : -1;
    const turn=.5+.5*Math.cos(TAU*(x/16+s*across*1.1));
    h[k]=3.2*round+1.5*turn*round+.10*(random()-.5);
    wind[k]=round*(.35+.65*turn);
  }
  return layer('Metal thread',n,h,1,wind,flat);
}
export function micro(kind) {
  const key='micro '+kind;
  if (!cache.has(key)) cache.set(key,{stone:stoneMicro,metal:metalMicro,braid:braidMicro}[kind]());
  return cache.get(key);
}

// Planished silver: shallow round hammer marks that overlap at random.
function hammered() {
  const n=1024, cells=26, random=seeded(2903), h=new Float32Array(n*n), orm=pixels(n), rgb=pixels(n);
  const spots=Array.from({length:cells*cells},()=>[random(),random(),.75+.5*random()]);
  for(let y=0,k=0;y<n;y++) for(let x=0;x<n;x++,k++) {
    const u=x/n*cells, v=y/n*cells, i=Math.floor(u), j=Math.floor(v), grain=random()-.5;
    let best=9;
    for(let b=-1;b<2;b++) for(let a=-1;a<2;a++) {
      const [p,q,s]=spots[((j+b+cells)%cells)*cells+(i+a+cells)%cells];
      best=Math.min(best,s*((i+a+p-u)**2+(j+b+q-v)**2));
    }
    h[k]=.5*Math.min(1,best)+.006*grain;
    const tone=236+14*Math.min(1,best)+6*grain;
    rgb.set([tone,tone,tone+3,255],4*k);
    orm.set([255,255*(.80+.16*Math.min(1,best)+.05*grain),255*.99,255],4*k);
  }
  return layers('hammered',image('hammered',rgb,n,true),h,orm,2.2,true,true);
}

// The mineral of the Black Stone: reddish black, clouded with brown and
// crossed by thin amber veins. Hands have polished the high ground.
function relic() {
  const n=1024, noise=field(6143), random=seeded(977), h=new Float32Array(n*n), orm=pixels(n), rgb=pixels(n);
  for(let y=0,k=0;y<n;y++) for(let x=0;x<n;x++,k++) {
    const u=x/n, v=y/n, grain=random()-.5, cloud=noise(u,v,6), warp=.05*cloud+.012*noise(u,v,31);
    const line=(noise(u+warp,v-warp,9)-.5)+.22*(noise(u,v,47)-.5), vein=clamp(1.15-Math.abs(line)*46)*clamp((noise(u,v,7)-.36)*4);
    const fleck=clamp((noise(u,v,97)-.80)*9), pit=clamp((noise(u,v,71)-.76)*7), body=clamp(.5+1.5*(noise(u+.03*cloud,v,14)-.5));
    h[k]=.55*noise(u,v,19)+.17*noise(u,v,53)-.30*pit-.10*vein+.014*grain;
    const amber=clamp(vein+.7*fleck);
    const low=[60+52*body,30+20*body,23+13*body], high=[214,142,64];
    for(let c=0;c<3;c++) rgb[4*k+c]=(low[c]+(high[c]-low[c])*amber)*(1-.45*pit)+9*grain;
    rgb[4*k+3]=255;
    orm.set([255*(1-.5*pit),255*clamp(.22+.15*noise(u,v,11)+.03*vein+.02*grain+.22*pit),0,255],4*k);
  }
  return layers('relic',image('relic',rgb,n,true),h,orm,2.2);
}

// Warm white marble with soft grey drifts and a few fine golden veins. The
// roughness is relative: the slabs carry their own finish per vertex.
function thassos() {
  const n=1024, noise=field(8311), random=seeded(451), h=new Float32Array(n*n), orm=pixels(n), rgb=pixels(n);
  for(let y=0,k=0;y<n;y++) for(let x=0;x<n;x++,k++) {
    const u=x/n, v=y/n, grain=random()-.5, cloud=noise(u,v,4), fold=.30*cloud+.07*noise(u,v,13)+.02*noise(u,v,41);
    const drift=noise(u+v+fold,v-u+fold,3,4)-.5, thin=noise(u+fold*1.3,v+u,5,3)-.5;
    const soft=1/(1+drift*drift*420), fine=clamp(noise(u,v,8)*1.6-.45)/(1+thin*thin*9000);
    const sugar=clamp((noise(u,v,211)-.62)*2.4), tone=243+9*(cloud-.5)-17*soft*noise(u,v,9)-30*fine+5*grain+3*sugar;
    rgb.set([tone+1,tone-1-1.5*fine,tone-5-9*fine,255],4*k);
    h[k]=.05*noise(u,v,23)+.018*sugar+.012*grain;
    orm.set([255,255*(.93+.06*(noise(u,v,17)-.5)+.03*grain-.04*sugar),0,255],4*k);
  }
  return layers('thassos',image('thassos',rgb,n,true),h,orm,1.1,false);
}

function brushed() {
  const n=512, orm=pixels(n), random=seeded(683);
  for(let y=0,i=0;y<n;y++) {
    const pass=.88+.17*random();
    for(let x=0;x<n;x++,i+=4) {
      orm[i]=orm[i+2]=orm[i+3]=255;
      orm[i+1]=255*(pass+.072*(random()-.5));
    }
  }
  return image('Drawn metal • ORM',orm,n);
}

// Air-conditioning metalwork. `louvre` is one framed panel of inclined blades
// and tiles round a shaft. `pierced` is a square repeat of an interlaced
// grille. The metal and the dark plenum behind it share one height field, so
// the coverage, polish and relief always break along the same edge.
function airGrille(kind) {
  const n=512, louvre=kind==='louvre', random=seeded(louvre?3391:4127);
  const rgb=pixels(n), orm=pixels(n), h=new Float32Array(n*n);
  const line=(d,w)=>clamp((w-Math.abs(d))*n*.5+.5), wrap=x=>x-Math.round(x);
  for (let y=0,k=0;y<n;y++) {
    const drawn=random()-.5;
    for (let x=0;x<n;x++,k++) {
      const i=4*k, u=(x+.5)/n, v=(y+.5)/n, grain=.6*drawn+.4*(random()-.5);
      let solid, height, lip=0;
      if (louvre) {
        // Eleven blades slope down and outwards to a rolled lip.
        const border=Math.max(line(wrap(u),.030),line(wrap(v),.034)), t=(v*11)%1;
        const blade=t<.70 ? 1 : 0;
        lip=blade*clamp((t-.54)*9);
        solid=Math.max(border,blade);
        height=Math.max(border*1.5, blade*(.25+1.15*t));
        if (!blade && !border) height=-.55;
      } else {
        // Two octagon chains woven over a diagonal lattice.
        const a=wrap(u*2), b=wrap(v*2), c=wrap(u*2+.5), d=wrap(v*2+.5);
        const oct=(p,q)=>Math.max(Math.abs(p),Math.abs(q),(Math.abs(p)+Math.abs(q))*.7071);
        const strap=Math.max(line((oct(a,b)-.36)/2,.027),line((oct(c,d)-.36)/2,.027),
          line((oct(a,b)-.15)/2,.021),line((Math.abs(a)-Math.abs(b))/2.83,.019));
        solid=strap; lip=strap*.5; height=strap*1.2-.3;
      }
      const tone=1+.10*grain;
      // Bronze blades with a cleaner, brighter lip. The grille is gilded.
      const cast=louvre ? [168+62*lip,124+62*lip,72+48*lip] : [226,172,96], well=louvre ? [26,18,11] : [74,50,27];
      for (let c=0;c<3;c++) rgb[i+c]=tone*(solid ? cast[c] : well[c]);
      rgb[i+3]=255;
      h[k]=height;
      orm[i]=255*(solid ? .80+.20*lip : .22);
      orm[i+1]=255*(solid ? .36-.10*lip+.08*grain : .90);
      orm[i+2]=255*(solid ? .96 : .05);
      orm[i+3]=255;
    }
  }
  return layers(kind,image(kind,rgb,n,true),h,orm,louvre?1.9:1.5,true,true);
}

// Footfall on an indoor avenue. `along` and `across` are its axes in site
// metres, `reach` its two ends and `half` its half width. The middle is worn
// smooth in an uneven band, the margins and the joints stay drier. The same
// curve drives the reflection film above it, so both change together.
export const footfall = /* glsl */`
  float walkedPath(vec2 at) {
    float drift=.85*sin(at.x*.108)+.45*sin(at.x*.287+1.3);
    float d=(abs(at.y+drift)-1.4)/3.3;
    return exp(-d*d);
  }`;
export function walkedAvenue(source,{along,across,reach,half}) {
  const m=source.clone(), compile=source.onBeforeCompile;
  const key=source.customProgramCacheKey()+'-avenue';
  m.customProgramCacheKey=()=>key;
  m.onBeforeCompile=function(shader,renderer) {
    compile.call(source,shader,renderer);
    Object.assign(shader.uniforms,{avenueAlong:{value:along},avenueAcross:{value:across},
      avenueReach:{value:new THREE.Vector3(...reach,half)}});
    shader.vertexShader='uniform vec2 avenueAlong,avenueAcross; varying vec2 vAvenue;\n'+shader.vertexShader.replace(
      '#include <project_vertex>',`#include <project_vertex>
      vec2 avenuePoint=(modelMatrix*vec4(transformed,1.)).xz;
      vAvenue=vec2(dot(avenuePoint,avenueAlong),dot(avenuePoint,avenueAcross));`);
    shader.fragmentShader='uniform vec3 avenueReach; varying vec2 vAvenue;\n'+footfall+shader.fragmentShader.replace(
      '#include <metalnessmap_fragment>',`
      float avenue=smoothstep(avenueReach.x-12.,avenueReach.x+6.,vAvenue.x)*(1.-smoothstep(avenueReach.y-3.,avenueReach.y+6.,vAvenue.x))
        *(1.-smoothstep(avenueReach.z-.2,avenueReach.z+.6,abs(vAvenue.y)));
      float margin=smoothstep(5.5,avenueReach.z,abs(vAvenue.y));
      roughnessFactor+=avenue*(1.-seam)*(.085*margin-.075*walkedPath(vAvenue)+.030*(variation-.5));
      roughnessFactor=clamp(roughnessFactor+avenue*.08*grout,.05,.86);
      diffuseColor.rgb*=1.-avenue*(.030*margin+.05*grout);
      #include <metalnessmap_fragment>`);
  };
  return m;
}

// A clone changes only the sampling transform. Identical source, wrapping
// and filters let Three share the GPU storage between different UV scales.
function slab() {
  const set = {...surface('paving')};
  for (const k of ['map','normalMap','roughnessMap']) {
    set[k]=set[k].clone();
    set[k].repeat.setScalar(1);
  }
  return set;
}

export function surface(kind, artwork) {
  const key=artwork||kind;
  if (!cache.has(key)) cache.set(key, artwork ? cloth(kind,artwork) : kind==='slab' ? slab() :
    kind==='louvre' || kind==='pierced' ? airGrille(kind) : kind==='hammered' ? hammered() :
    kind==='relic' ? relic() : kind==='thassos' ? thassos() : stone(kind));
  return cache.get(key);
}
export function metal(roughness=.28, metalness=.93, intensity=.95) {
  if (!cache.has('brushed')) cache.set('brushed',brushed());
  return {...reflection(intensity), roughness:roughness/.96, metalness, roughnessMap:cache.get('brushed')};
}

// r187 reads each channel of the same ORM texture with a separate lookup.
// Reuse its G sample for R/B on the same UV set. Standard material slots
// stay intact for GLTFExporter. Preserve wind, bloom and projected UV hooks.
export function shareFinishSamples(scene) {
  const chunks=THREE.ShaderChunk;
  const ao=chunks.aomap_fragment.replace('texture2D( aoMap, vAoMapUv )','texelRoughness');
  const metal=chunks.metalnessmap_fragment.replace('texture2D( metalnessMap, vMetalnessMapUv )','texelRoughness');
  const done=new Set();
  scene.traverse(({material:m})=>{
    if (!m?.roughnessMap || done.has(m)) return;
    const occlusion=m.aoMap===m.roughnessMap, mixed=m.metalnessMap===m.roughnessMap;
    if (!occlusion && !mixed) return;
    done.add(m);
    const compile=m.onBeforeCompile;
    const key=m.customProgramCacheKey()+'-orm-'+Number(occlusion)+Number(mixed);
    m.customProgramCacheKey=()=>key;
    m.onBeforeCompile=function(shader,renderer) {
      compile.call(this,shader,renderer);
      if (!shader.fragmentShader.includes('#include <roughnessmap_fragment>')) return;
      if (occlusion) shader.fragmentShader=shader.fragmentShader.replace('#include <aomap_fragment>',ao);
      if (mixed) shader.fragmentShader=shader.fragmentShader.replace('#include <metalnessmap_fragment>',metal);
    };
  });
}

// Broad tone, warm/cool drift and weathering for the large stone spans.
// One small tiling field is read at two unrelated scales and angles in site
// metres, so the sum has no visible period across the 800 m complex.
function macroField() {
  const n=256, rgba=pixels(n), noise=field(5261);
  const contrast=x=>{ const t=clamp((x-.24)/.52); return 255*t*t*(3-2*t); };
  for (let y=0,i=0;y<n;y++) for (let x=0;x<n;x++,i+=4) {
    const u=(x+.5)/n, v=(y+.5)/n;
    const w=u+.05*noise(u,v,7), t=v+.05*noise(v,u,7);
    rgba[i]=contrast(.68*noise(w,t,5)+.32*noise(w,t,13));
    rgba[i+1]=contrast(.7*noise(t+.31,w,4)+.3*noise(t,w+.17,11));
    rgba[i+2]=contrast(.55*noise(w+.43,t,9)+.45*noise(w,t+.61,23));
    rgba[i+3]=255;
  }
  return image('Macro variation',rgba,n);
}

// Deal the blocks of a jointed finish out again. Each one takes its veins from
// another block of the same map, so the joints still meet and a wall never
// shows the same eight stones twice. `seed` separates repeated bays.
// `unmixed` is 1 where all four pixels of a derivative quad lie on one block.
// Elsewhere the shift is dropped, so that ordinary sampling picks the right
// mip level. Explicit gradients would cost a quarter of the frame in the hall.
export const unmixed = /* glsl */`
  float unmixed(float id) {
    float across=dFdx(id), down=dFdy(id);
    return step(abs(across)+abs(down)+abs(dFdy(across)),0.);
  }`;
const blockwork = unmixed+/* glsl */`
  vec2 blockHash(vec2 uv, float seed) {
    vec3 q=fract(vec3(floor(uv*vec2(2.,4.)).xyx+seed*vec3(17.,31.,53.))*vec3(.1031,.1030,.0973));
    q+=dot(q,q.yzx+33.33);
    return fract((q.xx+q.yz)*q.zy);
  }
  vec2 blockShift(vec2 pick) { return floor(pick*vec2(2.,4.))*vec2(.5,.25); }
  vec3 blockTone(vec2 pick) {
    return 1.+(pick.x-.5)*.085+(pick.y-.5)*vec3(.040,.004,-.052);
  }`;

// Match the shared stone finishes, not mesh names, so walls, roof decks,
// courtyard and hall floors stay continuous where they meet. The broad drift
// is clamped to 6% per channel in display space, hence the 2.2 exponent on
// linear albedo. Applied linearly it falls below 2% after tone mapping.
//
// Three scales are blended: the drift at 173 and 41 m, the finish's own map
// with its blocks shuffled, and a turned micro layer of 0.6 m.
//
// `zones` lists [group, floor levels, soiling, outdoors]. The first group that
// holds a mesh decides where its walls meet a floor. The Haram is washed many
// times a day, so interiors and the Mataf stay far cleaner than the street.
const STONES={
  // [repeats of the micro layer, its relief, its scuffing]
  paving:[13,.045,.085], marble:[6,.050,.085], limestone:[6,.30,.10], granite:[6,.08,.13], outcrop:[3.7,.42,.12]
};
let macro;
const macroMap=()=>macro ??= {value:macroField()};
export function varyLargeSurfaces(scene, zones=[]) {
  const place=new Map();
  for (const zone of zones) zone[0]?.traverse(mesh=>{
    if (mesh.material && !place.has(mesh.material)) place.set(mesh.material,zone);
  });
  const map=macroMap(), fine={value:micro('stone')}, done=new Set();
  scene.traverse(({material:m})=>{
    const [kind,tail]=(m?.roughnessMap?.name||'').split(' • '), look=tail==='ORM' && STONES[kind];
    if (!m?.isMeshStandardMaterial || !look || done.has(m)) return;
    done.add(m);
    const compile=m.onBeforeCompile;
    const [,floors=[0],soiling=0,outdoors=false]=place.get(m)||[];
    const foot=floors.map(y=>`siteFloor=vSiteY>${(y-.06).toFixed(3)}?${y.toFixed(3)}:siteFloor;`).join(' ');
    const blocks=kind!=='paving' && kind!=='outcrop', [repeats,depth,scuffing]=look, perBay=blocks && !m.userData.siteUv;
    const key=m.customProgramCacheKey()+'-macro-'+kind+floors.join()+soiling+outdoors+perBay;
    m.customProgramCacheKey=()=>key;
    m.onBeforeCompile=function(shader,renderer) {
      compile.call(this,shader,renderer);
      shader.uniforms.macroMap=map;
      shader.uniforms.microMap=fine;
      // An oblique projection has no degenerate wall or floor orientation
      // and needs no triplanar blend.
      shader.vertexShader='varying vec2 vMacro; varying float vSiteY; flat varying float vBay;\n'+shader.vertexShader.replace('#include <project_vertex>',`
        #include <project_vertex>
        vec4 macroPoint=vec4(transformed,1.);
        vBay=0.;
        #ifdef USE_INSTANCING
          macroPoint=instanceMatrix*macroPoint;
          ${perBay ? 'vBay=floor(fract(dot(instanceMatrix[3].xyz,vec3(.1373,.3119,.2171)))*64.);' : ''}
        #endif
        macroPoint=modelMatrix*macroPoint;
        vSiteY=macroPoint.y;
        vMacro=vec2(dot(macroPoint.xyz,vec3(.83,.22,-.51)),dot(macroPoint.xyz,vec3(.39,.71,.58)));`);
      let source=shader.fragmentShader;
      if (blocks) {
        // The Mas’a blocks sample their own finish and apply the shift there.
        source=source.replace('#include <map_fragment>',`
          vec2 pick=blockHash(vMapUv,vBay), stoneUv=vMapUv+blockShift(pick)*unmixed(pick.x);
          diffuseColor.rgb*=texture2D(map,stoneUv).rgb*blockTone(pick);`)
          .replace('#include <roughnessmap_fragment>',`
          vec4 texelRoughness=texture2D(roughnessMap,stoneUv);
          float roughnessFactor=roughness*texelRoughness.g;`)
          .replace('#include <normal_fragment_maps>',`
          vec3 mapN=texture2D(normalMap,stoneUv).xyz*2.-1.;
          normal=normalize(tbn*vec3(mapN.xy*normalScale,mapN.z));`);
      }
      shader.fragmentShader='uniform sampler2D macroMap,microMap; varying vec2 vMacro; varying float vSiteY; flat varying float vBay;\n'+
        (blocks ? blockwork : '')+source.replace('#include <color_fragment>',`
        #include <color_fragment>
        vec3 broad=texture2D(macroMap,vMacro/173.).rgb;
        vec3 local=texture2D(macroMap,mat2(.788,.616,-.616,.788)*vMacro/41.+.37).rgb;
        // Beyond a few metres the micro layer is finer than a pixel. It fades
        // to its mean there.
        vec2 fineUv=mat2(.87,.49,-.49,.87)*vMapUv*${repeats.toFixed(1)};
        float fineNear=1.-smoothstep(.025,.05,max(length(dFdx(fineUv)),length(dFdy(fineUv))));
        vec4 fineStone=mix(vec4(.5,.5,.5,.09),texture2D(microMap,fineUv),fineNear);
        vec2 drift=(.62*broad.rg+.38*local.rg)*2.-1.;
        float wear=smoothstep(.52,.92,.45*broad.b+.55*local.b);
        diffuseColor.rgb*=pow(1.+clamp(.056*drift.x+.030*drift.y*vec3(1.,.08,-1.)
          -.030*wear*vec3(.75,.95,1.2),-.06,.06),vec3(2.2));
        diffuseColor.rgb*=1.-${(scuffing*.55).toFixed(3)}*(fineStone.b-.5);
        // Faces that stand up collect dust where they meet the ground, in an
        // uneven band 0.6 to 1.2 m high. Lying slabs carry the traffic wear.
        float standing=1.-smoothstep(.30,.72,abs(dot(normalize(vNormal),viewMatrix[1].xyz)));
        float siteFloor=-99.; ${foot}
        float skirt=1.-smoothstep(0.,mix(.6,1.2,local.g),vSiteY-siteFloor);
        float soil=standing*skirt*(.45+.55*local.r)*(.72+.56*fineStone.b)*${soiling.toFixed(3)};
        ${outdoors ? `// Run-off leaves faint vertical lines under the copings.
        float line=texture2D(macroMap,vec2(vMacro.x/7.3,vSiteY/83.)).b;
        soil+=standing*smoothstep(.55,.90,line)*.16*(.4+.6*broad.r);` : ''}
        // Settled dust tans pale marble and greys dark granite alike.
        diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.30,.235,.165)*(.6+.8*local.g),soil);
        // Irregular re-honed or replaced patches, about 4 to 9 m across.
        float patchy=texture2D(macroMap,mat2(.6,.8,-.8,.6)*vMacro/57.+.13).b;
        float renewed=smoothstep(.50,.56,patchy);
        diffuseColor.rgb*=pow(1.+(1.-standing)*(.050*renewed-.025),2.2);
        // Rings where washing water dried, in some places more than others.
        float dried=fineStone.a*${outdoors ? '(.35+.65*smoothstep(.35,.7,local.b))' : '.16*smoothstep(.5,.8,local.b)'}*(1.-.6*standing);
        diffuseColor.rgb*=1.+.030*dried;`)
        // Paths are worn smoother than the untouched stone beside them. Micro
        // scuffs and dried water break up every reflection.
        .replace('#include <metalnessmap_fragment>',`
        roughnessFactor=clamp(roughnessFactor*(1.+(1.-standing)*(.16*(1.-broad.g)-.13*wear-.05*renewed))+.30*soil
          +${scuffing.toFixed(3)}*(fineStone.b-.5)+.11*dried,.05,1.);
        #include <metalnessmap_fragment>`)
        .replace('#include <emissivemap_fragment>',`
        #ifdef USE_NORMALMAP_TANGENTSPACE
          if(fineNear>0.) normal=normalize(normal+tbn*vec3(fineStone.rg*2.-1.,0.)*${depth.toFixed(3)});
        #endif
        #include <emissivemap_fragment>`);
    };
  });
  return done.size;
}

// Grain, patina and rubbed edges for the metal fittings. They are projected
// along the main axis of each part in its own metres, since the UVs of the
// fittings run from 0 to 1 whatever their size. Nothing depends on the world
// position, so the marks turn with the revolving doors.
export function finishFittings(scene) {
  const grain={value:micro('metal')}, done=new Set();
  scene.traverse(({material:m})=>{
    if (!m?.isMeshStandardMaterial || done.has(m) || m.transparent) return;
    if (!/^(Drawn|Cast) metal/.test(m.roughnessMap?.name||'')) return;
    done.add(m);
    // Steel and gold plate are kept clean. Brass and bronze are left to age.
    const {r,b}=m.color, age=b>.75*r ? .16 : m.metalness>=.94 ? .34 : .62, rim=m.roughnessMap.name.startsWith('Drawn') && !m.map;
    const compile=m.onBeforeCompile, key=m.customProgramCacheKey()+'-fitting-'+age+rim;
    m.customProgramCacheKey=()=>key;
    m.onBeforeCompile=function(shader,renderer) {
      compile.call(this,shader,renderer);
      shader.uniforms.fittingMap=grain;
      shader.vertexShader='varying vec3 vPart;\n'+shader.vertexShader.replace('#include <project_vertex>',`
        #include <project_vertex>
        vPart=position;
        #ifdef USE_INSTANCING
          vPart*=vec3(length(instanceMatrix[0].xyz),length(instanceMatrix[1].xyz),length(instanceMatrix[2].xyz));
        #endif`);
      shader.fragmentShader='uniform sampler2D fittingMap; varying vec3 vPart;\n'+shader.fragmentShader
        .replace('#include <color_fragment>',`
        #include <color_fragment>
        // The face each pixel lies on comes from its own slope, which saves the
        // chandeliers a second varying on every vertex.
        vec3 partX=dFdx(vPart), partY=dFdy(vPart), partAxis=abs(cross(partX,partY));
        vec2 partUv=(partAxis.y>max(partAxis.x,partAxis.z) ? vPart.xz : partAxis.x>partAxis.z ? vPart.zy : vPart.xy)*4.1;
        vec2 partDx=dFdx(partUv), partDy=dFdy(partUv);
        float partSpan=4.1*max(length(partX),length(partY));
        float partNear=1.-smoothstep(.03,.07,partSpan);
        vec4 fitting=mix(vec4(.5,.5,.32,.5),texture2D(fittingMap,partUv),partNear);
        float bright=0.;
        ${rim ? `// The last 4 mm of a flat face or a turned rim is rubbed bright.
        vec2 border=min(vRoughnessMapUv,1.-vRoughnessMapUv), perPixel=max(fwidth(vRoughnessMapUv),vec2(1e-6));
        border=border/perPixel*length(fwidth(vPart))*.7;
        vec2 rubbed=(1.-smoothstep(.0015,.0045,border))*step(vec2(0.),border)*min(vec2(1.),.004/max(length(fwidth(vPart)),1e-5));
        bright=max(rubbed.y,rubbed.x*(1.-step(1e-4,length(fwidth(vNormal)))));` : ''}
        // Undersides are never wiped, so they darken first.
        float under=clamp(.5-.8*dot(normalize(vNormal),viewMatrix[1].xyz),0.,1.);
        float patina=${age.toFixed(2)}*fitting.b*(.45+.75*under)*(1.-bright);
        diffuseColor.rgb*=mix(vec3(1.),vec3(.52,.44,.36),patina)*(1.+.22*bright+.05*(fitting.a-.5));`)
        .replace('#include <metalnessmap_fragment>',`
        roughnessFactor=clamp(roughnessFactor+.24*patina+.17*(fitting.a-.5)-.07*bright,.07,1.);
        #include <metalnessmap_fragment>`)
        .replace('#include <emissivemap_fragment>',`
        vec3 q0=dFdx(-vViewPosition), q1=dFdy(-vViewPosition);
        if(partNear>0.) {
          // Tangent frame of the projection, as in normalmap_pars_fragment.
          vec3 a1=cross(q1,normal), a0=cross(normal,q0);
          vec3 T=a1*partDx.x+a0*partDy.x, B=a1*partDx.y+a0*partDy.y;
          float frame=max(dot(T,T),dot(B,B));
          vec2 tilt=(fitting.rg*2.-1.)*.13;
          if(frame>0.) normal=normalize(normal+(T*tilt.x+B*tilt.y)*inversesqrt(frame));
        }
        #include <emissivemap_fragment>`);
    };
  });
  return done.size;
}

// Knees, feet and foreheads press the pile flat in the same places of every
// prayer space, and the vacuum leaves broad lanes of leaning nap.
export function wornCarpet(material) {
  const map=macroMap(), compile=material.onBeforeCompile;
  material.customProgramCacheKey=()=>'worn-carpet';
  material.onBeforeCompile=function(shader,renderer) {
    compile.call(this,shader,renderer);
    shader.uniforms.pileMap=map;
    shader.vertexShader='varying vec2 vPile;\n'+shader.vertexShader.replace('#include <project_vertex>',`
      #include <project_vertex>
      vec4 carpetPoint=vec4(transformed,1.);
      #ifdef USE_INSTANCING
        carpetPoint=instanceMatrix*carpetPoint;
      #endif
      vPile=(modelMatrix*carpetPoint).xz;`);
    shader.fragmentShader='uniform sampler2D pileMap; varying vec2 vPile;\n'+shader.fragmentShader
      .replace('#include <color_fragment>',`
      #include <color_fragment>
      vec3 tread=texture2D(pileMap,vPile/19.).rgb;
      vec2 spot=fract(vMapUv*vec2(4.,1.));
      float pressed=exp(-pow((spot.y-.20)/.085,2.))+.8*exp(-pow((spot.y-.52)/.07,2.));
      pressed*=exp(-pow((spot.x-.5)/.27,2.))*smoothstep(.22,.62,tread.r);
      float lane=smoothstep(.40,.60,texture2D(pileMap,vPile.yx/vec2(23.,5.3)+.21).g);
      // Light reaches the tips of the tufts, not their roots. Flattened or
      // leaning nap shows more of its sides, so it reads paler.
      float tips=(texture2D(roughnessMap,vRoughnessMapUv).r-.85)/.15;
      diffuseColor.rgb*=(1.11+.34*tips)*(1.+.26*pressed+.20*(lane-.5)+.16*(tread.g-.5));`)
      .replace('#include <metalnessmap_fragment>',`
      roughnessFactor=clamp(roughnessFactor-.13*pressed+.05*(lane-.5),.5,1.);
      #include <metalnessmap_fragment>`);
  };
  return material;
}
