// Defence in depth: block nonpublic repository paths before any legacy asset/API handler.
// No special exemption for preview hosts. Never disclose an existing private path.
const PRIVATE=new Set(["apgujeong-samsung-gold-silver-2014-2026h1.csv","v46-comparison-source-data.csv","gold-silver-ratio-20y-v49.svg","gold-silver-ratio-20y.png","gold-silver-ratio-20y.csv","private-data","pictures","screenshots","docs","sql","scripts","functions","dist","node_modules","desktop.ini","thumbs.db","_headers","_routes.json","_redirects"]);
const INTERNAL_EXT=/\.(?:md|markdown|mjs|cjs|py|xlsx|sql|ini|toml|log|bak|zip|7z|tar|gz|pem|key|p12|pfx|ps1|cmd|bat|sh)$/i;
export function blockedPrivatePath(path){
 if(typeof path!=="string"||!path.startsWith("/"))return true;
 let p=path;
 // Decode repeated encodings only to make the deny decision; never rewrite a public URL.
 try{for(let i=0;i<5&&p.includes("%");i++){const d=decodeURIComponent(p);if(d===p)break;p=d}}catch{return true}
 if(/%[0-9a-f]{2}|[\x00-\x1f\x7f]/i.test(p))return true;
 const parts=p.replaceAll("\\","/").split("/").filter(Boolean);
 for(const original of parts){
  // Reject ambiguous dot traversal and encoded query / matrix-parameter separators.
  if(original==="."||original===".."||/[?#;]/.test(original))return true;
  const s=original.toLowerCase().replace(/[. ]+$/g,"");
  if(!s||PRIVATE.has(s)||s.startsWith(".")||INTERNAL_EXT.test(s))return true;
 }
 return false;
}
export function privateNotFound(method="GET"){
 return new Response(method==="HEAD"?null:"Not Found",{status:404,headers:{
  "Cache-Control":"private,no-store","X-Robots-Tag":"noindex, nofollow","Content-Type":"text/plain; charset=utf-8"
 }});
}
