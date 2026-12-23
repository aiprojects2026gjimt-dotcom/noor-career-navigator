import {bridgeConfigured} from "../lib/bridge-auth.js";
import {protectedRequest,verifyStaff,error,handleError} from "../lib/admin-auth.js";
import {rows,setup,tabIds,append,update,claim,apply,phone,globalOptOuts,HEADERS} from "../lib/career-data.js";
import {waConfig,sendMeta,templatePayload} from "../lib/whatsapp-career.js";
import {clean} from "../career-flow.js";
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const TAB="Career_Campaigns";
const enabled=()=>process.env.CAREER_SEND_ENABLED==="YES"&&bridgeConfigured();
const templateName=()=>/^[a-z0-9_]{1,128}$/.test(process.env.CAREER_TEMPLATE_NAME||"")?process.env.CAREER_TEMPLATE_NAME:"noor_career_welcome";
function configInfo(){
 let configured=false,template=templateName();
 try{template=waConfig({campaign:true}).template;configured=!!template&&!!process.env.GLOBAL_OPTOUT_SHEET_ID;}catch{}
 return {liveEnabled:enabled()&&configured,template,maxRecipients:2000};
}
function list(r){
 const map=new Map();
 for(const row of r){
  if(!row[0])continue;
  const job=map.get(row[0])||{id:row[0],name:row[1],template:row[7],total:0,pending:0,accepted:0,failed:0,uncertain:0,skipped:0,delivered:0,read:0};
  job.total++;
  if(row[8]==="PENDING")job.pending++;
  else if(row[8]==="ACCEPTED")job.accepted++;
  else if(row[8]==="FAILED")job.failed++;
  else if(row[8]==="SKIPPED")job.skipped++;
  else job.uncertain++;
  if(["DELIVERED","READ"].includes(row[11]))job.delivered++;
  if(row[11]==="READ")job.read++;
  map.set(row[0],job);
 }
 return [...map.values()].reverse();
}
const detail=(all,id)=>({job:list(all).find(j=>j.id===id),recipients:all.filter(r=>r[0]===id).map(r=>({name:r[2],phone:r[3],status:r[8],delivery:r[11]||(r[8]==="ACCEPTED"?"AWAITING WEBHOOK":""),detail:r[14]||""}))});
export function normalizeRecipients(input,source,optouts,template,existing){
 if(!Array.isArray(input)||input.length<1||input.length>2000)throw error(400,"Upload 1 to 2,000 recipients per campaign.");
 const deniedSet=new Set(input.filter(r=>r&&typeof r==="object"&&String(r.optIn??"").trim()&&!["yes","granted","opted in","true","1"].includes(String(r.optIn??"").trim().toLowerCase())).map(r=>phone(r.phone)).filter(Boolean));
 const seen=new Set(),out=[],skipped={invalid:0,duplicate:0,denied:0,optOut:0,alreadyAttempted:0};
 const attempted=new Set(existing.filter(r=>r[7]===template&&["CLAIMED","ACCEPTED","UNCERTAIN","FAILED","PENDING"].includes(r[8])).map(r=>String(r[3])));
 for(const row of input){
  if(!row||typeof row!=="object"){skipped.invalid++;continue;}
  const p=phone(row.phone);
  if(!p){skipped.invalid++;continue;}
  const consent=String(row.optIn??"").trim().toLowerCase();
  if(deniedSet.has(p)||(consent&&!["yes","granted","opted in","true","1"].includes(consent))){skipped.denied++;continue;}
  if(seen.has(p)){skipped.duplicate++;continue;}seen.add(p);
  if(optouts.has(p)){skipped.optOut++;continue;}
  if(attempted.has(p)){skipped.alreadyAttempted++;continue;}
  out.push({phone:p,name:clean(row.name,100)||"Student",source:clean(row.source,150)||source});
 }
 return {eligible:out,skipped};
}
async function serve(req,res){
 const b=protectedRequest(req,res,{maxBytes:650000});verifyStaff(req);
 if(b.action==="config")return res.status(200).json(configInfo());
 if(b.action==="setup")return res.status(200).json(await setup());
 if(b.action==="profiles"){const data=await rows("Student_Career_Profiles");return res.status(200).json({headers:HEADERS.Student_Career_Profiles,rows:data});}
 const all=await rows(TAB);
 if(b.action==="list")return res.status(200).json({jobs:list(all)});
 if(b.action==="detail"){
  if(!UUID.test(b.id||""))throw error(400,"Invalid campaign ID.");
  const d=detail(all,b.id);if(!d.job)throw error(404,"Campaign not found.");return res.status(200).json(d);
 }
 if(b.action==="preview"||b.action==="create"){
  const name=clean(b.name,100),source=clean(b.source,150);
  if(!name||!source||b.consentConfirmed!==true)throw error(400,"Campaign name, actual opt-in source and staff confirmation are required.");
  const c={template:templateName()};const optouts=await globalOptOuts({required:true});
  const {eligible,skipped}=normalizeRecipients(b.recipients,source,optouts,c.template,all);
  if(b.action==="preview")return res.status(200).json({eligible:eligible.length,skipped,template:c.template,review:eligible.slice(0,25)});
  if(!UUID.test(b.id||""))throw error(400,"Invalid campaign ID.");
  if(all.some(r=>r[0]===b.id))return res.status(200).json(detail(all,b.id));
  if(!eligible.length)throw error(400,"No eligible recipients remain.");
  if(eligible.length!==b.expectedEligible)throw error(409,"Eligibility changed since preview. Review the campaign again.");
  if(all.length+eligible.length>10000)throw error(409,"Campaign database capacity reached.");
  const id=(await tabIds())[TAB],now=new Date().toISOString();
  await apply([claim(id,"campaign:"+b.id),append(id,eligible.map(r=>[b.id,name,r.name,r.phone,"Granted",r.source,now,c.template,"PENDING","","","","","",""]))]);
  return res.status(200).json(detail(await rows(TAB),b.id));
 }
 if(b.action==="send"){
  if(!enabled())throw error(403,"Live sending is disabled. Configure the shared WhatsApp router and approved template first.");
  const c=waConfig({campaign:true});
  if(!UUID.test(b.id||"")||b.confirm!==true)throw error(400,"Explicit campaign confirmation is required.");
  if(!all.some(r=>r[0]===b.id))throw error(404,"Campaign not found.");
  const optouts=await globalOptOuts({required:true});
  const sheet=(await tabIds())[TAB];
  const pending=all.map((r,i)=>({r,i})).filter(x=>x.r[0]===b.id&&x.r[8]==="PENDING").slice(0,8);
  if(!pending.length)return res.status(200).json(detail(all,b.id));
  const requests=[],live=[];
  const already=new Set(all.filter(r=>r[7]===c.template&&["CLAIMED","ACCEPTED","UNCERTAIN","FAILED"].includes(r[8])).map(r=>String(r[3])));
  for(const {r,i} of pending){
   const p=phone(r[3]),index=i+1;
   if(!p||r[4]!=="Granted"||optouts.has(p)||r[7]!==c.template||already.has(p)){
    requests.push(update(sheet,index,8,["SKIPPED","","","","","","Opted out, invalid, template changed or attempted earlier."]));continue;
   }
   // A named range with an explicitly supplied unique ID is an atomic, persistent
   // claim. Sheets rejects duplicate IDs, so concurrent workers cannot both send.
   requests.push(claim(sheet,"send:"+c.template+":"+p),update(sheet,index,8,["CLAIMED","",new Date().toISOString(),"","","","Do not automatically retry."]));
   live.push({p,index});already.add(p);
  }
  if(requests.length)await apply(requests); // fail closed: no Meta call if claim is uncertain
  // Limited parallelism; one click drives further batches from the browser.
  for(let i=0;i<live.length;i+=4){
   const part=live.slice(i,i+4);
   const results=await Promise.all(part.map(async x=>({...x,result:await sendMeta(x.p,{...templatePayload(c),biz_opaque_callback_data:"career:"+b.id})})));
   await apply(results.flatMap(x=>[update(sheet,x.index,8,[x.result.status,x.result.messageId||"",new Date().toISOString()]),update(sheet,x.index,14,[x.result.detail])]));
  }
  return res.status(200).json(detail(await rows(TAB),b.id));
 }
 throw error(400,"Unsupported campaign action.");
}
export default async function handler(req,res){try{await serve(req,res);}catch(e){return handleError(res,e,{clearOn401:true});}}
