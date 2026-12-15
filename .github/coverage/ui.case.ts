import {test,expect,vi} from 'vitest';
import {availableMoves,createGame,evaluate} from '../../src/engine';
import {SAVE_KEY} from '../../src/save';
import campaign from '../../docs/campaign-simulation.json';

function setup(raw?:string, {reduced=true, storageDenied=false}={}){
 const animate = vi.fn();
 const memory=new Map<string,string>(), events=new Map<string,Function>();
 if(raw)memory.set(SAVE_KEY,raw);
 let markup=""; let nodes:Element[]=[];let active:Element|null=null;
 class Element {
  handlers=new Map<string,Function>(); attrs:Record<string,string>={}; dataset:Record<string,string>={}; inert=false;
  constructor(public tag:string,attrs=''){for(const m of attrs.matchAll(/([\w-]+)="([^"]*)"/g))this.attrs[m[1]]=m[2];
   for(const k of ['cell','piece','stage'])if(this.attrs['data-'+k]!==undefined)this.dataset[k]=this.attrs['data-'+k];}
  get id(){return this.attrs.id;}
  getBoundingClientRect(){const index=Number(this.dataset.cell ?? 0);return {x:index%8*20,y:Math.floor(index/8)*20,height:20};}
  querySelector(s:string){return s==='svg'&&this.dataset.piece!==undefined?{animate}:null;}
  addEventListener(k:string,f:Function){this.handlers.set(k,f);}
  emit(k:string,x={}){this.handlers.get(k)?.({target:this,preventDefault:vi.fn(),...x});}
  focus(){if(this.dataset.cell===undefined||!nodes.find(n=>n.tag==='main')?.inert)active=this;}
  setPointerCapture(id:number){this.attrs.captured=String(id);}
  contains(x:Element|null){return x!==null&&this.querySelectorAll().includes(x);}
  querySelectorAll(){const id=this.attrs.class?.includes('result')?'continue':'close';return nodes.filter(n=>n.id===id);}
  set innerHTML(raw:string){markup=raw;nodes=[...raw.matchAll(/<(header|main|section|div|a|button)\b([^>]*)>/g)].map(m=>new Element(m[1],m[2]));}
 }
 const root=new Element('div');
 function query(s:string){
  if(s==='#app')return root;
  if(s[0]==='#')return nodes.find(n=>n.id===s.slice(1))??null;
  if(s[0]==='.')return nodes.find(n=>n.attrs.class?.split(' ').includes(s.split('[')[0].slice(1)))??null;
  const m=/^\[([^=]+)="([^"]+)"\]$/.exec(s);
  return nodes.find(n=>m?n.attrs[m[1]]===m[2]:n.tag===s)??null;
 }
 vi.stubGlobal('document',{querySelector:query,querySelectorAll:(s:string)=>nodes.filter(n=>n.attrs[s.slice(1,-1)]!==undefined),getElementById:(id:string)=>query('#'+id),get activeElement(){return active;},addEventListener:(k:string,f:Function)=>events.set(k,f)});
 vi.stubGlobal('localStorage',{getItem:(k:string)=>{if(storageDenied)throw new Error('Storage denied');return memory.get(k)??null;},setItem:(k:string,v:string)=>{if(storageDenied)throw new Error('Storage denied');memory.set(k,v);}});
 vi.stubGlobal('matchMedia',()=>({matches:reduced}));vi.useFakeTimers();
 return {animate,memory,events,query,get nodes(){return nodes;},get active(){return active;},get markup(){return markup;}};
}
test('keyboard, hints, swaps, help and campaign controls', async()=>{
 vi.resetModules();
 const ui=setup(), {memory,events,query}=ui;
 try {
  await import('../../src/main');
  const cell=(i:number)=>query('[data-cell="'+i+'"]')!;
  const saved=()=>JSON.parse(memory.get(SAVE_KEY)!);
  const start=createGame(0), [a,b]=availableMoves(start)[0]!;
  const heard:number[]=[];
  let contexts=0;
  const gain={gain:{setValueAtTime(){},exponentialRampToValueAtTime(){}},connect(){}};
  class AudioMock {
   currentTime=0; destination={};
   constructor(){contexts++;}
   async resume(){}
   createGain(){return gain;}
   createOscillator(){return {frequency:{setValueAtTime:(hz:number)=>heard.push(hz),exponentialRampToValueAtTime(){}},connect:()=>gain,start(){},stop(){}};}
  }
  vi.stubGlobal('AudioContext',AudioMock);
  query('#sound')!.emit('click');
  expect(saved().sound).toBe(true);
  expect(query('#sound')!.attrs['aria-pressed']).toBe('true');
  expect(heard).toEqual([520]);
  query('#sound')!.emit('click');
  expect(saved().sound).toBe(false);
  expect(heard).toEqual([520]);
  query('#sound')!.emit('click');
  expect(heard).toEqual([520,520]);
  expect(contexts).toBe(1);
  expect(ui.nodes.filter(n=>n.dataset.cell!==undefined)).toHaveLength(64);
  query('#hint')!.emit('click');
  expect(cell(a).attrs.class.split(' ')).toContain('hint');
  expect(cell(b).attrs.class.split(' ')).toContain('hint');
  expect(saved().game.moves).toBe(start.moves);
  cell(0).emit('keydown',{key:'ArrowRight'});expect(ui.active).toBe(cell(1));
  cell(1).emit('keydown',{key:'Enter'});expect(cell(1).attrs['aria-selected']).toBe('true');
  cell(1).emit('keydown',{key:'Escape'});expect(cell(1).attrs['aria-selected']).toBe('false');
  cell(a).emit('click');cell(b).emit('click');
  await vi.runAllTimersAsync();
  expect(saved().game.moves).toBe(start.moves-1);
  expect(saved().game.score).toBeGreaterThan(0);
  query('#help')!.emit('click');expect(query('main')!.inert).toBe(true);
  expect(ui.active?.id).toBe('close');
  events.get('keydown')!({key:'Escape'});
  expect(query('main')!.inert).toBe(false);
  expect(ui.active?.id).toBe('help');
  query('#restart')!.emit('click');expect(saved().game.moves).toBe(start.moves);
  const moves=availableMoves(start);
  const bad=Array.from({length:64},(_,i)=>i).find(i=>i%8!==7&&!moves.some(([x,y])=>x===i&&y===i+1||x===i+1&&y===i))!;
  expect(bad).toBeDefined();
  cell(bad).emit('click');cell(bad+1).emit('click');
  await vi.runAllTimersAsync();
  expect(saved().game.moves).toBe(start.moves);
  expect(cell(bad).attrs['aria-selected']).toBe('false');
  const stage=(n:number)=>query('[data-stage="'+n+'"]')!;
  query('#map')!.emit('click');expect(query('main')!.inert).toBe(true);
  stage(1).emit('click');expect(saved().game.level).toBe(0);expect(query('main')!.inert).toBe(true);
  query('#close')!.emit('click');
  const first=cell(a);
  first.emit('pointerdown',{clientX:0,clientY:0,pointerId:2});expect(first.attrs.captured).toBe('2');
  first.emit('pointercancel');first.emit('pointerup',{clientX:60,clientY:0});
  first.emit('pointerdown',{clientX:0,clientY:0,pointerId:2});
  first.emit('pointerup',{clientX:3,clientY:4});
  expect(saved().game.moves).toBe(start.moves);
  const step=b-a;
  first.emit('pointerdown',{clientX:0,clientY:0,pointerId:2});
  first.emit('pointerup',{clientX:Math.abs(step)===1?Math.sign(step)*40:0,clientY:Math.abs(step)===8?Math.sign(step)*40:0});
  const stopImmediatePropagation=vi.fn();events.get('click')!({stopImmediatePropagation});
  expect(stopImmediatePropagation).toHaveBeenCalledOnce();
  events.get('click')!({stopImmediatePropagation});expect(stopImmediatePropagation).toHaveBeenCalledOnce();
  await vi.runAllTimersAsync();
  expect(saved().game.moves).toBe(start.moves-1);
 } finally {vi.useRealTimers();vi.unstubAllGlobals();}
});


