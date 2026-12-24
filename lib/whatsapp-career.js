import {error} from "./admin-auth.js";
export function waConfig({campaign=false}={}){
 const token=process.env.WA_ACCESS_TOKEN,phone=process.env.WA_PHONE_NUMBER_ID,version=process.env.WA_GRAPH_VERSION;
 if(!token||!/^\d{5,30}$/.test(phone||"")||!/^v\d{1,3}\.\d+$/.test(version||""))throw error(503,"Configure WA_ACCESS_TOKEN, WA_PHONE_NUMBER_ID and WA_GRAPH_VERSION on Vercel.");
 const template=process.env.CAREER_TEMPLATE_NAME,language=process.env.CAREER_TEMPLATE_LANGUAGE||"en";
 if(campaign&&(!/^[a-z0-9_]{1,128}$/.test(template||"")||!/^\w{2,12}$/.test(language)))throw error(503,"Set the approved career welcome template and language.");
 return {token,phone,version,template,language};
}
export async function sendMeta(to,body){
 const {token,phone,version}=waConfig();
 let res;
 try{res=await fetch("https://graph.facebook.com/"+version+"/"+phone+"/messages",{method:"POST",headers:{Authorization:"Bearer "+token,"Content-Type":"application/json"},body:JSON.stringify({messaging_product:"whatsapp",recipient_type:"individual",to,...body}),redirect:"error",signal:AbortSignal.timeout(9000)});}
 catch{return {status:"UNCERTAIN",detail:"Network outcome unknown; do not auto-retry."};}
 let data={};try{data=await res.json();}catch{}
 if(res.ok&&typeof data.messages?.[0]?.id==="string")return {status:"ACCEPTED",messageId:data.messages[0].id,detail:"API accepted; awaiting webhook."};
 // 5xx or inconsistent response might have been accepted; never retry automatically.
 if(res.status>=500||res.ok)return {status:"UNCERTAIN",detail:"Meta outcome unknown (HTTP "+res.status+")."};
 return {status:"FAILED",detail:"Meta rejected (HTTP "+res.status+(data.error?.code?"; code "+String(data.error.code).slice(0,20):"")+")"};
}
export function templatePayload(c){
 return {type:"template",template:{name:c.template,language:{code:c.language},components:[{type:"button",sub_type:"quick_reply",index:"0",parameters:[{type:"payload",payload:"career_start"}]},{type:"button",sub_type:"quick_reply",index:"1",parameters:[{type:"payload",payload:"career_later"}]}]}};
}
export function interactionPayload(state,prompt){
 const body={text:prompt.message};
if (!prompt.options.length) {
  const message = state.counselling === "Yes"
    ? "Thank you! Your counselling request has been recorded. The GJIMT career guidance team can follow up with you."
    : state.consent
      ? "Thank you for completing your career guidance session! Your responses have been saved. Wishing you success in your next career step."
      : prompt.message;

  return {
    type: "text",
    text: { body: message }
  };
}
 const options=prompt.options.map((title,i)=>({id:"career_"+state.node+"_"+i,title}));
 if(options.length<=3)return {type:"interactive",interactive:{type:"button",body,action:{buttons:options.map(o=>({type:"reply",reply:{id:o.id,title:o.title.slice(0,20)}}))}}};
 return {type:"interactive",interactive:{type:"list",body,action:{button:"Choose option",sections:[{title:"Career guidance",rows:options.map(o=>({id:o.id,title:o.title.slice(0,24)}))}]}}};
}
