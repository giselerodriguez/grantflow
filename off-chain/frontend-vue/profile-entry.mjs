// Selector de entrada. Nunca cambia el modo de un proyecto ni importa estados.
// El laboratorio nominal usa otro hostname (las cookies no se aíslan por puerto).
export function addProfileEntry(files,nominalOrigin=null){
 if(!(files instanceof Map)||!files.get('/')?.bytes?.toString('utf8').includes('name="grantflow-profile" content="financial-v2"')||files.has('/profiles'))throw Error('profile_assets');
 if(nominalOrigin!==null){const u=new URL(nominalOrigin);if(u.origin!==nominalOrigin||u.protocol!=='http:'||u.hostname!=='localhost'||!u.port)throw Error('nominal_origin');}
 const css=[...files.keys()].filter(k=>/^\/assets\/[A-Za-z0-9_-]+\.css$/.test(k));
 if(css.length!==1)throw Error('profile_stylesheet');
 const html=`<!doctype html><html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>GrantFlow · Perfiles</title><link rel="stylesheet" href="${css[0]}"></head><body><main class="content p-5 grid gap-4"><h1>GrantFlow · Elegir perfil</h1><section class="panel p-5 grid gap-3"><h2>Contabilidad institucional</h2><p>Perfil dual-adaptive/v2 · SP-PostgreSQL. Registros contables sujetos a autorización; no transferencia externa.</p><a class="button-primary justify-self-start" href="/">Entrar a contabilidad</a></section><section class="panel p-5 grid gap-3"><h2>Simulación nominal histórica</h2><p>Perfil nominal-absolute/v1 · SP-Reference. Escenarios hipotéticos; no equivalencia dual ni permisos financieros.</p>${nominalOrigin?`<a class="button-secondary justify-self-start" href="${nominalOrigin}/" rel="noreferrer">Abrir simulador aislado</a>`:'<p>Laboratorio nominal no iniciado en esta instalación.</p>'}</section><p>La selección se realiza antes de constituir un proyecto. No se cambia el perfil de un proyecto existente ni se convierten escenarios en capital.</p></main></body></html>`;
 const result=new Map(files);result.set('/profiles',{bytes:Buffer.from(html),type:'text/html; charset=utf-8'});return result;
}
