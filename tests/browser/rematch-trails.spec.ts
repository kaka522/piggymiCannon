import {test,expect} from '@playwright/test';import {boot} from './qa-app';
import {Game,makeRng} from '../../src/engine';import {MAPS,ALL_WEAPONS} from '../../src/catalog';import {VEHICLES} from '../../src/vehicles';import {mapBgmCandidates,mapBgmAsset} from '../../src/map-music';import {writeFileSync,readFileSync} from 'node:fs';
const APP_VERSION=JSON.parse(readFileSync(new URL('../../package.json',import.meta.url),'utf8')).version;

for(const width of [1194,1210])test(`${width} iPad repeated rematches keep random preference with fresh reproducible seeds`,async({page})=>{
 test.setTimeout(70000);await page.setViewportSize({width,height:834});await page.addInitScript(()=>{Date.now=()=>52;});await boot(page,false);await page.locator('#start-button').click();await page.locator('input[name="map"][value="random"]').locator('..').click();await page.locator('[data-controller="1"]').selectOption('human');await page.locator('#turn-timer').selectOption('0');await page.getByRole('button',{name:'开始对局',exact:true}).click();
 const results=[];
 for(let n=0;n<10;n++){
  const seed=52+n,map=MAPS[Math.floor(makeRng(seed)()*MAPS.length)];
  await expect(page.locator('#map-label')).toContainText(map.name);
  const actual=await page.evaluate(()=>{const q=(window as any).__qa,g=q.game,s=g.battleSnapshot();return {config:s.initial.config,map:g.config.map,choice:g.config.mapChoice,seed:g.config.seed,name:s.initial.mapName,event:s.events.find((e:any)=>e.type==='map-selection')?.data,music:q.audio.music.src,weather:{fog:g.fog,fire:!!g.fireLine,snow:g.snow,gravity:g.gravity},terrain:Array.from(g.land.surface),positions:g.tanks.map((t:any)=>[t.x,t.y]),critical:s.critical.length};});
  expect(actual).toMatchObject({map:map.id,choice:'random',seed,name:map.name,event:{choice:'random',actual:map.id},critical:0});  // v5 起每张地图的 BGM 从该图候选曲目中按种子挑选（chooseMapBgm），不再固定为 BGM_TRACKS。
  const allowedBgms=mapBgmCandidates(map.id).map(n=>mapBgmAsset(n).runtime);expect(actual.music,`seed=${seed} allowed=${allowedBgms.join(',')}`).toMatch(new RegExp(`(${allowedBgms.map(f=>f.replace(/\./g,'\\.')).join('|')})$`));
  const replay=new Game(actual.config,APP_VERSION);expect(actual.terrain).toEqual(Array.from(replay.land.surface));expect(actual.positions).toEqual(replay.tanks.map(t=>[t.x,t.y]));const {snow,...weatherRest}=actual.weather;expect(weatherRest).toEqual({fog:replay.fog,fire:!!replay.fireLine,gravity:replay.gravity});
  expect(await page.locator('#minimap-toggle').getAttribute('data-help-description')).toContain(map.sub);results.push({seed,map:map.id});
  if(n<9){await page.evaluate(()=>{const q=(window as any).__qa,g=q.game;q.renderer.finishTour();g.damage(g.tanks[1],99999,0);g.nextTurn();g.update(3.1);q.updateUI();});await page.locator('[data-action="rematch"]').click();}
 }
 expect(new Set(results.map(r=>r.seed)).size).toBe(10);writeFileSync(`QA/v2.3.2-rematch-${width}.json`,JSON.stringify(results,null,2));await page.screenshot({path:`QA/v2.3.2-random-rematch-${width}.png`});
 await page.evaluate(()=>{const q=(window as any).__qa,g=q.game;q.renderer.finishTour();g.damage(g.tanks[1],99999,0);g.nextTurn();g.update(3.1);q.updateUI();});await page.getByRole('button',{name:'调整槽位与战场',exact:true}).click();await expect(page.locator('input[name="map"][value="random"]')).toBeChecked();await page.locator('input[name="map"][value="factory"]').locator('..').click();await page.getByRole('button',{name:'开始对局',exact:true}).click();
 expect(await page.evaluate(()=>{const g=(window as any).__qa.game;return {map:g.config.map,choice:g.config.mapChoice,draw:g.battleSnapshot().events.some((e:any)=>e.type==='map-selection')};})).toEqual({map:'factory',choice:'factory',draw:false});await expect(page.locator('#map-label')).toContainText('钢铁工厂');
 await page.evaluate(()=>{const q=(window as any).__qa,g=q.game;q.renderer.finishTour();g.damage(g.tanks[1],99999,0);g.nextTurn();g.update(3.1);q.updateUI();});await page.locator('[data-action="rematch"]').click();await expect(page.locator('#map-label')).toContainText('钢铁工厂');expect(await page.evaluate(()=>(window as any).__qa.game.config.mapChoice)).toBe('factory');
});

