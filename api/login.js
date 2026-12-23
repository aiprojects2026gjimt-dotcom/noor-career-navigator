import {protectedRequest,login,handleError,verifyStaff,clearSession,signedIn,error} from "../lib/admin-auth.js";
export default async function handler(req,res){
 try{
  const b=protectedRequest(req,res);
  if(b.action==="logout"){clearSession(res);return res.status(200).json({authenticated:false});}
  if(b.action==="session"){
   try{return res.status(200).json(signedIn(verifyStaff(req)));}
   catch(e){if(e.status!==401)throw e;clearSession(res);return res.status(200).json({authenticated:false});}
  }
  if(b.action==="login")return login(req,res,b);
  throw error(400,"Unsupported login action.");
 }catch(e){return handleError(res,e);}
}