test.each([{level:0,won:false},{level:0,won:true},{level:5,won:true}])(
 'restores and continues a completed stage ($level, won=$won)', async({level,won})=>{
  vi.resetModules();
  const game=createGame(level);
  game.moves=0;
  if(won){
   for (const color of Object.keys(game.collected) as (keyof typeof game.collected)[])game.collected[color]=100;
   game.specials=100;game.glaze=100;game.blocks=100;
  }
  evaluate(game);expect(game.status).toBe(won?'won':'lost');
  const unlocked=won?Math.min(level+1,5):level;
  const ui=setup(JSON.stringify({version:1,unlocked,game,sound:false}));
  try {
   await import('../../src/main');
   expect(ui.active?.id).toBe('continue');
   expect(ui.markup).toContain(!won?'Try this stage again':level===5?'Back to the borough':'On to stage 2');
   ui.query('#continue')!.emit('click');
   const saved=JSON.parse(ui.memory.get(SAVE_KEY)!);
   if(level===5){
    expect(ui.query('main')!.inert).toBe(true);
    expect(ui.active?.id).toBe('close');
    expect(saved.game.status).toBe('won');
   }else{
    expect(saved.game.status).toBe('playing');
    expect(saved.game.level).toBe(won?1:0);
   }
  }finally{vi.useRealTimers();vi.unstubAllGlobals();}
});

