// Original career navigator flow, shared by web and WhatsApp.
export const MANAGEMENT={
 "Marketing & Sales":["Sales / business development executive","HUL; ITC; Reliance Retail","CRM; negotiation"],
 "Finance & Banking":["Finance associate; accounts assistant","HDFC Bank; ICICI Bank; Genpact","Excel; Tally"],
 "Human Resources":["Recruitment associate; HR executive","Randstad; TeamLease; Adecco","HRMS; communication"],
 "Business Analytics":["MIS executive; analyst trainee","Accenture; EXL; Genpact","SQL; Power BI"],
 "Digital Marketing":["SEO / social media executive","Dentsu; Social Beat","SEO; Google Ads"],
 "Operations & Logistics":["Operations / supply chain associate","Amazon; DHL; Delhivery","Inventory; Excel"],
 "Entrepreneurship":["Startup associate; founder","Explore incubators and startups","Business planning"],
 "Open to Opportunities":["Explore several entry-level roles","Discuss targets with placement team","Communication; digital literacy"]
};
export const TECH={
 "Software Development":["Developer / programmer trainee","TCS; Infosys; Wipro","Java; Python; data structures"],
 "AI & Machine Learning":["AI intern; ML trainee","IBM; Accenture; TCS","Python; statistics; machine learning"],
 "Data Analytics":["Analyst trainee; MIS analyst","Genpact; EXL; Accenture","SQL; Power BI"],
 "Web & App Development":["Frontend / web developer","Infosys; Nagarro","HTML; CSS; React"],
 "Cyber Security":["SOC trainee; security intern","IBM; Wipro; HCLTech","Linux; networking"],
 "Cloud & Networking":["Cloud support; network trainee","HCLTech; TCS","AWS; Azure; Linux"],
 "Software Testing":["QA trainee; manual tester","Cognizant; Capgemini","Selenium; SQL"],
 "IT Support":["Technical support associate","HCLTech; Concentrix","Troubleshooting"],
 "Open to Opportunities":["Explore several entry-level roles","Discuss targets with placement team","Communication; digital literacy"]
};
export const PROGRAMMES=["BBA","B.Com","BCA","Other"];
export const PLANS=["Job","Higher Studies","Not Sure Yet"];
export const PG_M=["MBA Marketing","MBA Finance","MBA HR","MBA Business Analytics","MBA General","PGDM","M.Com","Professional Courses","Open to Guidance"];
export const PG_T=["MCA General","MCA AI & ML","MCA Data Science","MCA Cloud","MCA Cyber Security","M.Sc. Computer Science","MBA IT Management","MBA Business Analytics","Open to Guidance"];
export const CGPA=["9+","8–below 9","7–below 8","6–below 7","5–below 6","Below 5","Result Awaited","Percentage System"];
export const BUDGET=["Below ₹2 lakh","₹2–4 lakh","₹4–6 lakh","₹6–10 lakh","Above ₹10 lakh","Flexible"];
export const YESNO=["Yes, Interested","Not Now"];
export const clean=(v,n=100)=>typeof v==="string"&&!/[\x00-\x1f]/.test(v)?v.trim().slice(0,n):"";
const option=(state,node,answer)=>({state:{...state,node},answer});
export function start(){return {node:"consent",consent:false,path:"",name:"",profileId:""};}
export function prompt(s){
 const pg=s.programme==="BCA"?PG_T:PG_M;
 const jobs=s.programme==="BCA"?TECH:MANAGEMENT;
 switch(s.node){
 case "consent":return {message:"Welcome to Noor – AI Career Navigator. Explore jobs or postgraduate programmes. By continuing, you agree to share your responses with GJIMT for career guidance. Counselling is optional.",options:["Let's Explore","Maybe Later"]};
 case "programme":return {message:"Which programme are you currently pursuing?",options:PROGRAMMES};
 case "preference":return {message:"What is your plan after graduation?",options:PLANS};
 case "undecided":return {message:"Still exploring? Which path would you like to discover?",options:["Explore Jobs","Explore Studies","Career Counselling"]};
 case "job":return {message:"Which career domain interests you?",options:Object.keys(jobs)};
 case "placement":{const r=jobs[s.domain];return {message:"Career roadmap\nRoles: "+r[0]+"\nIllustrative employer targets: "+r[1]+"\nSkills: "+r[2]+"\nThese are not verified vacancies or guaranteed placements. Would you like placement support?",options:YESNO};}
 case "cgpa":return {message:"What is your current graduation CGPA (10-point scale)?",options:CGPA};
 case "percentage":return {message:"Select your current graduation percentage range.",options:["90%+","80–below 90%","70–below 80%","60–below 70%","50–below 60%","Below 50%","Result Awaited"]};
 case "pg":return {message:"Which postgraduate programme interests you?",options:pg};
 case "budget":return {message:"What is your preferred total academic fee budget?",options:BUDGET};
 case "study":return {message:collegeGuidance(s)+"\nFees, eligibility and admission availability must be checked for the current intake. Would you like to speak with a counsellor?",options:["Talk to Counsellor","Other Options","Finish"]};
 case "counsel":return {message:"Would you like our team to help you with your next career step?",options:["Talk to Counsellor","Other Options","Finish"]};
 case "done":return {message:"Thank you! Wishing you success in your next career journey.",options:[]};
 default:throw Error("Invalid node");
 }
}
export function collegeGuidance(s){
 const pg=s.pg||"";
 let names=/^MCA/.test(pg)||/M.Sc./.test(pg)?"Panjab University; Chandigarh University; GJIMT":pg==="M.Com"?"Panjab University":/^MBA|PGDM/.test(pg)?"UBS Chandigarh; UBS Ludhiana; Chitkara University; LM Thapar; GJIMT":"Discuss suitable programmes with a counsellor";
 return "Institutions to explore: "+names+". Your budget: "+(s.budget||"To discuss")+". These are reference options, not verified budget or eligibility matches.";
}
export function advance(s,value){
 const opts=prompt(s).options;if(!opts.includes(value))throw Error("Choose one of the current options.");
 const n={...s};
 function to(node){n.node=node;return n;}
 switch(s.node){
 case "consent":n.consent=value==="Let's Explore";return to(n.consent?"programme":"done");
 case "programme":n.programme=value;return to(value==="Other"?"counsel":"preference");
 case "preference":n.preference=value;n.path=value==="Job"?"Job":value==="Higher Studies"?"Higher Studies":"";return to(value==="Job"?"job":value==="Higher Studies"?"cgpa":"undecided");
 case "undecided":n.path=value==="Explore Jobs"?"Job":value==="Explore Studies"?"Higher Studies":"Counselling";return to(value==="Explore Jobs"?"job":value==="Explore Studies"?"cgpa":"counsel");
 case "job":n.domain=value;return to("placement");
 case "placement":n.placement=value;return to("counsel");
 case "cgpa":n.cgpa=value;return to(value==="Percentage System"?"percentage":"pg");
 case "percentage":n.percentage=value;return to("pg");
 case "pg":n.pg=value;return to("budget");
 case "budget":n.budget=value;return to("study");
 case "study":case "counsel":
  if(value==="Other Options"){const keep={node:"preference",consent:n.consent,programme:n.programme,name:n.name,profileId:n.profileId};return n.programme==="Other"?{...keep,node:"programme"}:keep;}
  n.counselling=value==="Talk to Counsellor"?"Yes":"No";return to("done");
 }
 throw Error("Conversation ended.");
}
export function profileRow(s,{id,channel,name,mobile}){
 const jobs=s.programme==="BCA"?TECH:MANAGEMENT;
 const rec=jobs[s.domain]||["","",""];
 return [id,new Date().toISOString(),channel,name,mobile,s.programme||"",s.preference||"",s.path||"",s.domain||"",...rec,s.cgpa||"",s.percentage||"",s.pg||"",s.budget||"",s.pg?collegeGuidance(s):"",s.placement||"",s.counselling||"No",s.consent?"Granted":"",s.counselling==="Yes"||s.placement==="Yes, Interested"?"Pending":"Not requested"];
}
