import {test,expect,vi} from 'vitest';
import {availableMoves,createGame,evaluate} from '../../src/engine';
import {SAVE_KEY} from '../../src/save';

function setup(raw?:string){
 const memory=new Map<string,string>(), events=new Map<string,Function>();
 if(raw)memory.set(SAVE_KEY,raw);
 let markup=""; let nodes:Element[]=[];let active:Element|null=null;
 class Element {
  handlers=new Map<string,Function>(); attrs:Record<string,string>={}; dataset:Record<string,string>={}; inert=false;
  constructor(public tag:string,attrs=''){for(const m of attrs.matchAll(/([\w-]+)="([^"]*)"/g))this.attrs[m[1]]=m[2];
   for(const k of ['cell','piece','stage'])if(this.attrs['data-'+k]!==undefined)this.dataset[k]=this.attrs['data-'+k];}
  get id(){return this.attrs.id;}
  getBoundingClientRect(){return {x:0,y:0,height:20};}
  addEventListener(k:string,f:Function){this.handlers.set(k,f);}
  emit(k:string,x={}){this.handlers.get(k)?.({target:this,preventDefault:vi.fn(),...x});}
  focus(){active=this;}
  setPointerCapture(id:number){this.attrs.captured=String(id);}
  contains(x:Element|null){return x?.id==='close';}
  querySelectorAll(){return nodes.filter(n=>n.id==='close');}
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
 vi.stubGlobal('localStorage',{getItem:(k:string)=>memory.get(k)??null,setItem:(k:string,v:string)=>memory.set(k,v)});
 vi.stubGlobal('matchMedia',()=>({matches:true}));vi.useFakeTimers();
 return {memory,events,query,get nodes(){return nodes;},get active(){return active;},get markup(){return markup;}};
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