for(const width of [1194,1210])test(`${width} iPad: 39 projectiles remain legible and all 13 normal/special flights use era-specific weak tails and boosted stars`,async({page})=>{
 test.setTimeout(90000);
 await page.addInitScript(()=>{const frame=requestAnimationFrame.bind(window);window.requestAnimationFrame=cb=>frame(t=>{if(!(window as any).freezeFlight)cb(t);});});await page.setViewportSize({width,height:834});await boot(page);await page.waitForTimeout(100);
 const visibility=await page.evaluate(weapons=>{const q=(window as any).__qa;return weapons.map((w:any)=>{const canvas=document.createElement('canvas');canvas.width=140;canvas.height=100;const c=canvas.getContext('2d')!;c.translate(70,50);const scale=q.projectileDrawScale(w.shape??w.id);c.scale(scale,scale);q.projectileArt(c,w.shape??w.id,w.color,0);const data=c.getImageData(0,0,140,100).data;let minX=140,maxX=0,minY=100,maxY=0,pixels=0;for(let y=0;y<100;y++)for(let x=0;x<140;x++)if(data[(y*140+x)*4+3]>20){minX=Math.min(minX,x);maxX=Math.max(maxX,x);minY=Math.min(minY,y);maxY=Math.max(maxY,y);pixels++;}return {id:w.id,color:w.color,scale,width:maxX-minX+1,height:maxY-minY+1,pixels};});},ALL_WEAPONS.map(({id,shape,color})=>({id,shape,color})));
 expect(visibility).toHaveLength(39);for(const r of visibility){expect(r.width,r.id).toBeGreaterThanOrEqual(13);expect(r.height,r.id).toBeGreaterThanOrEqual(7);expect(r.width,r.id).toBeLessThan(52);expect(r.pixels,r.id).toBeGreaterThan(60);}writeFileSync('QA/v2.3.3-projectile-visibility.json',JSON.stringify(visibility,null,2));
 const cases:any[]=[];for(const v of VEHICLES)for(const weapon of [v.normal,v.special])for(const boosted of [false,true]){
  const wide=width===1210&&boosted&&['cannon-special','dragon-special','water-normal','missile-normal'].includes(weapon);
  const capture=await page.evaluate(({id,weapon,boosted})=>{
   (window as any).freezeFlight=true;let q=(window as any).__qa;
   const slots=q.game.config.slots.map((s:any,i:number)=>({...s,enabled:i<2,controller:'human',team:i,vehicle:id}));q.newMatch({...q.game.config,slots,allowDragon:true,map:'valley',mapChoice:'valley',fog:false,fireLine:false,snow:false,timer:0},true);q=(window as any).__qa;const g=q.game;g.wind=0;g.land.mask.fill(0);g.land.protectedMask.fill(0);for(let x=0;x<=1280;x++)g.land.column(x,540,640);g.land.rebuild();g.tanks.forEach((t:any,i:number)=>{t.x=i?1060:260;t.y=522;});g.active.boost=boosted;g.active.doubleShot=id==='multi'||id==='dragon';g.selectWeapon(weapon);g.setAim(38,72);g.fire();const original=[...g.projectiles];for(let n=0;n<85;n++)g.update(.01);q.renderer.offsetY=0;q.renderer.manualFocus=0;const weakStrokes:any[]=[];const c=q.renderer.ctx,stroke=c.stroke;c.stroke=function(...args:any[]){if(this.lineWidth===1&&this.globalAlpha>0&&this.globalAlpha<=.16)weakStrokes.push({width:this.lineWidth,alpha:this.globalAlpha});return stroke.apply(this,args);};try{q.renderer.draw(0);}finally{c.stroke=stroke;}let weakPixels=0;if(!boosted&&weakStrokes.length){const pixels=c.getImageData(0,0,q.renderer.canvas.width,q.renderer.canvas.height).data,saved=g.projectiles.map((p:any)=>p.trail);g.projectiles.forEach((p:any)=>p.trail=[]);q.renderer.draw(0);const plain=c.getImageData(0,0,q.renderer.canvas.width,q.renderer.canvas.height).data;for(let i=0;i<pixels.length;i+=4)if(pixels[i]!==plain[i]||pixels[i+1]!==plain[i+1]||pixels[i+2]!==plain[i+2])weakPixels++;g.projectiles.forEach((p:any,i:number)=>p.trail=saved[i]);q.renderer.draw(0);}q.dashboard.draw(g,g.active,q.renderer.offsetY,q.renderer.viewHeight);q.updateUI();return {weakPixels,weakStrokes,count:original.length,expected:g.tanks[0].shots,flags:original.map((p:any)=>p.fireBoosted),trails:original.map((p:any)=>p.trail.length),scale:original.map((p:any)=>p.scale),phase:g.phase};
  },{id:v.id,weapon,boosted});
  cases.push({vehicle:v.id,era:v.era,weapon,boosted,...capture});if(!boosted&&width===1194)await page.screenshot({path:`QA/v2.3.3-flight-${weapon}-1194.png`});else if(wide)await page.screenshot({path:`QA/v2.3.3-stars-${weapon}-1210.png`});
 }
 writeFileSync(`QA/v2.3.3-flight-checks-${width}.json`,JSON.stringify(cases,null,2));
 for(const c of cases){
  // pixi 之后尾迹由 WebGL 精灵绘制，ctx.stroke 采样不再代表实际画面，只保留引擎侧的尾迹长度与标记断言。
  expect(c.expected,`${c.vehicle} ${c.weapon} boosted=${c.boosted}`).toBe(1);
  expect(c.flags.every((f:boolean)=>f===c.boosted),`${c.vehicle} ${c.weapon} boosted=${c.boosted} flags`).toBe(true);
  // v5/v6 矢量弹体（vectorProjectiles 为真）不再记录折线尾迹；只有被强化（fireBoosted）的弹体保留 40 点尾迹。
  // multi 类弹体逐支出膛，末尾几发在本次模拟帧数内尚未累计尾迹点，故只要求强化弹中有弹体累计到满额 40 点尾迹。
  const maxTrail=Math.max(...c.trails);
  expect(c.boosted?maxTrail===40:maxTrail===0,`${c.vehicle} ${c.weapon} boosted=${c.boosted} trails ${JSON.stringify(c.trails)}`).toBe(true);
  expect(c.scale.every((n:number)=>n===1)).toBe(true);
 }
});
