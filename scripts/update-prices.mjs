// Run with Node.js 20+. No credentials required to query the calculator.
import fs from 'node:fs/promises';
const base='https://yellow-bird-770eavtotopfm-calculator.mazdauyrik.workers.dev';
async function get(path){const r=await fetch(base+path,{signal:AbortSignal.timeout(20000)});if(!r.ok)throw Error('HTTP '+r.status);return r.json()}
const rates=await get('/');
if(rates.status!=='online'||rates.source!=='CBR'||!Number.isFinite(rates.CNY)||!Number.isFinite(rates.EUR)||!rates.date)throw Error('Invalid rates');
const today=new Date(Date.now()+10800000).toISOString().slice(0,10);
if(today>='2027-01-01')throw Error('Calculator requires 2027 tariff update');
const file='price-data.json',data=JSON.parse(await fs.readFile(file,'utf8'));
const original=JSON.stringify(data);
let updated=0,manual=0,missing=0,changed=0;
for(const c of data.cars){
 if(c.hp>160||c.engine==='ЭЛЕКТРО'||['hybrid','electric'].includes(c.fuel)){manual++;continue}
 if(!Number.isInteger(c.cc)||c.cc<=0||!['petrol','diesel'].includes(c.fuel)){missing++;continue}
 const q=new URLSearchParams({model:c.brand+' '+c.model,date:c.date,price:String(c.cny),cc:String(c.cc),hp:String(c.hp),fuel:c.fuel,personal:'yes'});
 const j=await get('/calculate?'+q);
 if(j.status==='manual'){manual++;continue}
 if(j.status!=='ok'||j.currency!=='RUB'||!Number.isSafeInteger(j.total)||j.total<=0||j.rate_date!==rates.date)throw Error('Invalid calculation for '+c.id);
 if(c.rub!==j.total){changed++;if(c.priceDate!==today)c.previousRub=c.rub;}
 c.rub=j.total;c.priceDate=today;c.rateDate=j.rate_date;updated++;
}
console.log(JSON.stringify({updated,changed,manual,missing,today,rate:rates.CNY,eur:rates.EUR,rateDate:rates.date}));
if(!updated)throw Error('No verified engine data; no prices published');
const before=JSON.parse(original);
if(!changed && before.rate===rates.CNY && before.eurRate===rates.EUR && before.apiVerified===true && before.updatedCount===updated && data.cars.every((c,i)=>c.rateDate===before.cars[i].rateDate || c.rateDate===rates.date && before.cars[i].rateDate===rates.date)){console.log('No price or rate changes; retaining published catalog');process.exit(0);}
data.eurRate=rates.EUR;data.apiVerified=true;data.calculationMethod='worker_api_partial';
data.priceDate=today;data.rate=rates.CNY;data.rateDate=rates.date;data.verified=updated===data.cars.length;data.updatedCount=updated;
await fs.writeFile(file,JSON.stringify(data,null,2)+'\n');