test('advances the campaign by clicking documented solutions with motion enabled', async()=>{
 vi.resetModules();
 const ui=setup(undefined,{reduced:false});
 try {
  await import('../../src/main');
  const cell=(i:number)=>ui.query('[data-cell="'+i+'"]')!;
  ui.query('.brand')!.emit('click');
  expect(ui.query('main')!.inert).toBe(true);
  expect(ui.active?.id).toBe('close');
  cell(0).emit('click');
  expect(cell(0).attrs['aria-selected']).toBe('false');
  ui.events.get('keydown')!({key:'Escape'});
  expect(ui.query('main')!.inert).toBe(false);
  cell(7).focus();
  cell(7).emit('keydown',{key:'ArrowRight'});
  expect(ui.active).toBe(cell(7));
  cell(0).emit('click');
  expect(cell(0).attrs['aria-selected']).toBe('true');
  cell(0).emit('click');
  expect(cell(0).attrs['aria-selected']).toBe('false');
  cell(0).emit('click');
  cell(63).emit('click');
  expect(cell(0).attrs['aria-selected']).toBe('false');
  expect(cell(63).attrs['aria-selected']).toBe('true');
  cell(63).emit('click');
  for(const [a,b] of campaign[0].path){
   cell(a).emit('click');
   cell(b).emit('click');
   await vi.runAllTimersAsync();
  }
  const saved=JSON.parse(ui.memory.get(SAVE_KEY)!);
  expect(saved.game.status).toBe('won');
  expect(saved.unlocked).toBe(1);
  expect(ui.active?.id).toBe('continue');
  const firstFrames=ui.animate.mock.calls.map(([frames])=>frames[0]);
  expect(firstFrames).toEqual(expect.arrayContaining([expect.objectContaining({opacity:0}),expect.objectContaining({opacity:1})]));

  const tab=(shiftKey=false)=>{
   const preventDefault=vi.fn();
   ui.events.get('keydown')!({key:'Tab',shiftKey,preventDefault});
   expect(preventDefault).toHaveBeenCalledOnce();
  };
  ui.query('#restart')!.focus();
  tab();
  expect(ui.active?.id).toBe('continue');
  tab(true);
  expect(ui.active?.id).toBe('continue');
  ui.query('#restart')!.focus();
  tab(true);
  expect(ui.active?.id).toBe('continue');
  tab();
  expect(ui.active?.id).toBe('continue');
  ui.query('#help')!.emit('click');
  ui.events.get('keydown')!({key:'Escape'});
  expect(ui.active?.id).toBe('continue');
  ui.query('#continue')!.emit('click');
  expect(ui.markup).toContain('Clear glaze');
  for(const [offset,route] of campaign.slice(1).entries()){
   if(offset===2)expect(ui.markup).toContain('Make specials');
   for(const [a,b] of route.path){
    cell(a).emit('click');
    cell(b).emit('click');
    await vi.runAllTimersAsync();
   }
   expect(ui.active?.id).toBe('continue');
   if(offset===4)break;
   ui.query('#continue')!.emit('click');
  }
  expect(ui.markup).toContain('Borough brilliant!');
 }finally{vi.useRealTimers();vi.unstubAllGlobals();}
});

