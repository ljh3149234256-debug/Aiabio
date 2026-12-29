const TOOLS={
 search_publications:{source:'PubMed',description:'Search biomedical publications',input:{query:'string',limit:'number?'}},
 get_publication_details:{source:'PubMed',description:'Get publication details by PMID',input:{pmid:'string'}},
 find_related_publications:{source:'PubMed',description:'Find related publications by PMID',input:{pmid:'string',limit:'number?'}},
 search_trials:{source:'ClinicalTrials.gov',description:'Search clinical trials',input:{query:'string',limit:'number?'}},
 get_trial_details:{source:'ClinicalTrials.gov',description:'Get trial details by NCT ID',input:{nctId:'string'}},
 compare_trial_designs:{source:'ClinicalTrials.gov',description:'Compare trial designs by NCT IDs',input:{nctIds:'string[]'}},
 search_drug_approvals:{source:'FDA',description:'Search FDA drug approvals/labels',input:{query:'string',limit:'number?'}},
 get_drug_label:{source:'FDA',description:'Get FDA drug label',input:{query:'string'}},
 search_safety_information:{source:'FDA',description:'Search FDA safety/adverse event information',input:{query:'string',limit:'number?'}},
 search_full_text:{source:'Europe PMC',description:'Search Europe PMC full text/literature',input:{query:'string',limit:'number?'}},
 get_citations:{source:'Europe PMC',description:'Get citations for a publication',input:{id:'string',source:'string?'}},
 search_research_grants:{source:'Europe PMC',description:'Search research grants in Europe PMC',input:{query:'string',limit:'number?'}},
 search_compounds:{source:'ChEMBL',description:'Search compounds',input:{query:'string',limit:'number?'}},
 get_bioactivity:{source:'ChEMBL',description:'Get compound bioactivity',input:{chemblId:'string',limit:'number?'}},
 search_targets:{source:'ChEMBL',description:'Search ChEMBL targets',input:{query:'string',limit:'number?'}},
 search_disease_targets:{source:'Open Targets',description:'Search disease/target evidence',input:{query:'string',limit:'number?'}},
 get_target_evidence:{source:'Open Targets',description:'Get target evidence by Ensembl ID',input:{targetId:'string'}},
 rank_drug_targets:{source:'Open Targets',description:'Rank drug targets for a disease/query',input:{query:'string',limit:'number?'}}
};
async function j(url,opt){const r=await fetch(url,opt);if(!r.ok)throw new Error(url+' '+r.status);return r.json()}
function rec(title,meta,url){return{title:String(title||'Record'),meta:String(meta||''),url:url||''}}
async function pubmed(ids){if(!ids.length)return[];const d=await j(`https://eutils.ncbi.nlm.nih.gov/entrez/eutils/esummary.fcgi?db=pubmed&id=${ids.join(',')}&retmode=json`);return ids.map(id=>{const x=d.result?.[id]||{};return rec(x.title,`PMID ${id} · ${x.pubdate||''} · ${(x.authors||[]).slice(0,3).map(a=>a.name).join(', ')}`,`https://pubmed.ncbi.nlm.nih.gov/${id}/`)})}
async function call(tool,a={}){
 const q=encodeURIComponent(a.query||a.term||'');const limit=Math.min(Number(a.limit||5),10);
 switch(tool){
  case 'search_publications':{const d=await j(`https://eutils.ncbi.nlm.nih.gov/entrez/eutils/esearch.fcgi?db=pubmed&term=${q}&retmode=json&retmax=${limit}&sort=relevance`);return pubmed(d.esearchresult?.idlist||[])}
  case 'get_publication_details':return pubmed([String(a.pmid||a.id||'')].filter(Boolean));
  case 'find_related_publications':{const d=await j(`https://eutils.ncbi.nlm.nih.gov/entrez/eutils/elink.fcgi?dbfrom=pubmed&db=pubmed&id=${encodeURIComponent(a.pmid||a.id||'')}&retmode=json`);const ids=(d.linksets?.[0]?.linksetdbs?.[0]?.links||[]).slice(0,limit);return pubmed(ids)}
  case 'search_trials':{const d=await j(`https://clinicaltrials.gov/api/v2/studies?query.term=${q}&pageSize=${limit}&format=json`);return(d.studies||[]).map(st=>{const p=st.protocolSection||{},id=p.identificationModule||{},s=p.statusModule||{},de=p.designModule||{};return rec(id.briefTitle||id.officialTitle,`${id.nctId||''} · ${(de.phases||[]).join(', ')} · ${s.overallStatus||''} · enrolment ${de.enrollmentInfo?.count??'not stated'}`,id.nctId?`https://clinicaltrials.gov/study/${id.nctId}`:'')})}
  case 'get_trial_details':case 'compare_trial_designs':{const ids=a.nctIds||[a.nctId||a.id];const out=[];for(const id of ids.filter(Boolean).slice(0,5)){const d=await j(`https://clinicaltrials.gov/api/v2/studies/${encodeURIComponent(id)}`);const p=d.protocolSection||{},im=p.identificationModule||{},de=p.designModule||{},ar=p.armsInterventionsModule||{};out.push(rec(im.briefTitle||im.officialTitle,`${im.nctId||id} · ${(de.phases||[]).join(', ')} · enrolment ${de.enrollmentInfo?.count??'not stated'} · arms ${(ar.armGroups||[]).map(x=>x.label).join('; ')}`,`https://clinicaltrials.gov/study/${im.nctId||id}`))}return out}
  case 'search_drug_approvals':case 'get_drug_label':{const d=await j(`https://api.fda.gov/drug/label.json?search=${encodeURIComponent('openfda.generic_name:"'+(a.query||'')+'" OR openfda.brand_name:"'+(a.query||'')+'"')}&limit=${limit}`);return(d.results||[]).map(x=>{const o=x.openfda||{};return rec((o.brand_name||[])[0]||(o.generic_name||[])[0],`${(o.generic_name||[])[0]||''} · ${(o.manufacturer_name||[])[0]||''} · label effective ${x.effective_time||''}`,'https://open.fda.gov/apis/drug/label/')})}
  case 'search_safety_information':{const d=await j(`https://api.fda.gov/drug/event.json?search=${encodeURIComponent('patient.drug.medicinalproduct:"'+(a.query||'')+'"')}&limit=${limit}`);return(d.results||[]).map(x=>rec('FDA adverse event report',`${x.receivedate||''} · serious ${x.serious||''} · reactions ${(x.patient?.reaction||[]).slice(0,5).map(r=>r.reactionmeddrapt).join('; ')}`,'https://open.fda.gov/apis/drug/event/'))}
  case 'search_full_text':case 'search_research_grants':{const query=tool==='search_research_grants'?`(${a.query||''}) AND (grant OR funding)`:(a.query||'');const d=await j(`https://www.ebi.ac.uk/europepmc/webservices/rest/search?query=${encodeURIComponent(query)}&format=json&pageSize=${limit}&resultType=core`);return(d.resultList?.result||[]).map(x=>rec(x.title,`${x.pubYear||''} · ${x.authorString||''} · ${x.doi?'DOI '+x.doi:''}`,x.doi?`https://doi.org/${x.doi}`:`https://europepmc.org/article/${x.source||'MED'}/${x.id||''}`))}
  case 'get_citations':{const src=a.source||'MED';const d=await j(`https://www.ebi.ac.uk/europepmc/webservices/rest/${src}/${encodeURIComponent(a.id||a.pmid||'')}/citations?format=json&pageSize=${limit}`);return(d.citationList?.citation||[]).map(x=>rec(x.title,`${x.pubYear||''} · ${x.authorString||''} · cited by ${x.citedByCount??''}`,x.doi?`https://doi.org/${x.doi}`:''))}
  case 'search_compounds':{const d=await j(`https://www.ebi.ac.uk/chembl/api/data/molecule/search.json?q=${q}&limit=${limit}`);return(d.molecules||[]).map(x=>rec(x.pref_name||x.molecule_chembl_id,`${x.molecule_chembl_id||''} · max phase ${x.max_phase??'not stated'}`,`https://www.ebi.ac.uk/chembl/explore/compound/${x.molecule_chembl_id}`))}
  case 'get_bioactivity':{const d=await j(`https://www.ebi.ac.uk/chembl/api/data/activity.json?molecule_chembl_id=${encodeURIComponent(a.chemblId||a.id||'')}&limit=${limit}`);return(d.activities||[]).map(x=>rec(x.target_pref_name||x.target_chembl_id,`${x.standard_type||''} ${x.standard_value||''} ${x.standard_units||''} · assay ${x.assay_chembl_id||''}`,`https://www.ebi.ac.uk/chembl/explore/compound/${a.chemblId||a.id||''}`))}
  case 'search_targets':{const d=await j(`https://www.ebi.ac.uk/chembl/api/data/target/search.json?q=${q}&limit=${limit}`);return(d.targets||[]).map(x=>rec(x.pref_name||x.target_chembl_id,`${x.target_chembl_id||''} · ${x.target_type||''} · ${x.organism||''}`,`https://www.ebi.ac.uk/chembl/explore/target/${x.target_chembl_id}`))}
  case 'search_disease_targets':case 'rank_drug_targets':{const gql={query:`query Search($q:String!){search(queryString:$q,entityNames:["target","disease"],page:{index:0,size:${limit}}){total hits{id name entity description}}}`,variables:{q:a.query||''}};const d=await j('https://api.platform.opentargets.org/api/v4/graphql',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(gql)});return(d.data?.search?.hits||[]).map((x,i)=>rec(`${i+1}. ${x.name||x.id}`,`${x.entity||''} · ${x.id||''} · ${(x.description||'').slice(0,180)}`,x.entity==='target'?`https://platform.opentargets.org/target/${x.id}`:`https://platform.opentargets.org/disease/${x.id}`))}
  case 'get_target_evidence':{const gql={query:`query Target($id:String!){target(ensemblId:$id){id approvedSymbol approvedName biotype functionDescriptions associatedDiseases(page:{index:0,size:5}){rows{disease{name} score}}}}`,variables:{id:a.targetId||a.id||''}};const d=await j('https://api.platform.opentargets.org/api/v4/graphql',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(gql)});const t=d.data?.target;if(!t)return[];return[rec(`${t.approvedSymbol||''} ${t.approvedName||''}`,`${t.id} · ${t.biotype||''} · top diseases ${(t.associatedDiseases?.rows||[]).map(r=>r.disease.name+' '+Number(r.score).toFixed(2)).join('; ')}`,`https://platform.opentargets.org/target/${t.id}`)]}
  default:throw new Error('Unknown tool '+tool)
 }
}
module.exports=async(req,res)=>{
 if(req.method==='GET')return res.status(200).json({tools:Object.entries(TOOLS).map(([name,v])=>({name,...v}))});
 const body=req.body||{};const tool=body.tool;const args=body.arguments||body.args||{};
 if(!TOOLS[tool])return res.status(400).json({error:'Unknown tool',tools:Object.keys(TOOLS)});
 try{const records=await call(tool,args);return res.status(200).json({tool,source:TOOLS[tool].source,records})}catch(e){return res.status(200).json({tool,source:TOOLS[tool].source,message:String(e&&e.message||e).slice(0,500),records:[]})}
};
module.exports.config={maxDuration:60};
