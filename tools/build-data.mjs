// 地形／圖資烘焙腳本（網站執行時不需要；僅供重製 data/ 之用）
// 用法：node tools/build-data.mjs <raw 資料夾>
// raw 內需有 dem/13_x_y.png（AWS Terrain Tiles, terrarium）、dl/osm.json、dl/osm2.json（Overpass out tags geom）、
// img/near.jpg、img/far.jpg（EOX s2cloudless 2016）、npm/node_modules/{pngjs,sharp}
import fs from 'node:fs';import path from 'node:path';import {createRequire} from 'node:module';import {fileURLToPath} from 'node:url';
const raw=path.resolve(process.argv[2]),out=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'../data');
const rq=createRequire(raw+'/npm/x.js'),{PNG}=rq('pngjs'),sharp=rq('sharp');
const LON0=120.642,LAT0=22.527,KX=102850,KZ=110750;
const toX=lon=>(lon-LON0)*KX,toZ=lat=>-(lat-LAT0)*KZ,toLon=x=>x/KX+LON0,toLat=z=>-z/KZ+LAT0;
/* ---------- DEM ---------- */
const n=2**13,T={};for(const f of fs.readdirSync(raw+'/dem')){const [,x,y]=f.replace('.png','').split('_');T[x+'_'+y]=PNG.sync.read(fs.readFileSync(raw+'/dem/'+f))}
const px=(X,Y)=>{const t=T[(X>>8)+'_'+(Y>>8)];if(!t)return 0;const i=((Y&255)*256+(X&255))*4;return t.data[i]*256+t.data[i+1]+t.data[i+2]/256-32768};
function elev(lat,lon){const r=lat*Math.PI/180;const X=(lon+180)/360*n*256-.5,Y=(1-Math.log(Math.tan(r)+1/Math.cos(r))/Math.PI)/2*n*256-.5;const a=Math.floor(X),b=Math.floor(Y),u=X-a,v=Y-b;return(px(a,b)*(1-u)+px(a+1,b)*u)*(1-v)+(px(a,b+1)*(1-u)+px(a+1,b+1)*u)*v}
const osm=JSON.parse(fs.readFileSync(raw+'/dl/osm.json')).elements,osm2=JSON.parse(fs.readFileSync(raw+'/dl/osm2.json')).elements;
const way=id=>osm.find(e=>e.id===id);const P=g=>g.map(p=>[toX(p.lon),toZ(p.lat)]);
const dist=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1]);
function chaikin(p,k=2){for(;k--;){const q=[p[0]];for(let i=0;i<p.length-1;i++){const a=p[i],b=p[i+1];q.push([a[0]*.75+b[0]*.25,a[1]*.75+b[1]*.25],[a[0]*.25+b[0]*.75,a[1]*.25+b[1]*.75])}q.push(p.at(-1));p=q}return p}
function resample(p,step){let L=[0];for(let i=1;i<p.length;i++)L.push(L[i-1]+dist(p[i-1],p[i]));const tot=L.at(-1),m=Math.max(2,Math.round(tot/step)),r=[];let j=0;for(let k=0;k<=m;k++){const s=tot*k/m;while(j<p.length-2&&L[j+1]<s)j++;const t=(s-L[j])/((L[j+1]-L[j])||1);r.push([p[j][0]+(p[j+1][0]-p[j][0])*t,p[j][1]+(p[j+1][1]-p[j][1])*t])}return{p:r,len:tot}}
const smooth=(a,b,x)=>{x=Math.min(1,Math.max(0,(x-a)/(b-a)));return x*x*(3-2*x)};
/* ---------- 二峰圳主線 ---------- */
const order=[1304207098,375032090,1304207039,1304207038,1304207095,1304207096,1304207094,1304207092,1304207084,1304207083,1304207068,1304207070,1304207069,1304207073,1304207072,1304207071,1304207075,1304207074,1304207077,1304207076,1304207079,1304207078,1304207081,1304207080,1304206956,1304206955,1304207082];
let pts=[],marks=[],acc=0;
for(const id of order){const g=P(way(id).geometry);let l=0;for(let i=1;i<g.length;i++)l+=dist(g[i-1],g[i]);marks.push([acc,acc+l,way(id).tags.tunnel?1:0]);acc+=l;pts.push(...(pts.length?g.slice(1):g))}
const rs=resample(chaikin(pts,2),6),scale=rs.len/acc;const CL=rs.len;
const typeAt=s=>{s/=scale;for(const m of marks)if(s<=m[1])return m[2];return 0};
const TUN=514*scale;const canalY=s=>s<TUN?105.6-1.6*s/TUN:104-(104-87.5)*(s-TUN)/(CL-TUN);
const canal=rs.p.map((p,i)=>{const s=i*CL/(rs.p.length-1);return[+p[0].toFixed(1),+p[1].toFixed(1),+canalY(s).toFixed(2),typeAt(s)]});
/* ---------- 幹線（分水工之後） ---------- */
const chain=ids=>{let p=[];for(const i of ids){const g=P(way(i).geometry);p.push(...(p.length?g.slice(1):g))}return p};
const br={xinzhi:chain([1304207019,1304207018,1304206977,1304206976,1304206979,1304206958,1304206957,1349921880]),
 jiazuo:[...chain([1304207017,1304207016,1304206987,1304206986,1304206989,1304206988]),[toX(120.6196),toZ(22.52785)],[toX(120.618),toZ(22.52852)],[toX(120.6125),toZ(22.5291)]],
 nanan:chain([1304207015,1304207014,1304207013,1304207011,1304207010])};
{const e=[toX(120.6128),toZ(22.5168)];br.nanan.push(e)}
/* ---------- 河川 ---------- */
const clip=g=>g.filter(p=>p[0]>-3900&&p[0]<3300&&p[1]>-2300&&p[1]<2100);
const main=clip(P(way(228773781).geometry));
const prof=(p,ys)=>{ys.sort((a,b)=>a[0]-b[0]);return p.map(q=>{const x=q[0];let y=ys[0][1];if(x>=ys.at(-1)[0])y=ys.at(-1)[1];else for(let i=0;i<ys.length-1;i++)if(x>=ys[i][0]&&x<=ys[i+1][0])y=ys[i][1]+(ys[i+1][1]-ys[i][1])*(x-ys[i][0])/(ys[i+1][0]-ys[i][0]);return y})};
const mkRiver=(p,name,w,f)=>{const r=resample(chaikin(p,3),14).p;const y=f(r);return{name,w,pts:r.map((q,i)=>[+q[0].toFixed(1),+q[1].toFixed(1),+y[i].toFixed(2)])}};
const byArc=(y0,y1)=>r=>{return r.map((_,i)=>y0+(y1-y0)*i/(r.length-1))};
const mx=toX;
const rMain=mkRiver(main,'林邊溪',34,r=>{let s=[0];for(let i=1;i<r.length;i++)s.push(s[i-1]+dist(r[i-1],r[i]));return s.map(v=>{const K=[[0,120],[330,116.5],[520,114],[780,110.5],[1350,103],[1900,97],[2500,91.5],[3000,86],[3700,79],[4600,71],[6000,60]];for(let i=0;i<K.length-1;i++)if(v<=K[i+1][0])return K[i][1]+(K[i+1][1]-K[i][1])*(v-K[i][0])/(K[i+1][0]-K[i][0]);return 60})});
const up=(id,name,w)=>{const g=clip(P(way(id).geometry));return mkRiver(g,name,w,r=>{const e=r.map(q=>elev(toLat(q[1]),toLon(q[0])));let y=e.slice();y[y.length-1]=120;for(let i=y.length-2;i>=0;i--)y[i]=Math.max(y[i+1]+.12,Math.min(y[i+1]+.45,e[i]));return y})};
const rivers=[rMain,up(220845661,'來社溪',22),up(762580996,'瓦魯斯溪',26)];
/* ---------- 影像與遮罩 ---------- */
const B={lon0:120.606,lon1:120.672,lat0:22.510,lat1:22.546};const x0=toX(B.lon0),x1=toX(B.lon1),z0=toZ(B.lat1),z1=toZ(B.lat0);
const near=await sharp(raw+'/img/near.jpg').raw().toBuffer({resolveWithObject:true});
const pix=(x,z)=>{const u=Math.min(near.info.width-1,Math.max(0,Math.round((x-x0)/(x1-x0)*(near.info.width-1)))),v=Math.min(near.info.height-1,Math.max(0,Math.round((z-z0)/(z1-z0)*(near.info.height-1))));const i=(v*near.info.width+u)*3;return[near.data[i],near.data[i+1],near.data[i+2]]};
const NX=543,NZ=320,dx=(x1-x0)/(NX-1),dz=(z1-z0)/(NZ-1);
const segs=(arr)=>arr;const nearest=(list,x,z)=>{let d=1e9,k=0;for(let i=0;i<list.length;i++){const q=(list[i][0]-x)**2+(list[i][1]-z)**2;if(q<d){d=q;k=i}}return[Math.sqrt(d),k]};
const allR=rivers.flatMap(r=>r.pts.map(p=>[...p,r.w]));
let H=new Float32Array(NX*NZ),G=new Float32Array(NX*NZ);
for(let j=0;j<NZ;j++)for(let i=0;i<NX;i++){const x=x0+i*dx,z=z0+j*dz;let e=0,w=0;for(let a=-1;a<=1;a++)for(let b=-1;b<=1;b++){const k=(a||b)?(a&&b?.5:.75):1;e+=k*elev(toLat(z+b*18),toLon(x+a*18));w+=k}H[j*NX+i]=e/w;
 const [d]=nearest(allR,x,z);const c=pix(x,z);const mxc=Math.max(...c),mn=Math.min(...c);const gray=mxc>62&&(mxc-mn)<34&&c[0]>=c[1]-7?1:0;G[j*NX+i]=d<60?1:(d<260?gray:0)}
