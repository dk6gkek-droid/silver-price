// R5: only the explicitly unit-labelled alternative feed may be converted.
export const LB_GRAMS=453.59237;
const good=n=>typeof n==="number"&&Number.isFinite(n)&&n>0;
const decimal=v=>typeof v==="number"?v:typeof v==="string"&&/^[0-9]+(?:\.[0-9]+)?$/.test(v)?Number(v):NaN;
const validTime=v=>typeof v==="string"&&/T/.test(v)&&/(Z|[+-]\d\d:\d\d)$/.test(v)?Date.parse(v):NaN;
const day=t=>new Date(t).toISOString().slice(0,10);
export function copperSpot(raw,now){
 const p=decimal(raw?.price),t=validTime(raw?.computed_at);
 if(raw?.symbol!=="HG"||raw?.quote_currency!=="USD"||raw?.unit!=="pound"||raw?.contract_type!=="spot"||raw?.is_stale!==false||!good(p)||!Number.isFinite(t)||t>now+60000||now-t>60*60000)throw Error("spot_contract");
 if(raw.delayed_minutes!=null&&raw.delayed_minutes!==15)throw Error("delay_contract");
 return {usdPerLb:p,updatedAt:new Date(t).toISOString(),delayMinutes:15};
}
export function copperKrw(p,rate){
 if(!good(p)||!good(rate))throw Error("conversion_input");
 const perLb=p*rate,perGram=perLb/LB_GRAMS,perKg=perGram*1000,perTonne=perKg*1000;
 if(![perLb,perGram,perKg,perTonne].every(good))throw Error("conversion_overflow");
 return {perLb,perGram,perKg,perTonne};
}
export function copperBars(raw,from,to,maxRows=8){
 if(raw?.symbol!=="HG-USD-SPOT"||raw?.interval!=="1d"||raw?.next_cursor!==null||!Array.isArray(raw?.bars)||raw.bars.length>maxRows)throw Error("history_contract");
 const m=new Map();
 for(const r of raw.bars){
  const t=validTime(r?.bar_start),p=decimal(r?.close);
  if(!Number.isFinite(t)||typeof r?.is_closed!=="boolean")throw Error("bar_contract");
  const d=day(t);if(d<from||d>to){if(!r.is_closed)continue;throw Error("bar_range")}
  if(!r.is_closed)continue;
  if(!good(p)||m.has(d))throw Error("bar_close");
  m.set(d,p);
 }
 return [...m].sort((a,b)=>a[0].localeCompare(b[0])).map(([date,usdPerLb])=>({date,usdPerLb}));
}
