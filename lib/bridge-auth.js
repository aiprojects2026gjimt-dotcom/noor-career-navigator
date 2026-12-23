import {createHash,timingSafeEqual} from "node:crypto";
export function bridgeConfigured(){
 return process.env.VERCEL_ENV==="production"&&process.env.CAREER_SHARED_ROUTER_READY==="YES"&&
 /^[0-9]{5,30}$/.test(process.env.WA_PHONE_NUMBER_ID||"")&&
 /^[a-f0-9]{64}$/i.test(process.env.CAREER_BRIDGE_SECRET||"");
}
const hash=x=>createHash("sha256").update(String(x)).digest();
export function bridgeAuthorized(value){
 return bridgeConfigured()&&timingSafeEqual(hash(value||""),hash(process.env.CAREER_BRIDGE_SECRET));
}