for(let k=0;k<2;k++){const g=G.slice();for(let j=1;j<NZ-1;j++)for(let i=1;i<NX-1;i++){let s=0;for(let a=-1;a<=1;a++)for(let b=-1;b<=1;b++)s+=g[(j+a)*NX+i+b];G[j*NX+i]=s/9}}
const WX0=toX(120.65535),WZ=toZ(22.52609);const WA=[.978,-.208]; // 堰軸方向：右岸→左岸（示意）
const uv=(x,z)=>[(x-WX0)*WA[0]+(z-WZ)*WA[1],(x-WX0)*WA[1]-(z-WZ)*WA[0]]; // u 沿堰軸、v 朝上游
const brS=Object.fromEntries(Object.entries(br).map(([k,p])=>[k,resample(chaikin(p,1),8).p]));
const at=(x,z)=>{const u=(x-x0)/dx,v=(z-z0)/dz,a=Math.max(0,Math.min(NX-2,Math.floor(u))),b=Math.max(0,Math.min(NZ-2,Math.floor(v))),f=u-a,g=v-b;return(H[b*NX+a]*(1-f)+H[b*NX+a+1]*f)*(1-g)+(H[(b+1)*NX+a]*(1-f)+H[(b+1)*NX+a+1]*f)*g};
for(let j=0;j<NZ;j++)for(let i=0;i<NX;i++){const x=x0+i*dx,z=z0+j*dz,k=j*NX+i;let h=H[k];
 const[d,q]=nearest(allR,x,z),r=allR[q];
 // 堰堤一帶河床拓平
 const[U,V]=uv(x,z);const pad=smooth(-95,-45,V)*(1-smooth(70,125,V));G[k]=Math.max(G[k],pad*smooth(12,40,U)*(1-smooth(275,315,U)));
 const bed=r[2]+1.0+Math.min(2.2,d*.012)+Math.sin(x*.05)*Math.cos(z*.043)*.35;
 h=h+(bed-h)*smooth(.15,.75,G[k])*(1-smooth(200,330,d));
 if(h<bed)h+=(bed-h)*(1-smooth(120,260,d)); // 河岸不低於河床
 h=h+((r[2]-1.4)-h)*(1-smooth(r[3]*.45,r[3]*.45+16,d));
 {const w=pad*smooth(-30,0,U)*(1-smooth(335,390,U));const t=U>270?116+8*smooth(270,320,U):U<20?118-3*smooth(-10,20,U):115.2+Math.sin(x*.07)*.35;h+=(Math.min(h,t)-h)*w;if(h<t-1.5&&d>18)h+=(t-1-h)*w}
 H[k]=h}
