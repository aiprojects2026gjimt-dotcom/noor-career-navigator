// EXAMPLE for the existing verified, server-side Meta callback (not deployed yet).
// Do not install until the actual live callback has been reviewed.
// Only call these helpers AFTER Meta request signature validation.
const isStop=text=>/^(stop|unsubscribe|opt[\s-]?out|stop messages|stop marketing|stop sending messages)[.!\s]*$/i.test(text);
const isEntry=text=>/^(ug|career)[.!\s]*$/i.test(text);
function endpoint(){
 const origin=process.env.CAREER_BRIDGE_ORIGIN;
 if(!origin||!/^https:\/\/[a-z0-9-]+\.vercel\.app$/.test(origin))throw Error("Set exact UG production Vercel origin.");
 return origin+"/api/career-bridge";
}
async function forward(body){
 if(!/^[a-f0-9]{64}$/i.test(process.env.CAREER_BRIDGE_SECRET||""))throw Error("Bridge secret missing.");
 const r=await fetch(endpoint(),{method:"POST",headers:{"Content-Type":"application/json","X-Career-Bridge":process.env.CAREER_BRIDGE_SECRET},body:JSON.stringify(body),redirect:"error",signal:AbortSignal.timeout(20000)});
 if(!r.ok)throw Error("UG bridge unavailable: "+r.status);
 return r.json();
}
export async function forwardCareerMessage(value,message){
 const phoneNumberId=String(value?.metadata?.phone_number_id||"");
 const text=String(message?.text?.body||"").trim();
 const id=message?.button?.payload||message?.interactive?.button_reply?.id||message?.interactive?.list_reply?.id||"";
 const stop=isStop(text);
 if(!stop&&!isEntry(text)&&!String(id).startsWith("career_"))return false;
 if(phoneNumberId!==process.env.WA_PHONE_NUMBER_ID)return false;
 // STOP remains handled by existing global opt-out logic. Forward to UG too.
 // A UG-specific event must NEVER be offered to MBA if forwarding fails.
 const contact=(value.contacts||[]).find(c=>c.wa_id===message.from);
 try{await forward({action:"message",phoneNumberId,message,contact});}
 catch(e){if(!stop)throw e;console.warn("UG opt-out forwarding failed; preserve global STOP handling.");}
 return !stop;
}
export async function forwardCareerStatus(value,status){
 const phoneNumberId=String(value?.metadata?.phone_number_id||"");
 if(phoneNumberId!==process.env.WA_PHONE_NUMBER_ID||!String(status?.biz_opaque_callback_data||"").startsWith("career:"))return false;
 // Only UG-tagged campaign statuses are forwarded; old status handler still runs.
 await forward({action:"status",phoneNumberId,status});
 return true;
}