test('storage denial keeps the board playable and reports that it cannot save', async()=>{
 vi.resetModules();
 const ui=setup(undefined,{storageDenied:true});
 try {
  await import('../../src/main');
  expect(ui.markup).toContain('Saving unavailable in this browser.');
  const [a,b]=availableMoves(createGame())[0]!;
  ui.query('[data-cell="'+a+'"]')!.emit('click');
  ui.query('[data-cell="'+b+'"]')!.emit('click');
  await vi.runAllTimersAsync();
  expect(ui.markup).toContain('Saving unavailable in this browser.');
  expect(ui.markup).toContain('MOVES LEFT');
  expect(ui.memory.size).toBe(0);
 }finally{vi.useRealTimers();vi.unstubAllGlobals();}
});

test('keeps a blocker in place and retains help focus while a turn settles', async()=>{
 vi.resetModules();
 const game=createGame(2);
 const blocked=game.board.findIndex(({block},i)=>block&&i%8!==7&&!game.board[i+1].block);
 expect(blocked).toBeGreaterThanOrEqual(0);
 const ui=setup(JSON.stringify({version:1,unlocked:2,game,sound:false}));
 try {
  await import('../../src/main');
  const cell=(i:number)=>ui.query('[data-cell="'+i+'"]')!;
  const first=cell(blocked);
  const adjacent=cell(blocked+1);
  const edge=cell(7);
  edge.emit('pointerdown',{clientX:10,clientY:10,pointerId:1});
  edge.emit('click');
  expect(edge.attrs['aria-selected']).toBe('false');
  edge.emit('pointerup',{clientX:50,clientY:10});
  expect(ui.markup).not.toContain('Choose neighboring sweets.');
  first.emit('pointerdown',{clientX:10,clientY:10,pointerId:1});
  first.emit('pointerup',{clientX:50,clientY:10});
  expect(cell(blocked).attrs['aria-label']).toBe(first.attrs['aria-label']);
  expect(cell(blocked+1).dataset.piece).toBe(adjacent.dataset.piece);
  expect(ui.markup).toContain('Meringue stays put.');
  ui.query('.brand')!.emit('click');
  expect(ui.query('#close')).toBeNull();
  const next=cell(blocked+1);
  next.emit('pointerdown',{clientX:10,clientY:10,pointerId:2});
  expect(next.attrs.captured).toBeUndefined();
  next.emit('keydown',{key:'Enter'});
  expect(next.attrs['aria-selected']).toBe('false');
  ui.query('#help')!.emit('click');
  expect(ui.active?.id).toBe('close');
  await vi.runAllTimersAsync();
  expect(ui.active).toBe(ui.query('#close'));
  expect(JSON.parse(ui.memory.get(SAVE_KEY)!).game).toEqual(game);
 }finally{vi.useRealTimers();vi.unstubAllGlobals();}
});
