// Sólo lectura autorizada por SQL. No entrega un cliente ni autoriza un pago.
const ident=x=>{if(typeof x!=='string'||!x.length||x.length>128||/[^A-Za-z0-9._:-]/.test(x))throw new TypeError('identifier');return x;};
export function createFinancialPlanningReader(client){
 if(!client||typeof client.query!=='function')throw new TypeError('SQL client');
 async function read(workspaceId,projectId,text){
  const args=[ident(workspaceId),ident(projectId)];
  const r=await client.query(text?'SELECT gf_fin.read_planning($1::gf_fin.ident,$2::gf_fin.ident)::text AS result':'SELECT gf_fin.read_planning($1::gf_fin.ident,$2::gf_fin.ident) AS result',args);
  if(r?.rows?.length!==1||!Object.hasOwn(r.rows[0],'result'))throw new Error('SQL result unknown');
  const result=r.rows[0].result;if(text&&result!==null&&typeof result!=='string')throw new Error('SQL result unknown');
  return result;
 }
 // La variante textual es interna: el driver no decodifica JSONB en el hilo HTTP.
 return Object.freeze({readPlanning:(w,j)=>read(w,j,false),readPlanningText:(w,j)=>read(w,j,true)});
}
