import test from 'node:test';
import assert from 'node:assert/strict';
import {displaySettings,displayGeometry} from '../src/display.js';
import {readerContext,readerLayout} from '../src/duel/field-reader.js';

test('display defaults tolerate missing and invalid saved preferences',()=>{
  assert.deepEqual(displaySettings({mode:'tv',size:'toString',text:12,reduced:'yes'}),
    {mode:'auto',size:'fit',text:'standard',reduced:false});
  assert.deepEqual(displaySettings(null),displaySettings({}));
  assert.equal(displaySettings({size:900}).size,'900');
});
test('desktop caps are upper bounds, with no rotation or clipping in tall or narrow windows',()=>{
  const settings=displaySettings({mode:'desktop',size:720});
  assert.deepEqual(displayGeometry(settings,2560,1440,false),{desktop:true,rotated:false,w:1280,h:720,scale:1});
  assert.equal(displayGeometry({...settings,mode:'auto'},1920,1080,true).w,1920);
  for(const [width,height] of [[1024,605],[800,1100],[320,568],[800,255],[1440,900]]){
    const {w,h,rotated,scale}=displayGeometry(settings,width,height,false);
    assert.ok(!rotated&&w*scale<=width+.01&&h*scale<=height+.01);
    assert.ok(w>=567&&w<=1280&&h>=319&&h<=720);
  }
});
test('automatic layout follows pointer and window, and mobile can be forced',()=>{
  const prefs=displaySettings();
  assert.equal(displayGeometry(prefs,800,1050,true).desktop,true);
  assert.equal(displayGeometry(prefs,800,1050,false).rotated,true);
  assert.equal(displayGeometry(prefs,390,844,true).rotated,true);
  assert.equal(displayGeometry({...prefs,mode:'mobile'},800,1050,true).w,1050);
});
test('the reader docks on wide boards and uses the opposite edge on small boards',()=>{
  for(const w of [568,667,844,1024,1280,1920]){
    const {dock,size,right}=readerLayout(w,720,50);
    assert.ok(size<=w*.45&&size<=390);
    assert.equal(dock,w>=980);
    assert.equal(right,!dock);
    assert.equal(readerLayout(w,380,w-60).right,false);
  }
});
test('card navigation keeps field positions, skips concealed cards and respects pile order',()=>{
  const c=uid=>({uid});
  const match={players:[{deck:[c('d')],grave:[c('old'),c('new')],field:c('field')},
    {monsters:[c('a'),null,c('b'),c('c')],extra:[c('extra')],hand:[c('secret')]}]};
  const info=uid=>readerContext(match,uid,id=>['b','secret'].includes(id));
  assert.equal(info('c').place,'Opponent’s monster zone 4');
  assert.deepEqual(info('a').list,['a','c']);
  for(const uid of ['b','secret','d','extra','unknown'])assert.deepEqual(info(uid).list,[]);
  assert.deepEqual(info('old').list,['new','old']);
  assert.deepEqual(info('field').list,['field']);
});
