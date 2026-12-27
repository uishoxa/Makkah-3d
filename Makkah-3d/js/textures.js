import * as THREE from 'three';

// One cache for the life of the viewer. All outputs are mipmapped CanvasTextures
// so the GLB exporter can also read their exact texels without a GPU readback.
const cache = new Map();
let anisotropy = 1;
let probe;
export function initTextures(renderer) {
  anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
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

function stone(kind) {
  const marble = kind==='marble' || kind==='paving';
  const granite = kind==='granite';
  const rock = kind==='outcrop', paving=kind==='paving';
  const jointed = !rock && !paving;
  const n = paving ? 1536 : marble ? 1024 : rock ? 768 : 512;
  const noise=field(rock ? 2127 : granite ? 726 : marble ? 419 : 85);
  const random=seeded(91324);
  // Full resolution for veining. Polish varies slowly and grout is
  // evaluated in metres in the paving shaders, so only sample the centre
  // of each 3x3 block for the polish maps.
  const size = paving ? n/3 : n;
  const rgb=pixels(n), orm=pixels(size), h=new Float32Array(size*size);
  // Use the same joint profile for colour, depth, occlusion and finish.
  const pitch = 2;
  function edge(x) { return Math.abs(x-Math.round(x)); }
  for (let y=0,k=0;y<n;y++) for(let x=0;x<n;x++,k++) {
    const i=k*4, u=(x+.5)/n, v=(y+.5)/n;
    const d=jointed ? Math.min(edge(u*pitch),.5*edge(v*pitch*2)) : 1;
    const gap=clamp(1.45-d*385), bevel=clamp(1-d*130);
    const unit=jointed ? noise(Math.floor(u*pitch)/pitch,Math.floor(v*pitch*2)/(pitch*2),pitch,2*pitch)-.5 : 0;
    const dust=random()-.5, cloud=noise(u,v,6)-.5;
    let r,g,b,height,rough,cavity=0;
    if (marble) {
      // Two calcite fronts share a folded path. A secondary branch separates
      // from the first, thins, and fades within the mineral cloud.
      const warp=cloud*.29+.087*(noise(u,v,17)-.5)+.029*(noise(u,v,53)-.5)+.009*(noise(u,v,157)-.5);
      const path=u+v+warp, bend=v-warp*.54;
      const flow=noise(path,bend,5,3)-.49;
      const branch=noise(u,v,8,4);
      const t=flow/(.013+.028*branch);
      const fork=(flow+.33*Math.max(0,branch-.32))/.017;
      const vein=.78*(.36+branch)*(.52+noise(u,v,92))*(31/(1+t*t)+12/(1+.045*t*t)+21*branch/(1+fork*fork));
      const tone=242+cloud*16+unit*13-vein+dust*7;
      r=tone-2; g=tone; b=tone+1+vein*.064;
      // Mineral lines are flush. Only the lap of the polishing wheel, fine
      // abrasions and the rolled edges contribute to the normal.
      const lap=noise(u,v,9,184)-.5;
      height=.019*lap+.012*dust+.026*cloud;
      rough=.171+.054*lap+.025*dust+.014*cloud;
    } else if (rock) {
      const fold=noise(u+.16*cloud,v,9,6);
      const seam=noise(u-v+.26*fold,v,17,13)+.12*(noise(u,v,79)-.5)-.52;
      const split=1/(1+seam*seam*1150);
      const grit=noise(u,v,188)-.5, mica=random()**8;
      const tone=218+28*cloud+21*(fold-.5)+33*grit+24*dust+16*mica-39*split;
      r=tone+6; g=tone; b=tone-8+10*grit;
      height=2.8*fold+.49*(noise(u,v,43)-.5)+.21*grit+.107*dust-.57*split;
      rough=.88+.05*grit+.043*dust+.04*split-.05*mica;
      cavity=.22*split;
    } else if (granite) {
      // Interlocking pale feldspar, translucent quartz and dark biotite.
      const feldspar=clamp((noise(u+.06*cloud,v,78,104)-.65)*7);
      const quartz=clamp((noise(u,v,189)-.66)*6);
      const mica=clamp((.26-noise(u,v,225,201))*7);
      const crystal=.65*feldspar+.58*quartz-.52*mica;
      const tone=133+31*cloud+68*crystal+36*dust;
      r=tone+5*feldspar; g=tone; b=tone+3-8*feldspar;
      height=.043*crystal+.024*dust;
      rough=.34-.10*quartz-.044*feldspar+.056*mica+.05*dust;
    } else {
      const bed=noise(u+.15*cloud,v+.031*cloud,6,56)-.5;
      const pore=clamp((noise(u,v,183)-.73)*5+ dust*.48);
      const tone=244+16*cloud+16*bed+unit*17+dust*11-33*pore;
      r=tone+3; g=tone; b=tone-6-4*bed;
      height=.11*bed+.04*dust-.21*pore;
      rough=.861+.056*bed+.044*dust+.067*pore;
      cavity=.12*pore;
    }
    const tint=1-(marble ? .32 : .26)*gap-.056*bevel;
    rgb[i]=tint*r; rgb[i+1]=tint*g; rgb[i+2]=tint*b; rgb[i+3]=255;
    if(paving && (x%3!==1 || y%3!==1)) continue;
    const dst=paving ? ((y-1)*size+x-1)/3 : k;
    h[dst]=height-.39*bevel-.1*gap;
    orm[4*dst]=255*(1-cavity-.19*gap-.047*bevel);
    orm[4*dst+1]=255*(rough+(marble ? .68-rough : .93-rough)*gap);
    orm[4*dst+3]=255;
  }
  const base=image(kind,rgb,n,true);
  if(paving) base.repeat.setScalar(1/8);
  return layers(kind,base,h,orm,rock?1.65:1,!paving);
}

// Keep the existing artwork and every row/atlas UV. The actual laid threads
// define the metal boundary. Never use an independently generated stencil.
function cloth(kind, map) {
  if (kind==='brocade') return brocade(map);
  const silk=kind==='silk';
  const n=silk?1024:512, ctx=canvas(n);
  ctx.drawImage(map.image,0,0,n,n);
  const src=ctx.getImageData(0,0,n,n).data;
  const orm=pixels(n), h=new Float32Array(n*n);
  const random=seeded(721);
  for(let y=0,k=0;y<n;y++) for(let x=0;x<n;x++,k++) {
    const i=k*4, fiber=random()-.5;
    const rib=((x+y)&1) ? ((x+y)&2 ? -1 : 1) : 0, weft=(y%4<2?1:-1)*(x%2?1:-1);
    if(silk) {
      const motif=clamp((src[i]-72)/155);
      h[k]=.27*motif+.034*rib+.033*fiber;
      orm[i]=255; orm[i+1]=255*(.922-.033*motif+.023*fiber+.01*rib);
    } else {
      const nap=Math.sin(TAU*y/8)*(.55+.23*weft)+.25*rib+.38*fiber;
      h[k]=.084*nap+.028*weft+.041*src[i+1]/255;
      orm[i]=255; orm[i+1]=255*(.935+.023*nap+.01*fiber);
    }
    orm[i+3]=255;
  }
  return layers(kind,map,h,orm,1.45,false);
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
    const winding=.075*Math.sin(TAU*(x+.5*y)/5)+.062*(random()-.5), i=4*k;
    lay[k]=mask*(.56+winding);
    orm[i]=255;
    orm[i+1]=255*(.92+mask*(.285+.35*winding-.92));
    orm[i+2]=255*.987*mask;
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

// Planished silver: shallow round hammer marks that overlap at random.
function hammered() {
  const n=512, cells=26, random=seeded(2903), h=new Float32Array(n*n), orm=pixels(n), rgb=pixels(n);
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
  const n=1024, noise=field(8311), random=seeded(451), h=new Float32Array(n*n/4), orm=pixels(n/2), rgb=pixels(n);
  for(let y=0,k=0;y<n;y++) for(let x=0;x<n;x++,k++) {
    const u=x/n, v=y/n, grain=random()-.5, cloud=noise(u,v,4), fold=.30*cloud+.07*noise(u,v,13)+.02*noise(u,v,41);
    const drift=noise(u+v+fold,v-u+fold,3,4)-.5, thin=noise(u+fold*1.3,v+u,5,3)-.5;
    const soft=1/(1+drift*drift*420), fine=clamp(noise(u,v,8)*1.6-.45)/(1+thin*thin*9000);
    const sugar=clamp((noise(u,v,211)-.62)*2.4), tone=243+9*(cloud-.5)-17*soft*noise(u,v,9)-30*fine+5*grain+3*sugar;
    rgb.set([tone+1,tone-1-1.5*fine,tone-5-9*fine,255],4*k);
    if((x|y)&1) continue;
    const i=(y/2)*(n/2)+x/2;
    h[i]=.05*noise(u,v,23)+.018*sugar+.012*grain;
    orm.set([255,255*(.93+.06*(noise(u,v,17)-.5)+.03*grain-.04*sugar),0,255],4*i);
  }
  return layers('thassos',image('thassos',rgb,n,true),h,orm,1.1,false);
}

function brushed() {
  const n=256, orm=pixels(n), random=seeded(683);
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

// Match the shared stone finishes, not mesh names, so walls, roof decks,
// courtyard and hall floors stay continuous where they meet. The sum is
// clamped to 6% per channel in display space, hence the 2.2 exponent on
// linear albedo. Applied linearly it falls below 2% after tone mapping.
//
// `zones` lists [group, floor levels, soiling, outdoors]. The first group that
// holds a mesh decides where its walls meet a floor. The Haram is washed many
// times a day, so interiors and the Mataf stay far cleaner than the street.
export function varyLargeSurfaces(scene, zones=[]) {
  const place=new Map();
  for (const zone of zones) zone[0]?.traverse(mesh=>{
    if (mesh.material && !place.has(mesh.material)) place.set(mesh.material,zone);
  });
  const stones=new Set(['paving','marble','limestone','granite'].map(k=>k+' • ORM'));
  const map={value:macroField()}, done=new Set();
  scene.traverse(({material:m})=>{
    if (!m?.isMeshStandardMaterial || !stones.has(m.roughnessMap?.name) || done.has(m)) return;
    done.add(m);
    const compile=m.onBeforeCompile;
    const [,floors=[0],soiling=0,outdoors=false]=place.get(m)||[];
    const foot=floors.map(y=>`siteFloor=vSiteY>${(y-.06).toFixed(3)}?${y.toFixed(3)}:siteFloor;`).join(' ');
    const key=m.customProgramCacheKey()+'-macro-'+floors.join()+soiling+outdoors;
    m.customProgramCacheKey=()=>key;
    m.onBeforeCompile=function(shader,renderer) {
      compile.call(this,shader,renderer);
      shader.uniforms.macroMap=map;
      // An oblique projection has no degenerate wall or floor orientation
      // and needs no triplanar blend.
      shader.vertexShader='varying vec2 vMacro; varying float vSiteY;\n'+shader.vertexShader.replace('#include <project_vertex>',`
        #include <project_vertex>
        vec4 macroPoint=vec4(transformed,1.);
        #ifdef USE_INSTANCING
          macroPoint=instanceMatrix*macroPoint;
        #endif
        macroPoint=modelMatrix*macroPoint;
        vSiteY=macroPoint.y;
        vMacro=vec2(dot(macroPoint.xyz,vec3(.83,.22,-.51)),dot(macroPoint.xyz,vec3(.39,.71,.58)));`);
      shader.fragmentShader='uniform sampler2D macroMap; varying vec2 vMacro; varying float vSiteY;\n'+shader.fragmentShader.replace('#include <color_fragment>',`
        #include <color_fragment>
        vec3 broad=texture2D(macroMap,vMacro/173.).rgb;
        vec3 local=texture2D(macroMap,mat2(.788,.616,-.616,.788)*vMacro/41.+.37).rgb;
        vec2 drift=(.62*broad.rg+.38*local.rg)*2.-1.;
        float wear=smoothstep(.52,.92,.45*broad.b+.55*local.b);
        diffuseColor.rgb*=pow(1.+clamp(.056*drift.x+.030*drift.y*vec3(1.,.08,-1.)
          -.030*wear*vec3(.75,.95,1.2),-.06,.06),vec3(2.2));
        // Faces that stand up collect dust where they meet the ground, in an
        // uneven band 0.6 to 1.2 m high. Lying slabs carry the traffic wear.
        float standing=1.-smoothstep(.30,.72,abs(dot(normalize(vNormal),viewMatrix[1].xyz)));
        float siteFloor=-99.; ${foot}
        float skirt=1.-smoothstep(0.,mix(.6,1.2,local.g),vSiteY-siteFloor);
        float soil=standing*skirt*(.45+.55*local.r)*${soiling.toFixed(3)};
        ${outdoors ? `// Run-off leaves faint vertical lines under the copings.
        float line=texture2D(macroMap,vec2(vMacro.x/7.3,vSiteY/83.)).b;
        soil+=standing*smoothstep(.55,.90,line)*.16*(.4+.6*broad.r);` : ''}
        // Settled dust tans pale marble and greys dark granite alike.
        diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.30,.235,.165)*(.6+.8*local.g),soil);
        // Irregular re-honed or replaced patches, about 4 to 9 m across.
        float patchy=texture2D(macroMap,mat2(.6,.8,-.8,.6)*vMacro/57.+.13).b;
        float renewed=smoothstep(.50,.56,patchy);
        diffuseColor.rgb*=pow(1.+(1.-standing)*(.050*renewed-.025),2.2);`)
        // Paths are worn smoother than the untouched stone beside them.
        .replace('#include <metalnessmap_fragment>',`
        roughnessFactor=clamp(roughnessFactor*(1.+(1.-standing)*(.16*(1.-broad.g)-.13*wear-.05*renewed))+.30*soil,.05,1.);
        #include <metalnessmap_fragment>`);
    };
  });
  return done.size;
}
