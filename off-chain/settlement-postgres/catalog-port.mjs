// Proyección de aplicación, no concesión de autoridad ni catálogo global.
const id=v=>typeof v==='string'&&v.length>=1&&v.length<=128&&!/[^A-Za-z0-9._:-]/.test(v);
export function createFinancialCatalogReader(client){
 if(!client||typeof client.query!=='function')throw new TypeError('catalog_client');
 return Object.freeze({async listProjects(w,after){
  if(!id(w)||(after!==null&&!id(after)))throw new TypeError('catalog_cursor');
  const r=await client.query('SELECT gf_fin.read_project_catalog($1::gf_fin.ident,$2::gf_fin.ident) AS result',[w,after]);
  if(r?.rows?.length!==1||!r.rows[0].result||typeof r.rows[0].result!=='object'||Array.isArray(r.rows[0].result))throw Error('catalog_result');
  return r.rows[0].result;
 }});
}
