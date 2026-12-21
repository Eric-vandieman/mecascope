import {commissionRate} from './concierge-catalog.mjs?v=13';
export function simulatedCommissionRate(tier,mode){if(mode==='exclusive')return 1;const scope=String(mode).endsWith('-reseau')?'network':'outside';return tier==='signature'?(scope==='network'?1:2):commissionRate(tier,scope)}
export const amount=v=>{const n=Number(v);return Number.isFinite(n)&&n>=0&&n<=1e9?n:null};
export const round=n=>Math.round((n+Number.EPSILON)*100)/100;
export function feeEstimate(price,tier,mode){const rate=simulatedCommissionRate(tier,mode);return {rate,fee:round(price*rate/100)}}
export function registrationEstimate({cv,tariff,reduction,extra,malus}){const regional=round(cv*tariff*(1-reduction/100));return {regional,total:round(regional+11+2.76+extra+malus)}}
export function importEstimate({price,transport,dutyRate,taxRate,taxTransport,registration,other}){const customsBase=price+taxTransport,duty=round(customsBase*dutyRate/100),vat=round((customsBase+duty)*taxRate/100),expenses=round(transport+duty+vat+registration+other);return {customsBase,duty,vat,expenses,total:round(price+expenses)}}
export function tripEstimate(km,consumption,litre,tolls){const fuel=km*consumption/100;return {fuel,total:round(fuel*litre+tolls)}}
