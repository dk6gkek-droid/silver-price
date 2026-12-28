// Build only explicitly reviewed static assets; no recursive copy of the repository.
// Cloudflare build command: node scripts/build-public.mjs; output directory: dist.
import {readFile, lstat, realpath, mkdir, mkdtemp, copyFile, rename, rm, readdir} from "node:fs/promises";
import {resolve,dirname,relative,sep} from "node:path";
import {fileURLToPath} from "node:url";
import {blockedPrivatePath} from "../functions/_lib/private-path-v5508.js";
const project=await realpath(fileURLToPath(new URL("../",import.meta.url)));
const output=resolve(project,"dist");
const config=JSON.parse(await readFile(resolve(project,"scripts/public-files.json"),"utf8"));
const paths=config.publicFiles;
const metadata=new Set(["_headers","_routes.json","robots.txt","ads.txt","sitemap.xml"]);
function validPath(p){
 if(typeof p!=="string"||!p||p.includes("\\")||p.includes("%")||p.split("/").some(s=>!s||s==="."||s===".."))return false;
 if(metadata.has(p))return true;
 if(blockedPrivatePath("/"+p))return false;
 return /^[^/]+\.(?:html|css|js)$/.test(p)
  || /^ja\/(?:[^/]+\/)*[^/]+\.(?:html|css|js)$/.test(p)
  || /^assets\/(?:[^/]+\/)*[^/]+\.(?:png|svg|csv|webp|jpg|jpeg|ico)$/.test(p);
}
if(!Array.isArray(paths)||!paths.length||new Set(paths).size!==paths.length||paths.some(p=>!validPath(p)))throw Error("Invalid public-file manifest");
for(const required of ["404.html","index.html","ja/index.html","_headers","_routes.json","robots.txt","ads.txt","sitemap.xml"])if(!paths.includes(required))throw Error("Required public file missing: "+required);
const old=await lstat(output).catch(e=>{if(e.code==="ENOENT")return null;throw e});
if(old&&(!old.isDirectory()||old.isSymbolicLink()))throw Error("Unsafe dist destination");
const stage=await mkdtemp(resolve(project,".dist-stage-"));
try{
 for(const p of paths){
  const src=resolve(project,p),dst=resolve(stage,p);
  if(relative(project,src).startsWith(".."+sep)||relative(stage,dst).startsWith(".."+sep))throw Error("Path escapes project");
  const info=await lstat(src);
  // A file or any parent symlink is not permitted, even if it points inside the project.
  if(!info.isFile()||info.isSymbolicLink()||await realpath(src)!==src)throw Error("Unsafe public source: "+p);
  await mkdir(dirname(dst),{recursive:true});await copyFile(src,dst);
 }
 async function walk(dir){const files=[];for(const e of await readdir(dir,{withFileTypes:true})){const p=resolve(dir,e.name);if(e.isDirectory())files.push(...await walk(p));else if(e.isFile())files.push(relative(stage,p).split(sep).join("/"));else throw Error("Unexpected output entry")}return files}
 const actual=(await walk(stage)).sort(),expected=[...paths].sort();
 if(JSON.stringify(actual)!==JSON.stringify(expected))throw Error("Deployment content mismatch");
 // Copy/validation completes before replacing earlier output.
 if(old)await rm(output,{recursive:true,force:false});
 await rename(stage,output);
 console.log("V55.0-08 public build: "+actual.length+" approved static files; functions remain in project root.");
}catch(e){await rm(stage,{recursive:true,force:true});throw e}
