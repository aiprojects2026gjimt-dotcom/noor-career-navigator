import {randomUUID} from "node:crypto";
import {error} from "./admin-auth.js";
import {phone,rows,tabIds,append,update,claim,apply,globalOptOuts} from "./career-data.js";
import {start,prompt,advance,clean,profileRow} from "../career-flow.js";
import {sendMeta,interactionPayload} from "./whatsapp-career.js";
const TAB="Career_Sessions";
async function statusUpdate(status){
 const msgId=clean(status?.id,200),state=String(status?.status||"").toUpperCase();
 if(!msgId||!["SENT","DELIVERED","READ","FAILED"].includes(state))return;
 const data=await rows("Career_Campaigns"),tag=String(status.biz_opaque_callback_data||""),recipient=phone(status.recipient_id);
 const i=data.findIndex(r=>r[9]===msgId||(tag==="career:"+r[0]&&recipient&&String(r[3])===recipient&&["CLAIMED","ACCEPTED","UNCERTAIN"].includes(r[8])&&(!r[9]||r[9]===msgId)));
 if(i<0)return;
 const row=data[i],rank={"":0,"AWAITING WEBHOOK":0,SENT:1,FAILED:2,DELIVERED:3,READ:4};
 if((rank[state]??0)<=(rank[row[11]]??0))return;
 const timestamp=Number(status.timestamp),at=timestamp>0?new Date(timestamp*1000).toISOString():new Date().toISOString();
 const delivered=row[12]||(state==="DELIVERED"?at:""),read=row[13]||(state==="READ"?at:"");
 await apply([update((await tabIds()).Career_Campaigns,i+1,11,[state,delivered,read])]);
}
export async function route(body){
 if(body.action==="status"){await statusUpdate(body.status);return {handled:true};}
 if(body.action!=="message")throw error(400,"Unsupported webhook action.");
 const m=body.message,number=phone(m?.from),mid=clean(m?.id,200);
 if(!number||!mid)return {handled:false};
 const text=m.type==="text"?clean(m.text?.body,120).toLowerCase():"";
 const id=m.type==="interactive"?(m.interactive?.button_reply?.id||m.interactive?.list_reply?.id||""):m.type==="button"?(m.button?.payload||""):"";
 const stop=/^(stop|unsubscribe|opt[\s-]?out|stop messages|stop marketing|stop sending messages)[.!\s]*$/i.test(text);
 if(stop){
  const optout=await rows("Career_OptOuts");
  if(!optout.some(r=>phone(r[0])===number)){
   const sh=(await tabIds()).Career_OptOuts;
   await apply([claim(sh,"optout:"+number),append(sh,[[number,new Date().toISOString()]])]);
  }
  return {handled:true}; // Local opt-out saved; no further automatic messages.
 }
 if(text!=="career"&&!(typeof id==="string"&&id.startsWith("career_")))return {handled:false};
 if((await globalOptOuts({required:true})).has(number))return {handled:true}; // no campaign contact for opt-outs
 const events=await rows(TAB);
 if(events.some(r=>r[0]===mid))return {handled:true};
 let old=null;for(let i=events.length-1;i>=0;i--)if(String(events[i][2])===number){old=events[i];break;}
 let state,sid;
 if(text==="career"||id==="career_start"||id==="career_later"){
  sid=randomUUID();state={...start(),profileId:sid,name:clean(body.contact?.profile?.name,100)||"Student"};
  if(id==="career_later")state=advance(state,"Maybe Later");
 }else{
  if(!old)return {handled:true};
  try{state=JSON.parse(old[3]);sid=String(old[1]);}catch{throw error(503,"Career session invalid.");}
 if (state.node === "done") {
  const sh = (await tabIds())[TAB];

  await apply([
    claim(sh, "wa_message:" + mid),
    append(sh, [[
      mid,
      sid,
      number,
      JSON.stringify(state),
      new Date().toISOString()
    ]])
  ]);

  const result = await sendMeta(number, {
    type: "text",
    text: {
      body: "Your previous career guidance session is complete. To start a new session, please type UG."
    }
  });

  if (result.status !== "ACCEPTED")
    console.warn("Career restart reminder not confirmed:", result.status);

  return {
    handled: true,
    replyStatus: result.status
  };
}

const expected="career_"+state.node+"_";
  if(!id.startsWith(expected))return {handled:true}; // Ignore stale or wrong-node buttons.
  const n=id.slice(expected.length);
  if(!/^\d+$/.test(n))return {handled:true};
  const val=prompt(state).options[Number(n)];
  if(val===undefined)return {handled:true};
  state=advance(state,val);
 }
 const ids=await tabIds(),sh=ids[TAB];
 const reqs=[claim(sh,"wa_message:"+mid)];
 // A single successor per saved state prevents duplicate concurrent transitions.
 if(old&&text!=="career"&&id!=="career_start"&&id!=="career_later")reqs.push(claim(sh,"wa_next:"+old[0]));
 reqs.push(append(sh,[[mid,sid,number,JSON.stringify(state),new Date().toISOString()]]));
 if(state.node==="done"&&state.consent)reqs.push(claim(ids.Student_Career_Profiles,"wa_profile:"+sid),append(ids.Student_Career_Profiles,[profileRow(state,{id:sid,channel:"WhatsApp",name:state.name||"Student",mobile:number})]));
 await apply(reqs);
const reply = interactionPayload(state, prompt(state));

if (state.node === "done" && reply.type === "text") {
  reply.text.body +=
    "\n\nTo start a new career guidance session, please type UG.";
}

const result = await sendMeta(number, reply);
 if(result.status!=="ACCEPTED")console.warn("Career reply not confirmed:",result.status);
 return {handled:true,replyStatus:result.status};
}
