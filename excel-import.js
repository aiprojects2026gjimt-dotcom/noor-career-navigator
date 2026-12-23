// Local-only XLSX/CSV reader. No file is sent to external services.
// Supports ordinary Office .xlsx workbooks, first worksheet, not encrypted .xls/.
export function parseCSV(text){
 const rows=[];let row=[],field="",quoted=false;
 text=text.replace(/^\uFEFF/,"");
 for(let i=0;i<text.length;i++){
  const c=text[i];
  if(quoted){if(c==='"'&&text[i+1]==='"'){field+='"';i++;}else if(c==='"')quoted=false;else field+=c;}
  else if(c==='"'&&!field)quoted=true;
  else if(c===','){row.push(field);field="";}
  else if(c==='\n'||c==='\r'){if(c==='\r'&&text[i+1]==='\n')i++;row.push(field);rows.push(row);row=[];field="";}
  else field+=c;
 }
 if(quoted)throw Error("CSV contains an incomplete quoted value.");
 if(row.length||field){row.push(field);rows.push(row);}
 return rows.filter(r=>r.some(v=>String(v).trim()));
}
function xml(bytes){
 const s=new TextDecoder().decode(bytes);
 if(/<!DOCTYPE|<!ENTITY/i.test(s))throw Error("Unsupported XML declaration.");
 const d=new DOMParser().parseFromString(s,"application/xml");
 if(d.querySelector("parsererror"))throw Error("Invalid Excel XML.");
 return d;
}
const local=(d,tag)=>Array.from(d.getElementsByTagNameNS("*",tag));
async function unzip(buffer){
 const u=new Uint8Array(buffer),v=new DataView(buffer);
 let end=-1;for(let i=u.length-22;i>=Math.max(0,u.length-65557);i--)if(v.getUint32(i,true)===0x06054b50){end=i;break;}
 if(end<0)throw Error("Invalid XLSX file. Save it as .xlsx in Excel.");
 const entries=v.getUint16(end+10,true),offset=v.getUint32(end+16,true);
 if(entries>2000||offset>=end)throw Error("Unsupported workbook.");
 const files=new Map();let pos=offset,total=0;
 for(let i=0;i<entries;i++){
  if(pos+46>u.length||v.getUint32(pos,true)!==0x02014b50)throw Error("Invalid XLSX directory.");
  const flags=v.getUint16(pos+8,true),method=v.getUint16(pos+10,true),comp=v.getUint32(pos+20,true),size=v.getUint32(pos+24,true),nameLen=v.getUint16(pos+28,true),extra=v.getUint16(pos+30,true),comment=v.getUint16(pos+32,true),at=v.getUint32(pos+42,true);
  const name=new TextDecoder().decode(u.slice(pos+46,pos+46+nameLen));pos+=46+nameLen+extra+comment;
  if(!name.endsWith(".xml")&&!name.endsWith(".rels"))continue;
  if(flags&1||size>10_000_000||at+30>u.length||v.getUint32(at,true)!==0x04034b50)throw Error("Unsupported encrypted or oversized Excel workbook.");
  total+=size;if(total>25_000_000)throw Error("Workbook XML too large.");
  const p=at+30+v.getUint16(at+26,true)+v.getUint16(at+28,true);
  if(p+comp>u.length)throw Error("Truncated workbook.");
  const compressed=u.slice(p,p+comp);
  files.set(name,async()=>{
   if(method===0)return compressed;
   if(method!==8)throw Error("Unsupported Excel compression.");
   if(!globalThis.DecompressionStream)throw Error("Use a recent Chrome/Edge browser or upload CSV.");
   const reader=new Blob([compressed]).stream().pipeThrough(new DecompressionStream("deflate-raw")).getReader();
   const chunks=[];let n=0;
   for(;;){const {value,done}=await reader.read();if(done)break;n+=value.length;if(n>size||n>10_000_000){await reader.cancel();throw Error("Invalid workbook expansion size.");}chunks.push(value);}
   if(n!==size)throw Error("Corrupt workbook.");
   const out=new Uint8Array(n);let j=0;for(const c of chunks){out.set(c,j);j+=c.length;}return out;
  });
 }
 return files;
}
export async function readExcel(file){
 if(!file||file.size>5_000_000)throw Error("Select a CSV or XLSX file under 5 MB.");
 if(/\.csv$/i.test(file.name))return parseCSV(await file.text());
 if(!/\.xlsx$/i.test(file.name))throw Error("Save your Excel file as .xlsx or CSV.");
 const f=await unzip(await file.arrayBuffer());
 const get=async p=>{const read=f.get(p);if(!read)throw Error("Excel worksheet missing: "+p);return xml(await read());};
 const wb=await get("xl/workbook.xml"),sheet=local(wb,"sheet")[0];
 if(!sheet)throw Error("Workbook has no worksheets.");
 const rid=sheet.getAttributeNS("http://schemas.openxmlformats.org/officeDocument/2006/relationships","id")||sheet.getAttribute("r:id");
 const rels=await get("xl/_rels/workbook.xml.rels");
 const rel=local(rels,"Relationship").find(x=>x.getAttribute("Id")===rid);
 const target=rel?.getAttribute("Target")||"";
 if(!target||target.includes("..")||target.includes("://"))throw Error("Unsupported worksheet reference.");
 const path=target.startsWith("/")?target.slice(1):"xl/"+target;
 const shared=f.has("xl/sharedStrings.xml")?local(await get("xl/sharedStrings.xml"),"si").map(x=>local(x,"t").map(t=>t.textContent).join("")):[];
 const doc=await get(path),data=[];
 for(const row of local(doc,"row")){
  const cells=[];
  for(const c of local(row,"c")){
   const name=c.getAttribute("r")||"",letters=name.match(/^[A-Z]+/i)?.[0]?.toUpperCase();if(!letters)continue;
   let idx=0;for(const ch of letters)idx=idx*26+ch.charCodeAt(0)-64;idx--;
   if(idx>=100)continue;
   const t=c.getAttribute("t"),value=local(c,"v")[0]?.textContent||"";
   let text=t==="s"?shared[Number(value)]||"":t==="inlineStr"?local(c,"t").map(x=>x.textContent).join(""):value;
   if(t!=="s"&&t!=="inlineStr"&&/^\d+(?:\.\d+)?[eE][+-]?\d+$/.test(text)&&Number.isSafeInteger(Number(text)))text=String(Number(text));
   cells[idx]=text;
  }
  if(cells.some(v=>String(v||"").trim()))data.push(Array.from(cells,x=>x??""));
  if(data.length>2001)throw Error("Maximum 2,000 recipients per file. Split larger sheets.");
 }
 return data;
}
