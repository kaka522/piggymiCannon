import {test,expect} from '@playwright/test';import {boot} from './qa-app';import {writeFileSync} from 'node:fs';
// v5+ runs the calibrated expanded world (2688×1344) with 1.4x reference art, so the
// approved view is 1280×1.4 = 1792 wide. The retained terrain texture still covers the
// same 960 logical rows the legacy baseline used.
const WORLD_WIDTH=2688,WORLD_HEIGHT=1344,VIEW_WIDTH=1792,RATIO_1280_OVER_1792=1280/1792;
const TERRAIN_TEXTURE=[Math.floor((WORLD_WIDTH+64)*RATIO_1280_OVER_1792),Math.floor(WORLD_HEIGHT*RATIO_1280_OVER_1792)];
for(const map of ['valley','coast','moon','factory','temple','egypt'])test(`expanded ${map} keeps full depth on Pixi and minimap`,async({page,browserName})=>{
 await boot(page);await page.evaluate(map=>{const q=(window as any).__qa;q.newMatch({...q.game.config,map,mapChoice:map,timer:0,fog:false,fireLine:false,slots:q.game.config.slots.map((s:any,i:number)=>({...s,enabled:true,controller:'human',vehicle:'cannon',team:i%2}))},true);},map);
 await expect.poll(()=>page.evaluate(()=>(window as any).__qa.renderer.backend)).toBe('pixi');
 const state=await page.evaluate(()=>{const q=(window as any).__qa,g=q.game,r=q.renderer;r.follow();r.draw(.3);return {width:g.land.stride-1,height:g.land.mask.length/g.land.stride,viewWidth:r.viewWidth,ratio:r.ratio,zoom:r.zoom,textureWidth:r.staticTerrain.width,textureHeight:r.staticTerrain.height,tanks:g.tanks.map((t:any)=>({x:t.x,y:t.y,hp:t.hp,max:t.maxHP,fall:t.fallVelocity})),errors:[]};});
 expect(state.width).toBe(WORLD_WIDTH);expect(state.height).toBe(WORLD_HEIGHT);expect(state.viewWidth).toBe(VIEW_WIDTH);expect(state.zoom).toBe(1);expect(state.textureWidth).toBe(TERRAIN_TEXTURE[0]);expect(state.textureHeight).toBe(TERRAIN_TEXTURE[1]);expect(state.tanks.every(t=>t.hp===t.max&&t.fall===0)).toBe(true);
 // Lower permanent features are visible, while the mini overview always contains the whole world.
 const mini=await page.locator('#minimap').boundingBox();await page.mouse.click(mini!.x+mini!.width/2,mini!.y+mini!.height*.87);await page.waitForTimeout(400);
 await page.screenshot({path:`QA/v3.1.0-world-${map}-1194-${browserName}.png`});writeFileSync(`QA/v3.1.0-world-${map}-${browserName}.json`,JSON.stringify(state,null,2));
});
test('each turn recenters on the actor after manual panning; world edges clamp smoothly',async({page,browserName})=>{
 await boot(page);await page.evaluate(()=>{const q=(window as any).__qa;q.newMatch({...q.game.config,map:'factory',timer:0,fog:false,fireLine:false,slots:q.game.config.slots.map((s:any,i:number)=>({...s,enabled:true,controller:'human',vehicle:'cannon',team:i%2}))},true);const g=(window as any).__qa.game;g.tanks.forEach((t:any,i:number)=>Object.assign(t,{x:[960,100,1700,1080][i],y:g.ground([960,100,1700,1080][i])-18}));});
 const results=[];
 for(let i=0;i<8;i++){
  await page.evaluate(()=>{const q=(window as any).__qa;q.renderer.panBy(1000,-600);q.game.nextTurn();for(let i=0;i<1000&&q.game.phase==='supply';i++)q.game.update(.01);});
  await page.waitForTimeout(1400);
  const p=await page.evaluate(()=>{const q=(window as any).__qa,r=q.renderer,t=q.game.active,g=q.game;const clamp=(v:number,min:number,max:number)=>Math.max(min,Math.min(max,v));return {actor:t.id,x:r.offsetX,y:r.offsetY,expectedX:clamp(t.x-r.viewWidth/2,0,Math.max(0,g.worldWidth-r.viewWidth)),expectedY:clamp(t.y-r.viewHeight/2,-Math.max(g.worldHeight,r.viewHeight),Math.max(0,g.worldHeight-r.viewHeight)),width:r.viewWidth,height:r.viewHeight};});
  expect(p.x).toBeCloseTo(p.expectedX,0);expect(p.y).toBeCloseTo(p.expectedY,0);results.push(p);
 }
 expect(new Set(results.map(r=>r.actor)).size).toBe(4);writeFileSync(`QA/v3.1.0-turn-centering-${browserName}.json`,JSON.stringify(results,null,2));
});
test('terrain below former waterline remains visible and playable',async({page})=>{
 await boot(page);await page.evaluate(()=>{const q=(window as any).__qa,g=q.game;g.land.mask.fill(0);g.land.protectedMask.fill(0);for(let x=0;x<=g.worldWidth;x++)g.land.column(x,g.worldHeight-70,g.worldHeight);g.land.rebuild();g.tanks.forEach((t:any,i:number)=>Object.assign(t,{x:900+i*200,y:g.worldHeight-88,fallVelocity:0}));q.renderer.focusAt(960,g.worldHeight-88);q.updateUI();});await page.waitForTimeout(400);
 const data=await page.evaluate(()=>{const q=(window as any).__qa,r=q.renderer,g=q.game;return {hp:g.tanks.map((t:any)=>t.hp),y:g.active.y,textureHeight:r.staticTerrain.height,screenFoot:(g.active.y+18-r.offsetY)/r.viewHeight,maskBottom:g.land.solid(960,g.worldHeight-10),floor:g.worldHeight-88};});
 expect(data.hp.every(v=>v>0)).toBe(true);expect(data.y).toBe(data.floor);expect(data.textureHeight).toBe(TERRAIN_TEXTURE[1]);expect(data.screenFoot).toBeLessThanOrEqual(1);expect(data.maskBottom).toBe(true);
});
test('iPad DPR2 keeps entity scale and the expanded retained texture fits mobile GPU bounds',async({browser})=>{
 const context=await browser.newContext({baseURL:'http://localhost:4177/piggymiCannon/',viewport:{width:1194,height:834},deviceScaleFactor:2,isMobile:true,hasTouch:true});const page=await context.newPage();
 try{await boot(page);await expect.poll(()=>page.evaluate(()=>(window as any).__qa.renderer.backend)).toBe('pixi');const data=await page.evaluate(()=>{const q=(window as any).__qa,r=q.renderer;q.game.paused=true;r.invalidate();r.draw(0);return {ratio:r.ratio,width:r.viewWidth,texture:[r.staticTerrain.width,r.staticTerrain.height],max:r.stage.app.renderer.gl.getParameter(r.stage.app.renderer.gl.MAX_TEXTURE_SIZE),backend:r.backend};});expect(data.ratio).toBeCloseTo(2*1280/1792,6);expect(data.width).toBe(VIEW_WIDTH);expect(data.texture).toEqual([Math.floor((WORLD_WIDTH+64)*2*1280/1792),Math.floor(WORLD_HEIGHT*2*1280/1792)]);expect(Math.max(...data.texture)).toBeLessThanOrEqual(data.max);}
 finally{await context.close();}
});
