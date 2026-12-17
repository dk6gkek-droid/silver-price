// Cache-only initial quote payload; no new provider fetches.
import {readHomeSnapshots} from "./home-overview-v536.js";
export async function applyCalculator(rw,c){
 let snapshots={};try{snapshots=await readHomeSnapshots(c)}catch{}
 rw.on("#mcalc-form",{element(e){e.setAttribute("data-initial-quotes",JSON.stringify(snapshots))}});
 return rw;
}
export function linkCalculator(rw,p){
 const symbols={"/gold-price":"XAU","/platinum-price":"XPT","/palladium-price":"XPD"};
 const s=symbols[p];if(!s)return;
 rw.on("main",{element(e){e.append('<section class="editorial"><h2>내가 가진 금속의 가치는?</h2><p>무게와 순도를 입력해 국제 참고가격을 계산하세요.</p><a class="smallbtn" href="/metal-calculator?metal='+s+'">금속 시세 계산기 →</a></section>',{html:true})}});
}