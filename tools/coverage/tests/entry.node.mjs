import {test} from 'node:test';
import assert from 'node:assert/strict';

test('a corrupt itinerary is recoverable and real navigation, expedition setup and trail actions autosave', async()=>{
 const app={innerHTML:'',handlers:{},addEventListener(name,fn){this.handlers[name]=fn;}};
 const dialog={innerHTML:'',open:false,addEventListener(){},showModal(){this.open=true;},close(){this.open=false;}};
 const hunt=Object.fromEntries(['#hunt-time','#hunt-hits','#hunt-shots','#hunt-feedback','#deer-target'].map(k=>[k,{style:{}}]));
 let tick=null;
 const announcer={},error={},field={focus(){focuses++;}};
 let focuses=0,scrolls=0, saved='{bad journal';
 const key='westward.expedition.v1';
 const mock={
  Math:Object.assign(Object.create(Math),{random:()=>0.17}),
  Date:class extends Date {static now(){return 1234567890;}},
  setInterval(fn){assert.equal(tick,null);tick=fn;return 1;},clearInterval(id){assert.equal(id,1);tick=null;},
  document:{activeElement:null,querySelector:i=>({'#app':app,'#game-dialog':dialog,'#announcer':announcer,'#form-error':error,'#pace':field,'#rations':field,...hunt}[i]??null)},
  localStorage:{getItem(k){assert.equal(k,key);return saved;},setItem(k,v){assert.equal(k,key);saved=v;}},
  window:{scrollTo(){scrolls++;},addEventListener(){}},
  FormData:class {constructor(form){this.data=form.data;}get(k){return this.data[k];}},
 };
 const previous=Object.fromEntries(Object.keys(mock).map(k=>[k,Object.getOwnPropertyDescriptor(globalThis,k)]));
 for(const [k,v] of Object.entries(mock))Object.defineProperty(globalThis,k,{configurable:true,value:v});
 const click=(data,disabled=false)=>app.handlers.click({preventDefault(){},target:{closest(i){return i==='button, a[data-view]'?{dataset:data,hasAttribute:n=>n==='disabled'&&disabled}:null;}}});
 const shoot=(hit)=>app.handlers.click({target:{closest(i){return i==='#hunting-field'||(i==='#deer-target'&&hit)?{}:null;}}});
 const submit=(data)=>app.handlers.submit({preventDefault(){},target:{id:'new-expedition-form',data}});
 try{
  await import('../../../src/main.ts');
  assert.match(app.innerHTML,/previous save could not be read/);
  assert.match(app.innerHTML,/Hawthorne party/);
  click({view:'map'}); assert.match(app.innerHTML,/The overland route/);
  click({view:'guide'}); assert.match(app.innerHTML,/Prepare for the miles ahead/);
  click({view:'journal'}); assert.match(app.innerHTML,/COLLECTED MEMORIES/);
  assert.equal(scrolls,3);
  click({action:'new'}); assert.ok(dialog.open);
  const initial=saved;
  submit({partyName:'New camp',names:'Ada, Bo',profession:'carpenter'});
  assert.match(error.textContent,/exactly five traveler/);
  assert.equal(saved,initial);
  submit({partyName:'Bo & Friends',names:'Ada, Bo, Cy, Dee, Em',profession:'carpenter'});
  assert.equal(JSON.parse(saved).partyName,'Bo & Friends');
  assert.match(app.innerHTML,/Bo &amp; Friends/);
  for(const [id,value] of [['pace','steady'],['rations','meager']])app.handlers.change({target:{id,value}});
  assert.equal(JSON.parse(saved).rations,'meager');
  assert.equal(focuses,2);
  const before=JSON.parse(saved);
  click({action:'rest'},true); assert.deepEqual(JSON.parse(saved),before);
  click({action:'rest'}); assert.equal(JSON.parse(saved).day,before.day+2);
  assert.ok(announcer.textContent.length);
  click({action:'supplies'}); assert.match(dialog.innerHTML,/Everything in your wagon/);
  click({action:'trade'}); assert.match(dialog.innerHTML,/Trail traders have the essentials/);
  const stocked=JSON.parse(saved);
  click({buy:'food'});
  assert.equal(JSON.parse(saved).money,stocked.money-40);
  assert.equal(JSON.parse(saved).food,stocked.food+200);
  assert.equal(JSON.parse(saved).day,stocked.day);
  assert.match(dialog.innerHTML,/Trading takes no time/);
  click({action:'close'}); assert.equal(dialog.open,false);
  const beforeHunt=JSON.parse(saved);
  click({action:'hunt'}); assert.match(dialog.innerHTML,/Quiet feet/);
  tick(); assert.equal(hunt['#hunt-time'].textContent,'19s');
  shoot(false); assert.match(hunt['#hunt-feedback'].textContent,/Missed/);
  shoot(true); assert.equal(hunt['#hunt-hits'].textContent,'1 / 5');
  assert.equal(hunt['#hunt-shots'].textContent,'6');
  assert.match(hunt['#deer-target'].style.left,/%/);
  click({action:'finish-hunt'});
  assert.equal(tick,null);
  assert.match(dialog.innerHTML,/1 successful shot\./);
  assert.equal(JSON.parse(saved).ammunition,beforeHunt.ammunition-5);
  assert.equal(JSON.parse(saved).day,beforeHunt.day+1);
  click({action:'close'});
  click({action:'hunt'});
  for(let seconds=0;seconds<20;seconds++)tick();
  assert.equal(tick,null);
  assert.match(dialog.innerHTML,/Some days, the wild wins/);
  assert.match(dialog.innerHTML,/0 successful shots/);
  click({action:'close'});
  click({action:'hunt'});
  for(let i=0;i<5;i++)shoot(true);
  assert.equal(tick,null);
  assert.match(dialog.innerHTML,/5 successful shots/);
  click({action:'close'});
  click({action:'hunt'});
  shoot(true);
  click({action:'close'});
  assert.equal(tick,null);
  assert.match(dialog.innerHTML,/1 successful shot\./);
 } finally {
  for(const [k,d] of Object.entries(previous))if(d)Object.defineProperty(globalThis,k,d);else delete globalThis[k];
 }
});
