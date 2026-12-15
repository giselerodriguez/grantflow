// Exclusivamente laboratorio: proxy efímero loopback, sin registro de datos ni credenciales.
import net from 'node:net';
import assert from 'node:assert/strict';
import {once} from 'node:events';
const commitPacket=Buffer.from('510000000b434f4d4d495400','hex');
// El cliente pg usa protocolo simple para COMMIT sin parámetros.
export async function faultProxy(targetPort){
  const pairs=new Set();let current=null,armed=null,observed=null,fault=null;
  function disconnect(pair){pair.down.destroy();pair.up.destroy();}
  const server=net.createServer(down=>{
    const up=net.createConnection({host:'127.0.0.1',port:targetPort});
    const pair={down,up};pairs.add(pair);current=pair;
    let frontend=Buffer.alloc(0),backend=Buffer.alloc(0),seenCommit=false;
    const fail=message=>{fault=new Error(message);disconnect(pair);};
    down.on('data',data=>{
      if(!armed||armed.pair!==pair){up.write(data);return;}
      if(armed.forwarded){fail('unexpected frontend message after armed COMMIT');return;}
      frontend=Buffer.concat([frontend,data]);
      if(frontend.length>commitPacket.length||!commitPacket.subarray(0,frontend.length).equals(frontend)){fail('unexpected wire query');return;}
      if(frontend.length<commitPacket.length)return;
      if(armed.mode==='before'){observed='COMMIT_NOT_FORWARDED';armed=null;disconnect(pair);return;}
      armed.forwarded=true;up.write(frontend);frontend=Buffer.alloc(0);
    });
    up.on('data',data=>{
      if(!armed||armed.pair!==pair||!armed.forwarded){down.write(data);return;}
      backend=Buffer.concat([backend,data]);
      if(backend.length>65536){fail('unexpected backend response size');return;}
      while(backend.length>=5){
        const length=backend.readUInt32BE(1);
        if(length<4||length>65536){fail('invalid backend frame');return;}
        if(backend.length<length+1)return;
        const type=String.fromCharCode(backend[0]),payload=backend.subarray(5,length+1);
        backend=backend.subarray(length+1);
        if(type==='C'&&payload.equals(Buffer.from('COMMIT\0')))seenCommit=true;
        else if(type==='Z'){
          if(!seenCommit||!payload.equals(Buffer.from('I'))){fail('COMMIT not confirmed by server');return;}
          observed='COMMIT_CONFIRMED_RESPONSE_WITHHELD';armed=null;disconnect(pair);return;
        }else if(type!=='N'){fail('unexpected backend response during COMMIT');return;}
      }
    });
    down.on('error',()=>disconnect(pair));up.on('error',()=>disconnect(pair));
    down.on('close',()=>{up.destroy();pairs.delete(pair);});up.on('close',()=>down.destroy());
  });
  server.listen(0,'127.0.0.1');await once(server,'listening');
  return {port:server.address().port,
    arm(mode){assert.ok(['before','after'].includes(mode));assert.equal(pairs.size,1);assert.ok(current&&!current.down.destroyed&&!current.up.destroyed);assert.equal(armed,null);assert.equal(observed,null);armed={pair:current,mode,forwarded:false};},
    observation(){if(fault)throw fault;return observed;},
    async close(){for(const pair of pairs)disconnect(pair);await new Promise((resolve,reject)=>server.close(e=>e?reject(e):resolve()));}
  };
}