// 圳路整平
for(let j=0;j<NZ;j++)for(let i=0;i<NX;i++){const x=x0+i*dx,z=z0+j*dz,k=j*NX+i;const[d,q]=nearest(canal,x,z);if(d<130){const s=q/(canal.length-1)*CL,top=canal[q][2]+.75;const w=1-smooth(17,q*6<TUN+300?125:85,d);if(s>TUN-25){H[k]+=(top-H[k])*w}else{const m=canal[q][2]+7;if(H[k]<m&&d<40&&G[k]<.3)H[k]+=(m-H[k])*(1-smooth(12,40,d))}}
 const[dr,qr]=nearest(allR,x,z);if(dr<allR[qr][3]*.45+6)H[k]=Math.min(H[k],allR[qr][2]-1)}
const branches={};for(const[k,p]of Object.entries(brS)){let y=87.4;branches[k]=p.map((q,i)=>{const g=at(q[0],q[1]);y=Math.max(y-.12,Math.min(y-.01,g+.4));return[+q[0].toFixed(1),+q[1].toFixed(1),+y.toFixed(2)]})}
for(let j=0;j<NZ;j++)for(let i=0;i<NX;i++){const x=x0+i*dx,z=z0+j*dz,k=j*NX+i;if(x>-1600)continue;for(const b of Object.values(branches)){const[d,q]=nearest(b,x,z);if(d<60)H[k]+=(b[q][2]-.2-H[k])*(1-smooth(15,60,d))}}
// 建物台地
fs.writeFileSync(out+'/near.bin',Buffer.from(Int16Array.from(H,v=>Math.round(v*20)).buffer));
/* 遠景 */
const F={lon0:120.55,lon1:120.80,lat0:22.45,lat1:22.65},FX=257,FZ=223;const fh=new Int16Array(FX*FZ);for(let j=0;j<FZ;j++)for(let i=0;i<FX;i++)fh[j*FX+i]=Math.round(elev(F.lat1+(F.lat0-F.lat1)*j/(FZ-1),F.lon0+(F.lon1-F.lon0)*i/(FX-1))*8);
fs.writeFileSync(out+'/far.bin',Buffer.from(fh.buffer));
/* 道路 */
const cls={primary:9,secondary:9,tertiary:7,unclassified:5.5,residential:5,living_street:4.5,service:3.5,track:3,path:1.6,footway:1.6};
const roads=osm2.filter(e=>e.tags.highway&&cls[e.tags.highway]);
const TW=2048,TH=Math.round(TW*(z1-z0)/(x1-x0)),sx=x=>((x-x0)/(x1-x0)*TW).toFixed(1),sz=z=>((z-z0)/(z1-z0)*TH).toFixed(1),mp=TW/(x1-x0);
const line=(g,w,c,o)=>`<polyline fill="none" stroke-linecap="round" stroke-linejoin="round" stroke="${c}" stroke-opacity="${o}" stroke-width="${(w*mp).toFixed(2)}" points="${g.map(p=>sx(p[0])+','+sz(p[1])).join(' ')}"/>`;
let svg='';for(const r of roads){const g=P(r.geometry),w=cls[r.tags.highway];if(w>3)svg+=line(g,w+3,'#6f7263',.55)}for(const r of roads){const g=P(r.geometry),w=cls[r.tags.highway];svg+=line(g,w,w>3?'#8b8c86':'#94866a',w>3?.95:.6)}
await sharp(raw+'/img/near.jpg').resize(TW,TH,{kernel:'cubic'}).gamma(1.55).modulate({brightness:1.22,saturation:1.18}).composite([{input:Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${TW}" height="${TH}">${svg}</svg>`)}]).jpeg({quality:80}).toFile(out+'/near.jpg');
await sharp(raw+'/img/far.jpg').gamma(1.55).modulate({brightness:1.22,saturation:1.18}).jpeg({quality:80}).toFile(out+'/far.jpg');
await sharp(Buffer.from(Uint8Array.from(G,v=>Math.round(v*255))),{raw:{width:NX,height:NZ,channels:1}}).png().toFile(out+'/gravel.png');
/* 建物：OSM 輪廓＋沿路示意屋 */
const inR=p=>p[0]>x0+40&&p[0]<x1-40&&p[1]>z0+40&&p[1]<z1-40;
const blds=[];for(const b of osm2.filter(e=>e.tags.building)){const g=P(b.geometry);let c=[0,0];g.slice(1).forEach(p=>{c[0]+=p[0]/(g.length-1);c[1]+=p[1]/(g.length-1)});if(!inR(c))continue;let best=[0,0];for(let i=1;i<g.length;i++){const l=dist(g[i],g[i-1]);if(l>best[0])best=[l,Math.atan2(g[i][1]-g[i-1][1],g[i][0]-g[i-1][0])]}const a=best[1],ca=Math.cos(a),sa=Math.sin(a);let u=[1e9,-1e9],v=[1e9,-1e9];for(const p of g){const U=(p[0]-c[0])*ca+(p[1]-c[1])*sa,V=-(p[0]-c[0])*sa+(p[1]-c[1])*ca;u=[Math.min(u[0],U),Math.max(u[1],U)];v=[Math.min(v[0],V),Math.max(v[1],V)]}
 blds.push([+c[0].toFixed(1),+c[1].toFixed(1),+(u[1]-u[0]).toFixed(1),+(v[1]-v[0]).toFixed(1),+a.toFixed(2),1])}
let seed=7;const rnd=()=>(seed=(seed*16807)%2147483647)/2147483647;
const vil=[[toX(120.6493),toZ(22.5280),260],[toX(120.6340),toZ(22.5255),420],[toX(120.6285),toZ(22.5265),430],[toX(120.6622),toZ(22.5262),260],[toX(120.6580),toZ(22.5243),190],[toX(120.6350),toZ(22.5165),300],[toX(120.6224),toZ(22.5387),220],[toX(120.6105),toZ(22.5333),200]];
const canal2=canal.map(p=>p),brAll=Object.values(branches).flat();
for(const r of roads){if(!/residential|living|service|unclassified|tertiary/.test(r.tags.highway))continue;const g=resample(P(r.geometry),13).p;for(let i=1;i<g.length;i++){const a=Math.atan2(g[i][1]-g[i-1][1],g[i][0]-g[i-1][0]);for(const s of[-1,1]){if(rnd()<.3)continue;const o=9+rnd()*4,x=g[i][0]-Math.sin(a)*o*s,z=g[i][1]+Math.cos(a)*o*s;if(!inR([x,z])||!vil.some(v=>Math.hypot(v[0]-x,v[1]-z)<v[2]))continue;if(nearest(canal2,x,z)[0]<16||nearest(allR,x,z)[0]<70)continue;if(brAll.length&&nearest(brAll,x,z)[0]<16)continue;
 if(Math.hypot(x-toX(120.6530),z-toZ(22.5267))<125)continue;const gi=Math.round((z-z0)/dz)*NX+Math.round((x-x0)/dx);if(G[gi]>.35)continue;
 if(blds.some(b=>Math.hypot(b[0]-x,b[1]-z)<(b[2]+b[3])*.3+6))continue;if(roads.some(q=>q!==r&&cls[q.tags.highway]>3&&P(q.geometry).some((p,k,A)=>{if(!k)return 0;const a=A[k-1],L=dist(a,p)||1,t=Math.max(0,Math.min(1,((x-a[0])*(p[0]-a[0])+(z-a[1])*(p[1]-a[1]))/L/L));return Math.hypot(a[0]+(p[0]-a[0])*t-x,a[1]+(p[1]-a[1])*t-z)<8.5})))continue;
 blds.push([+x.toFixed(1),+z.toFixed(1),+(8+rnd()*3).toFixed(1),+(7+rnd()*3).toFixed(1),+a.toFixed(2),0])}}}
const gal=(()=>{const g=resample(chaikin([[WX0,WZ],[1402,10],[1450,-130],[1540,-230],[1600,-330]],2),7);return g.p.slice(0,Math.round(455/7)+1).map(p=>p.map(v=>+v.toFixed(1)))})();
const geo={origin:{lon:LON0,lat:LAT0,kx:KX,kz:KZ},near:{x0,x1,z0,z1,nx:NX,nz:NZ,k:20},far:{x0:toX(F.lon0),x1:toX(F.lon1),z0:toZ(F.lat1),z1:toZ(F.lat0),nx:FX,nz:FZ,k:8},canal,canalLen:+CL.toFixed(1),tunnelLen:+TUN.toFixed(1),branches,rivers,buildings:blds,
 park:P(way(376793357).geometry).map(p=>p.map(v=>+v.toFixed(1))),bridge:P(way(225893414).geometry).map(p=>p.map(v=>+v.toFixed(1))),weir:{x:+WX0.toFixed(1),z:+WZ.toFixed(1),ux:WA[0],uz:WA[1],len:328},gallery:gal,
 roads:roads.filter(r=>cls[r.tags.highway]>=5).map(r=>P(r.geometry).map(p=>p.map(v=>Math.round(v))))};
fs.writeFileSync(out+'/geo.json',JSON.stringify(geo));
console.log('canal',CL,canal.length,'bld',blds.length,Object.fromEntries(Object.entries(branches).map(([k,v])=>[k,[v.length,v.at(-1)]])),rivers.map(r=>[r.name,r.pts.length,r.pts[0],r.pts.at(-1)]));
for(const[a,b]of[[WX0,WZ],[WX0+100,WZ],[WX0+328,WZ],[toX(120.6507),toZ(22.5274)],[toX(120.653),toZ(22.5267)],[toX(120.62529),toZ(22.52708)]])console.log(a.toFixed(0),b.toFixed(0),at(a,b).toFixed(1));
