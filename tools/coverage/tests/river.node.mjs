import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createGame, travel, validateSave } from '../../../src/game.ts';

test('a persisted expedition at the river resumes and takes the ferry', async () => {
 let river=createGame({seed:42});
 for(let day=0;day<25&&river.status==='traveling';day++)river=travel(river);
 assert.equal(river.status,'river');
 assert.deepEqual(validateSave(JSON.parse(JSON.stringify(river))),river);
 assert.ok(river.money>=river.river.ferryCost);
 let saved=JSON.stringify(river);
 const app={innerHTML:'',handlers:{},addEventListener(name,fn){this.handlers[name]=fn;}};
 const dialog={innerHTML:'',open:false,addEventListener(){},showModal(){this.open=true;},close(){this.open=false;}};
 const announcer={};
 const fixture={
  document:{activeElement:null,querySelector:s=>({'#app':app,'#game-dialog':dialog,'#announcer':announcer}[s]??null)},
  localStorage:{getItem:()=>saved,setItem:(_key,value)=>{saved=value;}},
  window:{addEventListener(){}},
 };
 const original=Object.fromEntries(Object.keys(fixture).map(key=>[key,Object.getOwnPropertyDescriptor(globalThis,key)]));
 for(const [key,value] of Object.entries(fixture))Object.defineProperty(globalThis,key,{configurable:true,value});
 const click=dataset=>app.handlers.click({preventDefault(){},target:{closest:s=>s==='button, a[data-view]'?{dataset,hasAttribute:()=>false}:null}});
 try{
  await import('../../../src/main.ts');
  assert.match(app.innerHTML,/A RIVER STANDS BETWEEN YOU/);
  assert.ok(app.innerHTML.includes(river.river.name));
  assert.match(app.innerHTML,/data-action="travel" disabled/);
  click({action:'cross'});
  assert.equal(dialog.open,true);
  assert.match(dialog.innerHTML,/The water has the final say/);
  assert.match(dialog.innerHTML,/Take the ferry/);
  click({cross:'ferry'});
  const next=JSON.parse(saved);
  assert.equal(next.status,'traveling');
  assert.equal(next.money,river.money-river.river.ferryCost);
  assert.equal(next.day,river.day+1);
  assert.deepEqual(next.crossedRivers,[river.river.name]);
  assert.doesNotMatch(app.innerHTML,/A RIVER STANDS BETWEEN YOU/);
  assert.match(announcer.textContent,/ferry/i);
 }finally{
  for(const [key,descriptor] of Object.entries(original))if(descriptor)Object.defineProperty(globalThis,key,descriptor);else delete globalThis[key];
 }
});
