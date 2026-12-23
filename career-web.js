import {start,prompt,advance} from "./career-flow.js";
const $=id=>document.getElementById(id);
let state=start(),answers=[],submissionId=crypto.randomUUID(),sending=false,saved=false;
function msg(t,err=false){$("notice").textContent=t;$("notice").className="notice"+(err?" error":"");}
function render(){
 const p=prompt(state);$("message").textContent=p.message;$("choices").replaceChildren();
 for(const choice of p.options){const b=document.createElement("button");b.textContent=choice;b.type="button";b.onclick=()=>{answers.push(choice);state=advance(state,choice);render();};$("choices").append(b);}
 $("saveForm").hidden=state.node!=="done"||!state.consent||saved;
 if(state.node==="done"&&!state.consent)msg("No survey responses were saved.");
}
$("restart").onclick=()=>{if(sending)return;if(answers.length&&!saved&&!confirm("Start a new career guidance session?"))return;state=start();answers=[];submissionId=crypto.randomUUID();saved=false;$("saveForm").reset();msg("");render();};
$("saveForm").onsubmit=async e=>{
 e.preventDefault();if(sending||saved)return;sending=true;$("submit").disabled=true;$("restart").disabled=true;msg("Saving your responses…");
 try{
  const r=await fetch("/api/career",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({action:"submit",id:submissionId,answers,name:$("studentName").value,phone:$("studentPhone").value,website:$("website").value}),cache:"no-store"});
  const d=await r.json();if(!r.ok||!d.saved)throw Error(d.error||"Could not save.");
  saved=true;$("saveForm").reset();render();msg("Your career preferences have been saved. Thank you!");
 }catch(e){msg(e.message+" Please retry without restarting.",true);}
 finally{sending=false;$("submit").disabled=false;$("restart").disabled=false;}
};
render();
