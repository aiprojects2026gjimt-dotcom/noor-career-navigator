// Internal HTTPS forwarding endpoint. NOT a Meta callback URL.
// The existing router must verify the original Meta webhook signature first.
import {bridgeConfigured,bridgeAuthorized} from "../lib/bridge-auth.js";
import {route} from "../lib/career-webhook.js";
import {error,handleError} from "../lib/admin-auth.js";
export default async function handler(req,res){
 res.setHeader("Cache-Control","no-store");
 try{
  if(req.method!=="POST")throw error(405,"POST required.");
  if(!bridgeConfigured())throw error(503,"Shared router not configured.");
  if(!bridgeAuthorized(req.headers["x-career-bridge"]))throw error(403,"Unauthorized bridge.");
  if(!/^application\/json(?:;|$)/i.test(req.headers["content-type"]||""))throw error(415,"JSON required.");
  if(Number(req.headers["content-length"])>30000)throw error(413,"Payload too large.");
  let b;try{b=typeof req.body==="string"?JSON.parse(req.body):req.body;}catch{throw error(400,"Invalid JSON.");}
  if(!b||typeof b!=="object"||Array.isArray(b)||Buffer.byteLength(JSON.stringify(b))>30000)throw error(400,"Invalid bridge payload.");
  if(String(b.phoneNumberId)!==process.env.WA_PHONE_NUMBER_ID)return res.status(200).json({handled:false});
  if(b.action==="message"&&b.message?.type==="text"&&/^(ug|career)[.!\s]*$/i.test(String(b.message.text?.body||"").trim()))b={...b,message:{...b.message,text:{body:"career"}}};
  if(b.action==="status"&&!String(b.status?.biz_opaque_callback_data||"").startsWith("career:"))return res.status(200).json({handled:false});
  return res.status(200).json(await route(b));
 }catch(e){return handleError(res,e);}
}
