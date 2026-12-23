import test from "node:test";
import assert from "node:assert/strict";
import {randomBytes,randomUUID} from "node:crypto";
const id="CAREER_WORKBOOK_TEST_123456789",opt="MBA_OPTOUT_WORKBOOK_123456789",origin="https://noor-career-navigator.vercel.app";
const auth={password:"test-strong-password",secret:randomBytes(32).toString("base64")};
const b64=x=>Buffer.from(JSON.stringify(x)).toString("base64url");
Object.assign(process.env,{VERCEL_ENV:"production",CAREER_ORIGIN:origin,CAREER_ADMIN_AUTH:JSON.stringify(auth),GCP_PROJECT_ID:"noor-career-test",GCP_PROJECT_NUMBER:"12345678901",GCP_WORKLOAD_IDENTITY_POOL_ID:"vercel-career",GCP_WORKLOAD_IDENTITY_POOL_PROVIDER_ID:"vercel",GCP_SERVICE_ACCOUNT_EMAIL:"career-test@noor-career-test.iam.gserviceaccount.com",VERCEL_OIDC_TOKEN:b64({alg:"RS256"})+"."+b64({exp:Math.floor(Date.now()/1000)+3600,sub:"test"})+".ZmFrZQ",CAREER_SHEET_ID:id,GLOBAL_OPTOUT_SHEET_ID:opt,CAREER_TEMPLATE_NAME:"noor_career_welcome",WA_ACCESS_TOKEN:"mock-token",WA_PHONE_NUMBER_ID:"123456789",WA_GRAPH_VERSION:"v99.0",CAREER_BRIDGE_SECRET:randomBytes(32).toString("hex"),CAREER_SHARED_ROUTER_READY:"YES",CAREER_SEND_ENABLED:"NO"});
const {default:campaign}=await import("../api/campaign.js"),{default:career}=await import("../api/career.js"),{default:login}=await import("../api/login.js"),{default:webhook}=await import("../api/career-bridge.js");
const original=globalThis.fetch;
let db={sheets:{},claims:[]},metaSends=[],optOuts=[["WhatsApp Number","Opt-out Date"],["919000000002","2026-12-23"]];
function sid(state,id){return Object.values(state.sheets).find(s=>s.sheetId===id);}
function commit(reqs){
 const next=structuredClone(db);
 for(const q of reqs){
  if(q.addSheet){const p=q.addSheet.properties;if(next.sheets[p.title]||sid(next,p.sheetId))throw Error("duplicate tab");next.sheets[p.title]={sheetId:p.sheetId,title:p.title,gridProperties:p.gridProperties,values:[]};}
  else if(q.addNamedRange){const id=q.addNamedRange.namedRange.namedRangeId;if(next.claims.includes(id))throw Error("duplicate claim");next.claims.push(id);}
  else if(q.appendCells){const a=q.appendCells,s=sid(next,a.sheetId);s.values.push(...a.rows.map(r=>r.values.map(c=>c.userEnteredValue.stringValue)));}
  else if(q.updateCells){const a=q.updateCells,s=sid(next,a.start.sheetId);a.rows.forEach((r,i)=>{const k=a.start.rowIndex+i;s.values[k]||=[];r.values.forEach((c,j)=>s.values[k][a.start.columnIndex+j]=c.userEnteredValue.stringValue);});}
 }
 db=next;
}
globalThis.fetch=async(url,opts)=>{
 if(url.includes("sts.googleapis.com"))return Response.json({access_token:"test"});
 if(url.includes("iamcredentials.googleapis.com"))return Response.json({accessToken:"mock",expireTime:new Date(Date.now()+3600000).toISOString()});
 if(url.includes("graph.facebook.com")){const p=JSON.parse(opts.body);metaSends.push(p);return Response.json({messages:[{id:"wamid."+p.to+"."+metaSends.length}]});}
 if(url.includes(opt)){return Response.json({values:optOuts});}
 if(url.includes(id)){
  if(url.endsWith(":batchUpdate")){try{commit(JSON.parse(opts.body).requests);return Response.json({replies:[]});}catch{return Response.json({error:"conflict"},{status:400});}}
  if(url.includes("/values/")){const range=decodeURIComponent(url.split("/values/")[1].split("?")[0]),tab=range.match(/^'([^']+)'!/)[1];return db.sheets[tab]?Response.json({values:db.sheets[tab].values}):Response.json({error:"missing"},{status:404});}
  return Response.json({sheets:Object.values(db.sheets).map(({values,...properties})=>({properties}))});
 }
 throw Error("Unexpected URL "+url);
};
async function call(handler,body,{cookie="",bridge=""}={}){
 const req={method:"POST",body,headers:{origin,cookie,"content-type":"application/json","sec-fetch-site":"same-origin","x-vercel-forwarded-for":"192.0.2.50","x-career-bridge":bridge}};
 const res={code:200,headers:{},status(n){this.code=n;return this},json(d){this.data=d;return this},setHeader(k,v){this.headers[k]=v}};
 await handler(req,res);return res;
}
test("Career suite: private initialization, public profile validation, campaigns and authenticated shared-number bridge with mocked upstream",async()=>{
 try{
  assert.equal((await call(campaign,{action:"setup"})).code,401);
  const loginResult=await call(login,{action:"login",username:"admin",password:auth.password});const cookie=loginResult.headers["Set-Cookie"][0].split(";")[0],staff=(b)=>call(campaign,b,{cookie});
  let r=await staff({action:"setup"});assert.equal(r.code,200);assert.equal(Object.keys(db.sheets).length,4);
  r=await staff({action:"setup"});assert.equal(r.code,200);
  const profile={action:"submit",id:randomUUID(),name:"Test Student",phone:"9000000001",answers:["Let's Explore","BCA","Job","Data Analytics","Not Now","Finish"]};
  r=await call(career,profile);assert.equal(r.code,200);assert.equal(db.sheets.Student_Career_Profiles.values.length,2);
  r=await call(career,profile);assert.equal(r.code,200);assert.equal(db.sheets.Student_Career_Profiles.values.length,2);
  r=await call(career,{...profile,id:randomUUID(),answers:["Maybe Later"]});assert.equal(r.code,400);
  r=await staff({action:"profiles"});assert.equal(r.code,200);assert.equal(r.data.rows.length,1);assert.equal((await call(campaign,{action:"profiles"})).code,401);
  const request={name:"Sample campaign",source:"Test consent",consentConfirmed:true,recipients:[{name:"Student 1",phone:"9000000001"},{name:"Opt out",phone:"9000000002"},{name:"Student 3",phone:"9000000003"},{name:"Student 4",phone:"9000000004",optIn:"No"}]};
  r=await staff({action:"preview",...request});assert.equal(r.code,200);assert.equal(r.data.eligible,2);
  const cid=randomUUID();r=await staff({action:"create",id:cid,expectedEligible:2,...request});assert.equal(r.code,200);assert.equal(r.data.job.pending,2);assert.equal(metaSends.length,0);
  r=await staff({action:"send",id:cid,confirm:true});assert.equal(r.code,403);assert.equal(metaSends.length,0);
  // Opt-out during campaign: check every batch.
  optOuts.push(["919000000003","2026-12-23"]);
  process.env.CAREER_SEND_ENABLED="YES";process.env.CAREER_SHARED_ROUTER_READY="NO";r=await staff({action:"send",id:cid,confirm:true});assert.equal(r.code,403);assert.equal(metaSends.length,0);process.env.CAREER_SHARED_ROUTER_READY="YES";r=await staff({action:"send",id:cid,confirm:true});assert.equal(r.code,200);assert.equal(r.data.job.accepted,1);assert.equal(r.data.job.skipped,1);assert.equal(metaSends.length,1);
  r=await staff({action:"send",id:cid,confirm:true});assert.equal(r.code,200);assert.equal(metaSends.length,1);
  const forwardPayload=(payload,{valid=true,phoneId=process.env.WA_PHONE_NUMBER_ID}={})=>call(webhook,{phoneNumberId:phoneId,...payload},{bridge:valid?process.env.CAREER_BRIDGE_SECRET:"wrong"});
  const sendStatus=status=>forwardPayload({action:"status",status});
  r=await sendStatus({id:"wamid.919000000001.1",status:"delivered",timestamp:"1798000000",recipient_id:"919000000001",biz_opaque_callback_data:"career:"+cid});assert.equal(r.code,200);
  r=await sendStatus({id:"wamid.919000000001.1",status:"sent",timestamp:"1798000001",biz_opaque_callback_data:"career:"+cid});assert.equal(r.code,200);
  r=await sendStatus({id:"unrelated",status:"read"});assert.equal(r.data.handled,false);
  r=await staff({action:"detail",id:cid});assert.equal(r.data.job.delivered,1);
  const forward=(message,options)=>forwardPayload({action:"message",message,contact:{wa_id:message.from,profile:{name:"Test Student"}}},options);
  const msg={from:"919000000001",type:"text",text:{body:"UG"},id:"m1"};
  assert.equal((await forward(msg,{valid:false})).code,403);assert.equal(metaSends.length,1);
  assert.equal((await forward(msg,{phoneId:"999999999"})).code,200);assert.equal(metaSends.length,1);
  r=await forward({...msg,id:"ordinary-greeting",text:{body:"hi"}});assert.equal(r.data.handled,false);assert.equal(metaSends.length,1);
  r=await forward(msg);assert.equal(r.code,200);assert.equal(metaSends.length,2);
  r=await forward(msg);assert.equal(r.code,200);assert.equal(metaSends.length,2);
  r=await forward({from:"919000000001",type:"interactive",interactive:{button_reply:{id:"career_consent_0"}},id:"m2"});assert.equal(r.code,200);assert.equal(metaSends.length,3);
  r=await forward({from:"919000000001",type:"interactive",interactive:{button_reply:{id:"mba_start"}},id:"m3"});assert.equal(r.code,200);assert.equal(metaSends.length,3);
  r=await forward({from:"919000000001",type:"text",text:{body:"STOP"},id:"m4"});assert.equal(r.code,200);assert.equal(db.sheets.Career_OptOuts.values.length,2);
  r=await call(login,{action:"logout"},{cookie});assert.equal(r.code,200);assert.match(r.headers["Set-Cookie"][0],/Max-Age=0/);
 }finally{globalThis.fetch=original;}
});
