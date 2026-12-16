// Facultades cerradas; titulares inmutables, representante sustituible.
export const AUTHORITY_FACULTIES=Object.freeze(['ReviseRule','ReviseValuation','ReviseAuthorization','ReviseRate','AuthorizeSettlement']);
const id=x=>typeof x==='string'&&x.length>0&&x.length<=128&&!/[^A-Za-z0-9._:-]/.test(x);
const u=x=>typeof x==='bigint'&&x>=0n&&x<(1n<<64n);
const shape=(x,keys)=>x!==null&&typeof x==='object'&&Object.getPrototypeOf(x)===Object.prototype&&Reflect.ownKeys(x).length===keys.length&&keys.every(k=>{const d=Object.getOwnPropertyDescriptor(x,k);return d?.enumerable&&'value'in d;});
export const authorityKey=(faculty,targetId)=>JSON.stringify([faculty,targetId]);
export function authorityHolder(s,faculty,targetId){
 if(faculty==='ReviseRate')return s.rate?.rateId===targetId?s.rate.authorityId:null;
 if(faculty==='ReviseRule')return s.financialRules.find(x=>x.rule.ruleId===targetId)?.rule.authorityId??null;
 if(!AUTHORITY_FACULTIES.includes(faculty))return null;
 const n=s.needs.find(n=>n.needId===targetId);return n?(faculty==='ReviseValuation'?n.valuationAuthorityId:n.authorizationAuthorityId):null;
}
export function validateAuthoritySuccessor(s,rows,targetId,after,at){
 if(!s||!s.project||!s.context||!Array.isArray(s.needs)||!Array.isArray(s.financialRules)||!indexAuthorityMandates(rows)||!id(targetId)||!shape(after,['faculty','holderId','representativeId','version','evidenceId','validFrom','validUntil'])||!AUTHORITY_FACULTIES.includes(after.faculty)||!id(after.holderId)||!id(after.evidenceId)||!u(after.version)||!u(at)||!u(after.validFrom)||!u(after.validUntil)||after.validFrom!==at||at>=after.validUntil||after.validUntil>s.project.validUntil)return null;
 if(s.project.phase!=='Open'||at<s.project.validFrom||at>=s.project.validUntil||at<s.context.at||authorityHolder(s,after.faculty,targetId)!==after.holderId)return null;
 const before=rows.find(x=>x.faculty===after.faculty&&x.targetId===targetId)??null;
 if(after.version!==(before?.version??0n)+1n||after.evidenceId===before?.evidenceId)return null;
 if(after.representativeId===null){if(!before||before.representativeId===null||after.validUntil!==s.project.validUntil)return null;}
 else if(!id(after.representativeId)||after.representativeId===after.holderId)return null;
 return {before,after:{targetId,...after},holderId:after.holderId};
}
// El vencimiento no reactiva implícitamente al titular; revocación explícita vuelve a vía directa.
export function authorityActor(row,holder,t,end){
 if(!row)return holder;
 if(row.holderId!==holder||row.validFrom>t||end>row.validUntil)return null;
 return row.representativeId??holder;
}
export function indexAuthorityMandates(rows){
 if(!Array.isArray(rows)||Object.getPrototypeOf(rows)!==Array.prototype||rows.length>2049||Reflect.ownKeys(rows).length!==rows.length+1||!Array.from({length:rows.length},(_,i)=>Object.getOwnPropertyDescriptor(rows,String(i))).every(d=>d?.enumerable&&'value'in d))return null;
 const m=new Map();for(const row of rows){if(!shape(row,['targetId','faculty','holderId','representativeId','version','evidenceId','validFrom','validUntil'])||!id(row.targetId)||!AUTHORITY_FACULTIES.includes(row.faculty)||!id(row.holderId)||!id(row.evidenceId)||!u(row.version)||row.version===0n||!u(row.validFrom)||!u(row.validUntil)||row.validFrom>=row.validUntil||row.representativeId!==null&&(!id(row.representativeId)||row.representativeId===row.holderId))return null;const k=authorityKey(row.faculty,row.targetId);if(m.has(k))return null;m.set(k,row);}return m;
}
