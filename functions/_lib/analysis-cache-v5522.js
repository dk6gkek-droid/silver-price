// Only derived daily analysis, after the route's access and parameter checks.
const ttl=120000;
export function analysisCache(c,name,now=Date.now()){
 const enabled=c.request.method==="GET"&&new URL(c.request.url).origin==="https://silver-today.com"&&typeof c.waitUntil==="function";
 const day=new Date(now).toISOString().slice(0,10);
 const key=enabled?new Request("https://silver-today.com/__edgecache/analysis-v5522-"+(c.env?.MULTI_ASSET_RELEASE_MODE||"off")+"-"+day+"-"+name):null;
 return {
  async read(){
   if(!key)return null;
   try{
    const entry=await (await caches.default.match(key))?.json();
    const age=Date.now()-entry?.at;
    if(entry?.key===key.url&&age>=0&&age<ttl&&entry.data&&typeof entry.data==="object")return entry.data;
   }catch{}
   return null;
  },
  save(data,times){
   if(!key||!times.length||!times.every(t=>{
    const age=now-Date.parse(t);
    return age>=0&&age<=86400000-ttl;
   }))return;
   try{
    const response=Response.json({key:key.url,at:now,data},{headers:{"Cache-Control":"public,max-age=120"}});
    c.waitUntil(caches.default.put(key,response).catch(()=>{}));
   }catch{}
  }
 };
}
