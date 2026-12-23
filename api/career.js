import {protectedRequest,error,handleError} from "../lib/admin-auth.js";
import {advance,start,profileRow,clean} from "../career-flow.js";
import {rows,tabIds,claim,append,apply,phone} from "../lib/career-data.js";
const limits=new Map(),uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
export default async function handler(req,res){
 try{
  const body=protectedRequest(req,res);
  if(body.action!=="submit"||!uuid.test(body.id||"")||!Array.isArray(body.answers)||body.answers.length>50||body.website)throw error(400,"Invalid submission.");
  const ip=String(req.headers["x-vercel-forwarded-for"]||"unknown").split(",")[0],now=Date.now();
  for(const [k,v] of limits)if(v.until<now)limits.delete(k);
  const l=limits.get(ip)||{n:0,until:now+600000};
  if(l.n>=10||limits.size>10000)throw error(429,"Too many submissions. Please try later.");
  l.n++;limits.set(ip,l);
  let s=start();try{for(const a of body.answers)s=advance(s,a);}catch{throw error(400,"Invalid career answers. Please restart.");}
  const name=clean(body.name,100),mobile=phone(body.phone);
  if(!s.consent||s.node!=="done"||!name||!mobile)throw error(400,"Complete the guidance, consent, name and valid Indian phone number.");
  const existing=await rows("Student_Career_Profiles");
  if(existing.some(r=>r[0]===body.id))return res.status(200).json({saved:true});
  const sheet=(await tabIds()).Student_Career_Profiles;
  await apply([claim(sheet,"web:"+body.id),append(sheet,[profileRow(s,{id:body.id,channel:"Website",name,mobile})])]);
  return res.status(200).json({saved:true});
 }catch(e){return handleError(res,e);}
}
