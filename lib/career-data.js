import {createHash} from "node:crypto";
import {serviceCredential,jsonFetch} from "./google.js";
import {error} from "./admin-auth.js";

export const HEADERS={
 Student_Career_Profiles:["Profile ID","Registration Date","Channel","Student Name","WhatsApp Number","Current Programme","Career Preference","Selected Path","Preferred Job Domain","Suggested Job Roles","Suggested Companies","Suggested Skills","Current CGPA","Graduation Percentage","Preferred PG Programme","Fee Budget","Recommended Colleges","Placement Assistance","Counselling Required","Consent","Follow-up Status"],
 Career_Sessions:["Event ID","Session ID","WhatsApp Number","State JSON","Updated At"],
 Career_Campaigns:["Campaign ID","Campaign Name","Student Name","WhatsApp Number","Opt-in Status","Opt-in Source","Opt-in Recorded At","Template Name","API Status","Message ID","Submitted At","Delivery Status","Delivered At","Read At","Details"],
 Career_OptOuts:["WhatsApp Number","Opt-out Date"]
};
const SCOPE="https://www.googleapis.com/auth/spreadsheets";
const RO="https://www.googleapis.com/auth/spreadsheets.readonly";
export const digest=str=>createHash("sha256").update(str).digest("hex");
export function parseSheetId(raw){
 const v=String(raw||"").trim();
 if(/^[A-Za-z0-9_-]{20,200}$/.test(v))return v;
 return v.match(/^https:\/\/docs\.google\.com\/spreadsheets\/d\/([A-Za-z0-9_-]{20,200})(?:\/|$)/)?.[1]||"";
}
export function careerId(){
 const id=parseSheetId(process.env.CAREER_SHEET_ID);
 if(!id)throw error(503,"Set CAREER_SHEET_ID in Vercel to the new career workbook URL.");
 if(id===parseSheetId(process.env.GLOBAL_OPTOUT_SHEET_ID))throw error(503,"Use a separate career workbook, not the existing MBA database.");
 return id;
}
export function phone(value){
 const raw=String(value??"").trim().replace(/^\+/,"").replace(/[ ()-]/g,"");
 if(/^[6-9]\d{9}$/.test(raw))return "91"+raw;
 if(/^91[6-9]\d{9}$/.test(raw))return raw;
 // Initial deployment targets Indian mobile numbers only.
 return "";
}
const root=id=>"https://sheets.googleapis.com/v4/spreadsheets/"+encodeURIComponent(id);
const range=tab=>encodeURIComponent("'"+tab.replace(/'/g,"''")+"'!A:U");
async function read(id,tab){
 const r=await jsonFetch(root(id)+"/values/"+range(tab)+"?valueRenderOption=UNFORMATTED_VALUE",{method:"GET",headers:{Authorization:"Bearer "+await serviceCredential(RO)}},"sheets");
 return r.values||[];
}
export async function rows(tab){
 if(!HEADERS[tab])throw error(500,"Unknown career worksheet.");
 const r=await read(careerId(),tab);
 if(!HEADERS[tab].every((v,i)=>r[0]?.[i]===v))throw error(503,"Career database is not initialized: "+tab+". Open Campaign Manager and click Initialize database.");
 if(r.length>10001)throw error(503,"Career worksheet capacity reached. Archive records with staff assistance.");
 return r.slice(1);
}
export async function meta(){
 return jsonFetch(root(careerId())+"?fields=sheets(properties(sheetId,title,gridProperties))",{method:"GET",headers:{Authorization:"Bearer "+await serviceCredential(RO)}},"sheets");
}
async function batch(requests){
 return jsonFetch(root(careerId())+":batchUpdate",{method:"POST",headers:{Authorization:"Bearer "+await serviceCredential(SCOPE),"Content-Type":"application/json"},body:JSON.stringify({requests})},"career");
}
export const cells=values=>({values:values.map(v=>({userEnteredValue:{stringValue:String(v??"")}}))});
export function append(sheetId,values){return {appendCells:{sheetId,rows:values.map(cells),fields:"userEnteredValue"}};}
export function update(sheetId,rowIndex,columnIndex,values){return {updateCells:{start:{sheetId,rowIndex,columnIndex},rows:[cells(values)],fields:"userEnteredValue"}};}
export function claim(sheetId,key){
 const id="c_"+digest(key);
 return {addNamedRange:{namedRange:{namedRangeId:id,name:id,range:{sheetId,startRowIndex:0,endRowIndex:1,startColumnIndex:0,endColumnIndex:1}}}};
}
export async function apply(requests){return batch(requests);}
export async function tabIds(){
 const m=await meta();const ids={};
 for(const s of m.sheets||[])ids[s.properties.title]=s.properties.sheetId;
 return ids;
}
export async function setup(){
 const id=careerId(),m=await meta(),existing=new Map((m.sheets||[]).map(s=>[s.properties.title,s.properties]));
 // Verify existing tabs before modifying anything.
 const planned=[],used=new Set((m.sheets||[]).map(s=>s.properties.sheetId));
 for(const [tab,headers] of Object.entries(HEADERS)){
  const match=existing.get(tab);
  if(match){
   const v=await read(id,tab);
   if(v.length&&!headers.every((h,i)=>v[0]?.[i]===h))throw error(409,"Header mismatch in "+tab+". No existing data was changed.");
   if(!v.length)planned.push(update(match.sheetId,0,0,headers));
  }else{
   let sheetId=100;while(used.has(sheetId))sheetId++;used.add(sheetId);
   planned.push({addSheet:{properties:{sheetId,title:tab,gridProperties:{rowCount:1000,columnCount:Math.max(21,headers.length),frozenRowCount:1}}}},update(sheetId,0,0,headers));
   planned.push({repeatCell:{range:{sheetId,startRowIndex:0,endRowIndex:1,startColumnIndex:0,endColumnIndex:headers.length},cell:{userEnteredFormat:{backgroundColor:{red:.09,green:.22,blue:.28},textFormat:{bold:true,foregroundColor:{red:1,green:1,blue:1}},wrapStrategy:"WRAP"}},fields:"userEnteredFormat"}});
  }
 }
 if(planned.length)await batch(planned);
 return {tabs:Object.keys(HEADERS)};
}
export async function globalOptOuts({required=false}={}){
 const source=parseSheetId(process.env.GLOBAL_OPTOUT_SHEET_ID);
 if(required&&!source)throw error(503,"Configure GLOBAL_OPTOUT_SHEET_ID (existing MBA opt-out workbook) before live sending.");
 const local=await rows("Career_OptOuts");
 let all=local;
 if(source){
  const remote=await read(source,"Campaign_OptOuts");
  if(!/^WhatsApp/i.test(String(remote[0]?.[0]||"")))throw error(503,"Existing opt-out sheet could not be verified.");
  all=local.concat(remote.slice(1));
 }
 return new Set(all.map(r=>phone(r[0])).filter(Boolean));
}
