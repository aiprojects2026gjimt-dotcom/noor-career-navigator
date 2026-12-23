import test from "node:test";
import assert from "node:assert/strict";
import {start,advance,prompt,profileRow} from "../career-flow.js";
import {normalizeRecipients} from "../api/campaign.js";
import {phone,claim,cells} from "../lib/career-data.js";
import {interactionPayload,templatePayload} from "../lib/whatsapp-career.js";
import {parseCSV} from "../excel-import.js";
const step=(arr)=>arr.reduce((s,a)=>advance(s,a),start());
test("Career job, study, undecided, Other and decline flow",()=>{
 let s=step(["Let's Explore","BCA","Job","Software Development","Yes, Interested","Talk to Counsellor"]);
 assert.equal(s.node,"done");assert.equal(s.counselling,"Yes");assert.equal(s.domain,"Software Development");
 assert.equal(profileRow(s,{id:"x",channel:"Website",name:"Sample",mobile:"919000000001"}).length,21);
 s=step(["Let's Explore","BBA","Higher Studies","Percentage System","70–below 80%","MBA Finance","₹2–4 lakh","Finish"]);
 assert.equal(s.node,"done");assert.equal(s.pg,"MBA Finance");assert.equal(s.percentage,"70–below 80%");
 s=step(["Let's Explore","B.Com","Not Sure Yet","Explore Jobs","Finance & Banking","Not Now","Finish"]);
 assert.equal(s.preference,"Not Sure Yet");assert.equal(s.path,"Job");
 s=step(["Let's Explore","Other","Other Options","BCA","Not Sure Yet","Career Counselling","Finish"]);
 assert.equal(s.node,"done");
 assert.equal(step(["Maybe Later"]).consent,false);
 assert.throws(()=>step(["Let's Explore","MBA"]));
});
test("Indian mobile normalization, consent and opt-out exclusions; no duplicate sends",()=>{
 assert.equal(phone("9000000001"),"919000000001");assert.equal(phone("+91 90000-00001"),"919000000001");
 assert.equal(phone("1234567890"),"");assert.equal(phone("919000000001"),"919000000001");
 const existing=[["x","campaign","Student","919000000004","Granted","","","welcome","ACCEPTED"]];
 const r=normalizeRecipients([{phone:"9000000001"},{phone:"919000000001"},{phone:"9000000002"},{phone:"9000000003",optIn:"No"},{phone:"9000000003"},{phone:"9000000004"},{phone:"123"},{phone:"9000000005",optIn:"Granted"}],"Form",new Set(["919000000002"]),"welcome",existing);
 assert.deepEqual(r.eligible.map(x=>x.phone),["919000000001","919000000005"]);
 assert.equal(r.skipped.duplicate,1);assert.equal(r.skipped.optOut,1);assert.equal(r.skipped.denied,2);assert.equal(r.skipped.alreadyAttempted,1);
 const a=claim(100,"send:welcome:919000000001"),b=claim(100,"send:welcome:919000000001");assert.deepEqual(a,b);assert.equal(cells(["=1+2"]).values[0].userEnteredValue.stringValue,"=1+2");
});
test("WhatsApp option IDs and bounded list/button labels, template payload",()=>{
 const s=step(["Let's Explore","BCA","Job"]);const p=interactionPayload(s,prompt(s));
 assert.equal(p.interactive.type,"list");
 assert.ok(p.interactive.action.sections[0].rows.every(r=>r.id.startsWith("career_job_")&&r.title.length<=24));
 const t=templatePayload({template:"noor_career_welcome",language:"en"});
 assert.equal(t.template.components[0].parameters[0].payload,"career_start");
 assert.equal(t.template.components[1].parameters[0].payload,"career_later");
});
test("CSV quotes, newline, comma, BOM",()=>{
 assert.deepEqual(parseCSV('\uFEFFStudent Name,WhatsApp Number,Opt-in Status\r\n"A, B",9000000001,Granted\r\n'),[["Student Name","WhatsApp Number","Opt-in Status"],["A, B","9000000001","Granted"]]);
});
