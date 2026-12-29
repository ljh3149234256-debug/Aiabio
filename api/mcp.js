function clean(v,max){return String(v||'').trim().slice(0,max)}
const SERVERS={
 patents:{label:'Patents MCP',url:'https://mcp.apify.com/?actors=rilafish/google-patents-prior-art-mcp',env:'APIFY_TOKEN',auth:'bearer',tools:['rilafish--google-patents-prior-art-mcp','search_google_patents','search_google_patents_prior_art'],args:q=>{const pq=/madrigal/i.test(q)?'resmetirom patent':/lilly/i.test(q)?'tirzepatide patent':/vertex/i.test(q)?'povetacicept patent':q+' patent';return{query:pq,searchQuery:pq,keywords:pq,limit:5,maxResults:5}}},
 pubtator:{label:'BioMCP / PubTator MCP',url:'https://gateway.pipeworx.io/pubtator/mcp',env:'PIPEWORX_API_KEY',optionalKey:true,tools:['pubtator_search'],args:q=>({query:q})},
 web:{label:'Web Search MCP',url:'https://mcp.exa.ai/mcp',env:'EXA_API_KEY',optionalKey:true,tools:['web_search_exa'],args:q=>({query:/adc|antibody-drug/i.test(q)?'ADC market size forecast Enhertu sales':/kras/i.test(q)?'KRAS G12C inhibitor market size share trends forecast':q+' product sales revenue concentration share price market cap PE valuation next catalyst readout date patent expiry pipeline partner annual report revenue cash debt Orange Book',numResults:10})},
 biomcp:{label:'BioMCP',url:process.env.BIOMCP_MCP_URL||'',env:'BIOMCP_API_KEY',tools:['search_tools','call_tool','gene','drug','variant'],args:q=>({query:q})}
};
function records(text,label){
 let data;try{data=JSON.parse(text)}catch{if(/error|rate limit|no healthy upstream|429|503/i.test(text||''))throw new Error(clean(text,300));return text?[{title:label+' result',meta:clean(text,4000),url:''}]:[]}
 if(data&&(data.error||data.message&&/error|rate limit|no healthy upstream|429|503/i.test(String(data.message))))throw new Error(clean(data.message||data.error,300));
 const arr=data.results||data.items||data.data||data.patents||data.hits||(Array.isArray(data)?data:[]);
 if(!arr.length)return text?[{title:label+' result',meta:clean(text,4000),url:''}]:[];
 return arr.slice(0,5).map(x=>({title:clean(x.title||x.name||x.patent_title||x.publication_number||label+' record',300),meta:clean(x.abstract||x.snippet||x.text||x.description||JSON.stringify(x),900),url:x.url||x.link||x.pdf_url||x.pdfUrl||''}));
}
module.exports=async(req,res)=>{
 const name=clean(req.query&&req.query.server,40);const q=clean(req.query&&req.query.q,500);const cfg=SERVERS[name];
 if(!cfg)return res.status(400).json({configured:false,message:'Unknown MCP server',records:[]});
 if(!cfg.url)return res.status(200).json({configured:false,source:cfg.label,message:'BIOMCP_MCP_URL not set; BioMCP hosted tools need sign-in',records:[]});

 if(name==='patents'){
  try{
   const pq=/madrigal/i.test(q)?'"resmetirom"':/lilly/i.test(q)?'"tirzepatide"':/vertex/i.test(q)?'"povetacicept"':q.replace(/Generate an investment due diligence report for/i,'').trim();
   const r=await fetch('https://patents.google.com/xhr/query?url='+encodeURIComponent('q='+pq)+'&exp=',{headers:{'User-Agent':'Mozilla/5.0 AIabio'}});
   const d=await r.json();const arr=((d.results||{}).cluster||[]).flatMap(c=>c.result||[]).slice(0,5);
   const rec=arr.map(x=>{const pt=x.patent||{};return{title:(pt.publication_number||'')+' '+(pt.title||'').trim(),meta:'Assignee: '+(pt.assignee||'Missing')+'; Priority: '+(pt.priority_date||'')+'; Grant: '+(pt.grant_date||pt.publication_date||'')+'; '+(pt.snippet||'').trim().slice(0,220),url:'https://patents.google.com/patent/'+(pt.publication_number||'')}});
   return res.status(200).json({configured:true,source:'Google Patents (free, USPTO/EPO/WIPO data)',records:rec});
  }catch(e){return res.status(200).json({configured:true,source:'Google Patents free',message:clean(e.message,300),records:[]})}
 }
 const key=process.env[cfg.env];
 if(!key&&!cfg.optionalKey)return res.status(200).json({configured:false,source:cfg.label,message:cfg.env+' not set in Vercel Production env',records:[]});
 let client;
 try{
  const {Client,StreamableHTTPClientTransport}=await import('@modelcontextprotocol/client');
  client=new Client({name:'AIabio',version:'0.3.0'});
  const headers=key?{Authorization:'Bearer '+key}:{};
  await client.connect(new StreamableHTTPClientTransport(new URL(cfg.url),{requestInit:{headers}}));
  const listed=await client.listTools();const tools=listed.tools||[];
  const runId=clean(req.query&&req.query.runId,80);const tool=runId?tools.find(t=>t.name==='get-actor-run'):cfg.tools.map(n=>tools.find(t=>t.name===n)).find(Boolean)||tools.find(t=>/search/i.test(t.name));
  if(!tool)throw new Error('No suitable MCP tool returned: '+tools.slice(0,8).map(t=>t.name).join(', '));
  let result=await client.callTool({name:tool.name,arguments:runId?{runId,waitSecs:30}:cfg.args(q)});
  let text=(result.content||[]).filter(c=>c.type==='text').map(c=>c.text).join('\n');
  if(name==='patents'){
   const dm=text.match(/datasetId[^A-Za-z0-9]+([A-Za-z0-9]+)/);if(/SUCCEEDED/.test(text)&&dm){const items=await client.callTool({name:'get-dataset-items',arguments:{datasetId:dm[1],limit:5}});text=(items.content||[]).filter(c=>c.type==='text').map(c=>c.text).join('\n');}
   for(let i=0;i<(runId?2:0);i++){
    let run;try{run=JSON.parse(text)}catch{const m=text.match(/runId[^A-Za-z0-9]+([A-Za-z0-9]+)/);run=m?{status:'RUNNING',runId:m[1]}:null}if(!run)break;
    if(!run||run.status!=='RUNNING')break;
    await new Promise(r=>setTimeout(r,3000));
    const check=await client.callTool({name:'get-actor-run',arguments:{runId:run.runId||run.id,waitSecs:30}});
    text=(check.content||[]).filter(c=>c.type==='text').map(c=>c.text).join('\n');
    let st;try{st=JSON.parse(text)}catch{const dm=text.match(/defaultDatasetId[^A-Za-z0-9]+([A-Za-z0-9]+)/);st={status:/SUCCEEDED/.test(text)?'SUCCEEDED':'RUNNING',defaultDatasetId:dm&&dm[1]}}
    const datasetId=st.defaultDatasetId||st.datasetId||run.defaultDatasetId||run.datasetId;
    if(st.status==='SUCCEEDED'&&datasetId){
     const items=await client.callTool({name:'get-dataset-items',arguments:{datasetId,limit:5}});
     text=(items.content||[]).filter(c=>c.type==='text').map(c=>c.text).join('\n');break;
    }
    if(st.status&&st.status!=='RUNNING'&&st.status!=='READY')break;
   }
  }
  return res.status(200).json({configured:true,source:cfg.label,tool:tool.name,records:records(text,cfg.label)});
 }catch(e){return res.status(200).json({configured:true,source:cfg.label,message:clean(e&&e.message,500),records:[]})}
 finally{try{if(client)await client.close()}catch{}}
};
module.exports.config={maxDuration:60};
// EPO OPS: set EPO_KEY/EPO_SECRET in Vercel, OAuth token then published-data search
