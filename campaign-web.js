import {readExcel} from "./excel-import.js";
const $=id=>document.getElementById(id);
let records=[],headers=[],draft=null,jobId="",live=false,running=false,paused=false,working=false,job=null,authenticated=false;
function notice(t="",err=false){$("notice").textContent=t;$("notice").className="notice"+(err?" error":"");}
async function api(action,body={}){
 const r=await fetch("/api/campaign",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({action,...body}),cache:"no-store",credentials:"same-origin"});
 let d;try{d=await r.json();}catch{throw Error("Campaign backend unavailable.");}
 if(!r.ok){if(r.status===401){authenticated=false;$("workspace").hidden=true;$("gate").hidden=false;$("gateCopy").textContent="Please sign in to continue.";$("signOut").hidden=true;paused=true;clearPrivate();}throw Error(d.error||"Campaign request failed.");}return d;
}
function stats(el,items){el.replaceChildren();for(const [name,n] of items){const b=document.createElement("div");b.className="stat";const small=document.createElement("small"),strong=document.createElement("strong");small.textContent=name;strong.textContent=n;b.append(small,strong);el.append(b);}}
function table(el,values){el.replaceChildren();for(const valuesRow of values){const tr=document.createElement("tr");for(const v of valuesRow){const td=document.createElement("td");td.textContent=v??"";tr.append(td);}el.append(tr);}}
function lock(){for(const id of ["file","campaignName","source","consent","phoneCol","nameCol","optCol","sourceCol","setup","refresh","campaignSelect","loadProfiles","signOut"])$(id).disabled=working||running;$("preview").disabled=!records.length||working||running;$("create").disabled=working||running||!draft;$("cancelReview").disabled=working;$("send").disabled=!live||!job?.pending||running||working;$("pause").disabled=!running;}
function invalidate(){draft=null;$("review").hidden=true;lock();}
function norm(s){return String(s).toLowerCase().replace(/[^a-z0-9]/g,"");}
function columns(id,names,optional){
 const el=$(id);el.replaceChildren(new Option(optional?"Not provided":"Select column",""));
 headers.forEach((h,i)=>el.add(new Option(h||"Column "+(i+1),String(i))));
 const match=headers.findIndex(h=>names.includes(norm(h)));
 if(match>=0)el.value=String(match);
}
$("file").onchange=async()=>{
 invalidate();records=[];headers=[];notice();working=true;lock();
 try{
  const file=$("file").files[0];if(!file)return;
  const rows=await readExcel(file);
  if(rows.length<2||rows.length>2001)throw Error("File must contain headings and 1–2,000 student rows.");
  headers=rows[0].map((v,i)=>String(v||"Column "+(i+1)).trim());records=rows.slice(1);
  columns("phoneCol",["whatsappnumber","whatsapp","mobilenumber","mobile","phone","phonenumber","contactnumber","studentmobile","number"],false);
  columns("nameCol",["studentname","name","fullname"],true);
  columns("optCol",["optinstatus","optin","consent","consentstatus"],true);
  columns("sourceCol",["optinsource","consentsource"],true);
  $("fileInfo").textContent=file.name+" · "+records.length+" rows (before validation)";
 }catch(e){$("fileInfo").textContent=e.message;notice(e.message,true);}
 finally{working=false;lock();}
};
for(const id of ["campaignName","source","consent","phoneCol","nameCol","optCol","sourceCol"])$(id).addEventListener("change",invalidate);
function payload(){
 if(!records.length||$("phoneCol").value==="")throw Error("Upload and select the WhatsApp number column.");
 if(!$("consent").checked)throw Error("Confirm genuine prior WhatsApp consent; do not upload an unconsented list.");
 if(!$("campaignName").value.trim()||!$("source").value.trim())throw Error("Enter a campaign name and opt-in source.");
 const get=(row,id)=>$(id).value===""?"":String(row[Number($(id).value)]??"");
 return {name:$("campaignName").value.trim(),source:$("source").value.trim(),consentConfirmed:true,recipients:records.map(r=>({phone:get(r,"phoneCol"),name:get(r,"nameCol"),optIn:get(r,"optCol"),source:get(r,"sourceCol")}))};
}
async function loadList(wanted=jobId){
 const d=await api("list"),sel=$("campaignSelect");sel.replaceChildren(new Option("Select campaign",""));
 for(const j of d.jobs)sel.add(new Option(j.name+" ("+j.total+" recipients)",j.id));
 if(d.jobs.some(j=>j.id===wanted))sel.value=wanted;else if(d.jobs.length)sel.value=d.jobs[0].id;
 jobId=sel.value;if(jobId)await loadDetail();else{job=null;$("campaignDetail").hidden=true;}lock();
}
function showDetail(d){
 job=d.job;if(!job)return;
 $("campaignDetail").hidden=false;
 stats($("campaignStats"),[["Total queued",job.total],["Pending",job.pending],["API accepted",job.accepted],["Delivered / read",job.delivered],["Failed",job.failed],["Needs review",job.uncertain],["Skipped",job.skipped],["Read",job.read]]);
 const done=job.total-job.pending;$("bar").style.width=(job.total?done/job.total*100:0)+"%";
 $("progressText").textContent=done+" of "+job.total+" processed or claimed · "+job.pending+" pending";
 table($("statusRows"),d.recipients.map(r=>[r.name,r.phone,r.status,r.delivery||"—",r.detail||""]));lock();
}
async function loadDetail(){if(jobId)showDetail(await api("detail",{id:jobId}));else{$("campaignDetail").hidden=true;job=null;}lock();}
async function busy(fn){if(working||running)return;working=true;lock();notice();try{await fn();}catch(e){notice(e.message,true);}finally{working=false;lock();}}
$("preview").onclick=()=>busy(async()=>{
 const p=payload(),r=await api("preview",p);draft={p,eligible:r.eligible,id:crypto.randomUUID()};
 $("review").hidden=false;$("reviewTemplate").textContent=r.template;
 stats($("reviewStats"),[["File rows",p.recipients.length],["Eligible",r.eligible],["Invalid",r.skipped.invalid],["Duplicate",r.skipped.duplicate]]);
 $("skipDetails").textContent="Excluded: "+r.skipped.denied+" not opted in, "+r.skipped.optOut+" opted out, "+r.skipped.alreadyAttempted+" previously queued / attempted. First 25 eligible shown.";
 table($("reviewRows"),r.review.map(x=>[x.name,x.phone,x.source]));if(!r.eligible){draft=null;notice("No eligible recipients.",true);}
});
$("cancelReview").onclick=invalidate;
$("create").onclick=()=>busy(async()=>{
 if(!draft)return;
 const d=await api("create",{...draft.p,id:draft.id,expectedEligible:draft.eligible});
 jobId=d.job.id;draft=null;$("review").hidden=true;$("file").value="";records=[];$("fileInfo").textContent="Campaign saved.";notice("Campaign saved. No WhatsApp message has been sent yet.");await loadList(jobId);
});
$("setup").onclick=()=>busy(async()=>{if(!confirm("Initialize the separate Career database? Existing records will not be replaced."))return;await api("setup");notice("Career database initialized.");await loadList();});
$("refresh").onclick=()=>busy(()=>loadList());
$("campaignSelect").onchange=()=>busy(async()=>{jobId=$("campaignSelect").value;await loadDetail();});
$("pause").onclick=()=>{paused=true;$("pause").disabled=true;notice("Paused after the current batch finishes. Pending recipients remain saved.");};
$("send").onclick=async()=>{
 if(!live||!job?.pending||running||working)return;
 if(!confirm("Send the approved "+job.template+" WhatsApp invitation to "+job.pending+" pending, opted-in students? Meta charges may apply."))return;
 running=true;paused=false;lock();
 try{
  while(!paused&&authenticated&&job?.pending){
   const prev=job.pending;notice("Sending the next batch…");
   showDetail(await api("send",{id:jobId,confirm:true}));
   if(job.pending>=prev)throw Error("No progress. Refresh and inspect the campaign before resuming.");
   if(job.pending&&!paused)await new Promise(r=>setTimeout(r,1600));
  }
  if(!paused)notice("Campaign processing finished. Review accepted, failed and uncertain statuses. Delivery updates require webhooks.");
 }catch(e){notice(e.message+" Refresh before resuming. Claimed messages will not be retried automatically.",true);}
 finally{running=false;lock();}
};
function clearPrivate(){
 records=[];headers=[];draft=null;job=null;jobId="";$("file").value="";$("fileInfo").textContent="No file selected.";$("campaignName").value="";$("source").value="";$("consent").checked=false;
 for(const id of ["reviewRows","statusRows","profileRows","profileHead","campaignStats","reviewStats"])$(id).replaceChildren();
 $("campaignSelect").replaceChildren(new Option("No campaigns",""));$("campaignDetail").hidden=true;$("review").hidden=true;$("profilesWrap").hidden=true;
 $("profileInfo").textContent="View saved student responses from the new career workbook.";
}
async function auth(action,body={}){
 const r=await fetch("/api/login",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({action,...body}),credentials:"same-origin",cache:"no-store"});
 const d=await r.json();if(!r.ok)throw Error(d.error||"Sign-in unavailable.");return d;
}
async function openWorkspace(){
 const c=await api("config");authenticated=true;live=c.liveEnabled;$("mode").textContent=live?"Live sending enabled":"Sending disabled";$("mode").className="badge"+(live?"":" off");$("template").value=c.template;$("workspace").hidden=false;$("gate").hidden=true;$("signOut").hidden=false;
 try{await loadList();}catch(e){notice(e.message,true);}lock();
}
$("loginForm").onsubmit=async e=>{
 e.preventDefault();$("signIn").disabled=true;notice();
 try{await auth("login",{username:$("username").value,password:$("password").value});$("password").value="";await openWorkspace();}
 catch(e){notice(e.message,true);}finally{$("signIn").disabled=false;$("password").value="";}
};
$("signOut").onclick=async()=>{
 if(working||running)return;
 try{await auth("logout");authenticated=false;live=false;clearPrivate();notice();$("workspace").hidden=true;$("gate").hidden=false;$("signOut").hidden=true;$("mode").textContent="Not signed in";$("mode").className="badge off";$("gateCopy").textContent="Enter your Career Navigator staff account.";}
 catch(e){notice(e.message,true);}
 lock();
};
$("loadProfiles").onclick=()=>busy(async()=>{
 const d=await api("profiles");$("profileHead").replaceChildren();
 for(const name of d.headers){const h=document.createElement("th");h.textContent=name;$("profileHead").append(h);}
 table($("profileRows"),d.rows);$("profilesWrap").hidden=false;$("profileInfo").textContent=d.rows.length+" saved student profiles.";
});
(async()=>{
 try{const s=await auth("session");if(s.authenticated)await openWorkspace();else{$("mode").textContent="Not signed in";}}
 catch(e){$("gateCopy").textContent=e.message;}
 lock();
})();
