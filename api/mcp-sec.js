const TICKERS={madrigal:'MDGL',biontech:'BNTX',vertex:'VRTX',regeneron:'REGN',lilly:'LLY','eli lilly':'LLY',novo:'NVO',dyne:'DYN',bridgebio:'BBIO',intellia:'NTLA',alnylam:'ALNY',revolution:'RVMD',legend:'LEGN'};
export default async function handler(req,res){
 const q=String(req.query.q||'');
 const key=Object.keys(TICKERS).find(k=>q.toLowerCase().includes(k));
 let ticker=key?TICKERS[key]:(q.match(/\b[A-Z]{2,5}\b/)||[])[0]; if(ticker==='GLP'||/glp-1|glp1/i.test(q))ticker='LLY';
 if(!ticker)return res.status(200).json({configured:true,source:'SEC EDGAR (official, free)',records:[],message:'No ticker recognised for EDGAR lookup'});
 try{
  const headers={'User-Agent':'AIabio research contact@leonlee.life','Accept-Encoding':'gzip, deflate','Host':'www.sec.gov'};
  const list=await (await fetch('https://www.sec.gov/files/company_tickers.json',{headers})).json();
  const company=Object.values(list).find(c=>c.ticker===ticker);
  if(!company)throw new Error('Ticker not found in EDGAR');
  const cik=String(company.cik_str).padStart(10,'0');
  const sub=await (await fetch(`https://data.sec.gov/submissions/CIK${cik}.json`,{headers:{...headers,Host:'data.sec.gov'}})).json();
  const r=sub.filings?.recent||{};const records=[];
  for(let i=0;i<(r.form||[]).length&&records.length<5;i++){
   if(!['10-K','10-Q','8-K','20-F','6-K'].includes(r.form[i]))continue;
   const acc=String(r.accessionNumber[i]).replaceAll('-','');
   records.push({title:`${sub.name} ${r.form[i]} filed ${r.filingDate[i]}`,meta:`SEC EDGAR · ${ticker} · CIK ${company.cik_str} · ${r.primaryDocDescription?.[i]||''}`,url:`https://www.sec.gov/Archives/edgar/data/${company.cik_str}/${acc}/${r.primaryDocument[i]}`});
  }
  try{const facts=await (await fetch(`https://data.sec.gov/api/xbrl/companyfacts/CIK${cik}.json`,{headers:{...headers,Host:'data.sec.gov'}})).json();const gaap=facts.facts?.['us-gaap']||{};const pick=(names)=>{let best=null;for(const n of names){const units=gaap[n]?.units?.USD||[];const latest=[...units].filter(x=>x.form==='10-K'||x.form==='10-Q'||x.form==='20-F').sort((a,b)=>String(b.end).localeCompare(String(a.end)))[0];if(latest&&(!best||latest.end>best.latest.end))best={n,latest}}return best?`${best.n} $${(best.latest.val/1e9).toFixed(2)}B (${best.latest.end}, ${best.latest.form})`:''};const fin=[pick(['Revenues','RevenueFromContractWithCustomerExcludingAssessedTax','SalesRevenueNet']),pick(['NetIncomeLoss']),pick(['CashAndCashEquivalentsAtCarryingValue']),pick(['NetCashProvidedByUsedInOperatingActivities'])].filter(Boolean).join(' · ');if(fin)records.unshift({title:`${sub.name} SEC financials`,meta:fin,url:`https://www.sec.gov/cgi-bin/browse-edgar?action=getcompany&CIK=${ticker}&type=10-K`})}catch(e){}
  return res.status(200).json({configured:true,source:'SEC EDGAR (official, free)',records});
 }catch(e){return res.status(200).json({configured:true,source:'SEC EDGAR (official, free)',records:[],message:'EDGAR unavailable: '+e.message})}
}
