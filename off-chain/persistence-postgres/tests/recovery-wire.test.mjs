import test from 'node:test';
import assert from 'node:assert/strict';
import net from 'node:net';
import {once} from 'node:events';
import {faultProxy} from './recovery-wire-fixture.mjs';
const commit=Buffer.from('510000000b434f4d4d495400','hex');
const complete=Buffer.from('430000000b434f4d4d4954005a0000000549','hex');
async function exercise(mode){
  let received=Buffer.alloc(0),sent=false,up;
  const target=net.createServer(s=>{up=s;s.on('error',()=>{});s.on('data',b=>{
    received=Buffer.concat([received,b]);
    if(received.equals(Buffer.from('hello'))){s.write('ready');return;}
    if(received.subarray(5).equals(commit)){sent=true;s.write(complete.subarray(0,3));setImmediate(()=>s.write(complete.subarray(3)));}
  });});
  target.listen(0,'127.0.0.1');await once(target,'listening');
  const proxy=await faultProxy(target.address().port),client=net.createConnection({host:'127.0.0.1',port:proxy.port});
  client.on('error',()=>{});
  try{await once(client,'connect');const ready=once(client,'data');client.write('hello');assert.equal((await ready)[0].toString(),'ready');
    proxy.arm(mode);let downstream=0;client.on('data',b=>downstream+=b.length);const closed=once(client,'close');
    client.write(commit.subarray(0,2));setImmediate(()=>client.write(commit.subarray(2)));await closed;
    assert.equal(downstream,0);assert.equal(sent,mode==='after');assert.equal(proxy.observation(),mode==='before'?'COMMIT_NOT_FORWARDED':'COMMIT_CONFIRMED_RESPONSE_WITHHELD');
  }finally{client.destroy();await proxy.close();up?.destroy();await new Promise(r=>target.close(r));}
}
test('D4 wire splits frontend COMMIT and disconnects before forwarding', {timeout:5000},()=>exercise('before'));
test('D4 wire withholds fragmented real protocol completion and closes TCP', {timeout:5000},()=>exercise('after'));
