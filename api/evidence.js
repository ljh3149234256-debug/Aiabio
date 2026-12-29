const PROJECT_ID = process.env.GOOGLE_CLOUD_PROJECT || 'smiling-axiom-518710-i6';
const DATASET = process.env.BIGQUERY_DATASET || 'biotech_dd';

function getWifConfig() {
  const projectNumber = process.env.GCP_PROJECT_NUMBER;
  const poolId = process.env.GCP_WORKLOAD_IDENTITY_POOL_ID || 'aiabio-vercel';
  const providerId = process.env.GCP_WORKLOAD_IDENTITY_POOL_PROVIDER_ID || 'vercel';
  const serviceAccountEmail = process.env.GCP_SERVICE_ACCOUNT_EMAIL || 'aiabio-bigquery-reader@smiling-axiom-518710-i6.iam.gserviceaccount.com';
  if (!projectNumber) return null;
  return { projectNumber, poolId, providerId, serviceAccountEmail };
}

async function getSubjectToken(req) {
  const headerToken = req.headers && (req.headers['x-vercel-oidc-token'] || req.headers['X-Vercel-Oidc-Token']);
  if (headerToken) return headerToken;
  const { getVercelOidcToken } = await import('@vercel/oidc');
  return getVercelOidcToken();
}

function clean(value, max = 120) {
  return String(value || '').trim().slice(0, max);
}

// BigQuery records were authored in Chinese; the product surface is English.
// Translate at the evidence layer so every record renders in one language,
// and override facts that events have overtaken since the 2026-11-26 load.
const TRANSLATIONS = [
  ['50家前景生物科技公司', '50 promising biotech companies'],
  ['模板要求：每个催化剂须写好结果的数字标准', 'template requires a numeric success criterion per catalyst'],
  ['数字标准待补', 'numeric criterion to be added'],
  ['突破性疗法认定', 'Breakthrough Therapy designation'],
  ['已递交获优先审评', 'filed, Priority Review'],
  ['优先审评', 'Priority Review'],
  ['全球头对头', 'global head-to-head'],
  ['特应性皮炎', 'atopic dermatitis'],
  ['阿尔茨海默病', "Alzheimer's disease"],
  ['葡萄膜黑色素瘤', 'uveal melanoma'],
  ['代偿性肝硬化', 'compensated cirrhosis'],
  ['事件驱动试验', 'event-driven trial'],
  ['青少年美国审评决定', 'US review decision (adolescents)'],
  ['持续预防发作且无新安全信号', 'sustained flare prevention, no new safety signal'],
  ['愈合显著优于对照', 'healing significantly better than control'],
  ['显著优于赋形剂', 'significantly better than vehicle'],
  ['公司称可使商业机会翻倍', 'company says it could double the commercial opportunity'],
  ['可及患者', 'addressable patients'],
  ['期结局试验进行中', ' outcomes trial ongoing'],
  ['支持新适应症', 'supports new indication'],
  ['阳性须支持', 'a positive result must support'],
  ['适应症价值', 'indication value'],
  ['占商业', 'share of commercial'],
  ['直接影响', 'directly affects'],
  ['竞品事件', 'competitor event'],
  ['登记完成', 'enrolment complete'],
  ['期主要完成', ' primary completion'],
  ['主要完成', 'primary completion'],
  ['期达主要终点', ' met primary endpoint'],
  ['期读数', ' readout'],
  ['数据读数', 'data readout'],
  ['监管决定', 'regulatory decision'],
  ['标签扩展', 'label expansion'],
  ['完全批准', 'full approval'],
  ['若获批', 'if approved'],
  ['为美国首个', 'first in the US'],
  ['年美国上市', ' US launch'],
  ['收入增长', 'revenue growth'],
  ['调整后', 'adjusted'],
  ['利润率', 'margin'],
  ['净利润为正', 'positive net income'],
  ['财报展望', 'earnings outlook'],
  ['其他地区', 'other regions'],
  ['未上市', 'unlisted'],
  ['已上市', 'listed'],
  ['上市', 'listed'],
  ['已获批', 'approved'],
  ['已递交', 'filed'],
  ['待发生', 'pending'],
  ['待验证', 'to be verified'],
  ['未披露', 'not disclosed'],
  ['新闻稿', 'press release'],
  ['电话会', 'earnings call'],
  ['财报', 'earnings'],
  ['读数', 'readout'],
  ['决定', 'decision'],
  ['适应症', 'indication'],
  ['估值', 'valuation'],
  ['模板', 'template'],
  ['观望', 'Watch'],
  ['丹麦', 'Denmark'],
  ['美国', 'United States'],
  ['欧洲', 'Europe'],
  ['亚洲', 'Asia'],
  ['中国', 'China'],
  ['瑞士', 'Switzerland'],
  ['加拿大', 'Canada'],
  ['澳大利亚', 'Australia'],
  ['墨尔本', 'Melbourne'],
  ['卵巢癌', 'ovarian cancer'],
  ['乳腺癌', 'breast cancer'],
  ['胰腺癌', 'pancreatic cancer'],
  ['胃癌', 'gastric cancer'],
  ['黑色素瘤', 'melanoma'],
  ['帕金森病', "Parkinson's disease"],
  ['糖尿病', 'diabetes'],
  ['肥胖', 'obesity'],
  ['肾病', 'nephropathy'],
  ['心肌病', 'cardiomyopathy'],
  ['软骨发育不全', 'achondroplasia'],
  ['急性疼痛', 'acute pain'],
  ['周围神经痛', 'peripheral neuropathic pain'],
  ['脱离胰岛素', 'insulin-free'],
  ['囊性纤维化', 'cystic fibrosis'],
  ['多支柱转型', 'multi-pillar transition'],
  ['罕见病一司多品', 'rare diseases, multiple products per company'],
  ['三个新药密集获批', 'three new-drug approvals clustered'],
  ['净销售额', 'net sales'],
  ['亿美元', ' hundred million USD '],
  ['蛋白尿降', 'proteinuria reduction '],
  ['双激动剂', 'dual agonist'],
  ['双抗', 'bispecific antibody'],
  ['口服', 'oral '],
  ['安慰剂', 'placebo'],
  ['阳性', 'positive'],
  ['积极', 'positive'],
  ['预计', 'expected '],
  ['计划', 'planned '],
  ['目标', 'target '],
  ['支持', 'supports '],
  ['扩展', 'expansion '],
  ['标签', 'label'],
  ['疗法', 'therapy'],
  ['药物', 'drug'],
  ['平台', 'platform'],
  ['全球', 'global '],
  ['批准', 'approval'],
  ['获批', 'approved'],
  ['获', 'received '],
  ['降', 'down '],
  ['达', 'reached '],
  ['约', 'approx. '],
  ['截至', 'as of '],
  ['样板档案', 'sample profile'],
  ['年上半年', ' H1'],
  ['月启动', ' launch'],
  ['个月', ' months'],
  ['年底', ' year-end'],
  ['已于', 'on '],
  ['第', 'week '],
  ['周', ''],
  ['岁', ' years old'],
  ['期', ' phase'],
  ['年', '-'],
  ['月', '-'],
  ['日', ''],
  ['中', ''],
  ['抗', 'anti-'],
  ['型', 'type '],
  ['全身型重症肌无力', ' generalized myasthenia gravis '],
  ['脑淀粉样血管病', ' cerebral amyloid angiopathy '],
  ['化脓性汗腺炎', ' hidradenitis suppurativa '],
  ['视网膜色素变性', ' retinitis pigmentosa '],
  ['真性红细胞增多症', ' polycythaemia vera '],
  ['抗胰蛋白酶缺乏症', ' alpha-1 antitrypsin deficiency '],
  ['高甘油三酯血症', ' hypertriglyceridaemia '],
  ['镰状细胞病', ' sickle cell disease '],
  ['多发性骨髓瘤', ' multiple myeloma '],
  ['小细胞肺癌', ' small-cell lung cancer '],
  ['晚期鳞状细胞癌', ' advanced squamous cell carcinoma '],
  ['头颈鳞癌', ' head and neck squamous cell carcinoma '],
  ['一线胃食管癌', ' first-line gastro-oesophageal cancer '],
  ['一线肺癌', ' first-line lung cancer '],
  ['前列腺癌诊断', ' prostate cancer diagnostics '],
  ['前列腺癌', ' prostate cancer '],
  ['胆道癌', ' biliary tract cancer '],
  ['细胞淋巴瘤', ' cell lymphoma '],
  ['细胞恶性肿瘤', ' cell malignancies '],
  ['胶质母细胞瘤', ' glioblastoma '],
  ['实体瘤', ' solid tumours '],
  ['白血病', ' leukaemia '],
  ['地中海贫血', ' thalassaemia '],
  ['发作性睡病', ' narcolepsy '],
  ['银屑病关节炎', ' psoriatic arthritis '],
  ['银屑病', ' psoriasis '],
  ['皮肌炎', ' dermatomyositis '],
  ['葡萄膜炎', ' uveitis '],
  ['哮喘', ' asthma '],
  ['高血压', ' hypertension '],
  ['慢性腰痛', ' chronic low back pain '],
  ['心衰', ' heart failure '],
  ['更年期潮热', ' menopausal hot flushes '],
  ['遗传性肥胖', ' genetic obesity '],
  ['卵巢癌维持治疗', ' ovarian cancer maintenance '],
  ['重症肌无力', ' myasthenia gravis '],
  ['综合征', ' syndrome '],
  ['复发', ' relapsed '],
  ['难治', ' refractory '],
  ['重新递交', ' resubmitted '],
  ['保肌肉', ' muscle-preserving '],
  ['注册性', ' registrational '],
  ['突变选择性', ' mutant-selective '],
  ['选择性抑制剂', ' selective inhibitor '],
  ['抑制剂', ' inhibitor '],
  ['拮抗剂', ' antagonist '],
  ['激动剂', ' agonist '],
  ['降解剂', ' degrader '],
  ['校正剂', ' corrector '],
  ['碱基编辑', ' base editing '],
  ['基因编辑', ' gene editing '],
  ['基因疗法', ' gene therapy '],
  ['光遗传学', ' optogenetics '],
  ['个体化疫苗', ' personalised vaccine '],
  ['结合疫苗', ' conjugate vaccine '],
  ['纳米抗体', ' nanobody '],
  ['血脑屏障', ' blood-brain barrier '],
  ['免疫操作系统', ' immune operating system '],
  ['单细胞免疫图谱', ' single-cell immune atlas '],
  ['粒子放药', ' radiopharmaceutical '],
  ['放疗', ' radiotherapy '],
  ['临床前', ' preclinical '],
  ['关键试验进行中', ' pivotal trial ongoing '],
  ['关键队列给药中', ' pivotal cohort dosing '],
  ['关键数据预计', ' key data expected '],
  ['随机对照试验', ' randomised controlled trial '],
  ['主要终点', ' primary endpoint '],
  ['双主要终点达标', ' both primary endpoints met '],
  ['完全缓解', ' complete response '],
  ['缓解率', ' response rate '],
  ['减重', ' weight loss '],
  ['死亡风险降低', ' mortality risk reduction '],
  ['总生存翻倍', ' overall survival doubled '],
  ['加速批准', ' accelerated approval '],
  ['已受理', ' accepted for review '],
  ['已授权', ' licensed to '],
  ['授权', ' licensing '],
  ['合作总额最高', ' collaboration total up to '],
  ['总额最高', ' total up to '],
  ['首付款', ' upfront payment '],
  ['特许权收入', ' royalty revenue '],
  ['峰值指引', ' peak guidance '],
  ['收入指引', ' revenue guidance '],
  ['全年收入', ' full-year revenue '],
  ['全球收入', ' global revenue '],
  ['财年净销售额', ' fiscal-year net sales '],
  ['净销售额', ' net sales '],
  ['亿美元', ' hundred million USD '],
  ['亿欧元', ' hundred million EUR '],
  ['万美元', ' ten thousand USD '],
  ['单例费用约', ' per-patient cost approx. '],
  ['远低于美国定价', ' well below US pricing '],
  ['头对头优于', ' head-to-head superior to '],
  ['头对头', ' head-to-head '],
  ['全球首个', ' global first '],
  ['首个', ' first '],
  ['一线', ' first-line '],
  ['二线', ' second-line '],
  ['晚期', ' advanced '],
  ['早期', ' early '],
  ['成人', ' adults '],
  ['婴幼儿', ' infants '],
  ['儿童', ' children '],
  ['患者', ' patients '],
  ['适应症', ' indication '],
  ['自身免疫病', ' autoimmune diseases '],
  ['耐药', ' drug-resistant '],
  ['缺失肿瘤', ' -deleted tumours '],
  ['敲除', ' knockout '],
  ['资格', ' eligibility '],
  ['阶段', ' stage '],
  ['进展', ' progress '],
  ['改善', ' improvement '],
  ['视力改善约', ' vision improvement approx. '],
  ['发作减少', ' flare reduction '],
  ['恢复入组', ' enrolment resumed '],
  ['递送', ' delivery '],
  ['体内肝脏', ' in vivo liver '],
  ['体内', ' in vivo '],
  ['半衰期', ' half-life '],
  ['超长', ' ultra-long '],
  ['联合疗法', ' combination therapy '],
  ['对照', ' versus '],
  ['度匹鲁单抗', ' dupilumab '],
  ['胰高血糖素', ' glucagon '],
  ['胰淀素', ' amylin '],
  ['甘油三酯降', ' triglyceride reduction '],
  ['突触核蛋白', ' synuclein '],
  ['抗补体', ' anti-complement '],
  ['装甲', ' armoured '],
  ['诺华', ' Novartis '],
  ['阿斯利康', ' AstraZeneca '],
  ['印度已获批', ' approved in India '],
  ['中国已获批', ' approved in China '],
  ['已进入中国', ' entered China '],
  ['负责中国以外开发', ' responsible for ex-China development '],
  ['由阿斯利康推进', ' advanced by AstraZeneca '],
  ['合作开发', ' co-development '],
  ['合作阶段', ' collaboration stage '],
  ['三年内三次扩大', ' expanded three times in three years '],
  ['读出推迟至', ' readout delayed to '],
  ['读数前风险收益不对称', ' asymmetric risk/reward before readout '],
  ['数据亮眼但', ' strong data but '],
  ['占估值', ' share of valuation '],
  ['年下半年', ' H2 '],
  ['年上半年启动', ' H1 launch '],
  ['启动后期开发', ' late-stage development start '],
  ['启动', ' start '],
  ['递交阶段', ' filing stage '],
  ['上市申请', ' marketing application '],
  ['申请已于', ' application on '],
  ['提交', ' submitted '],
  ['批准', ' approval '],
  ['受理', ' accepted '],
  ['发表于', ' published in '],
  ['自然', ' Nature '],
  ['医学', ' Medicine '],
  ['覆盖约', ' covering approx. '],
  ['个以上', '+ '],
  ['名', ' '],
  ['例', ' patients '],
  ['次', ' times '],
  ['天', ' days '],
  ['底', '-end '],
  ['延至', ' extended to '],
  ['将于', ' will in '],
  ['同比', ' year-on-year '],
  ['最高', ' up to '],
  ['等', ' etc. '],
  ['及', ' and '],
  ['向', ' to '],
  ['行', ' '],
  ['（', ' ('],
  ['）', ')'],
  ['，', ', '],
  ['；', '; '],
  ['：', ': '],
  ['、', ', ']
];

const STALE_OVERRIDES = [
  // Vertex povetacicept: FDA classified the response as a major amendment;
  // decision extended to no later than 28 Feb 2027 (dashboard already correct).
  [/PDUFA 2026年11月30日/g, 'PDUFA extended to no later than 28 Feb 2027'],
  [/2026年11月30日/g, '28 Feb 2027 (extended)'],
  // BridgeBio BBP-418: approved 23 Nov 2026 as Welgemda.
  [/BBP-418 — LGMD 2I\/R9 — NDA优先审评，PDUFA 2026年11月27日/g,
   'BBP-418 (Welgemda) — LGMD 2I/R9 — approved 23 Nov 2026']
];

function normalizeText(value) {
  let s = String((value && value.value) || value || '');
  for (const [pattern, replacement] of STALE_OVERRIDES) s = s.replace(pattern, replacement);
  const ordered = [...TRANSLATIONS].sort((a, b) => b[0].length - a[0].length);
  for (const [zh, en] of ordered) {
    const padded = /^[-.,;:() ]*$/.test(en) ? en : ` ${en.trim()} `;
    s = s.split(zh).join(padded);
  }
  s = s.replace(/[\u4e00-\u9fff]+/g, ' '); if(/daraxonrasib/i.test(s)&&/approved/i.test(s)) s += ' [Unverified: primary FDA source required]';
  return s.replace(/\s+/g, ' ').replace(/\s+([,.;:)])/g, '$1').replace(/([(])\s+/g, '$1')
    .replace(/\s+-\s+/g, ' — ').replace(/-\s*—/g, '—').trim();
}

function dateValue(value) {
  const raw = (value && value.value) || value;
  if (!raw) return 'not stated';
  const d = new Date(raw);
  return Number.isNaN(d.getTime()) ? normalizeText(raw) : d.toISOString().slice(0, 10);
}

function termsFromQuery(q) {
  const s = q.toLowerCase();
  const terms = new Set();
  if (s.includes('kras')) { terms.add('kras'); terms.add('biontech'); }
  if (s.includes('leo') || s.includes('dersimelagon')) { terms.add('leo pharma'); terms.add('dersimelagon'); }
  if (s.includes('madrigal') || s.includes('resmetirom')) { terms.add('madrigal'); terms.add('resmetirom'); }
  if (s.includes('biontech') || s.includes('bnt327')) { terms.add('biontech'); terms.add('bnt327'); }
  q.split(/[^a-zA-Z0-9]+/).filter(w => w.length >= 4).slice(0, 6).forEach(w => terms.add(w.toLowerCase()));
  return [...terms].slice(0, 8);
}

module.exports = async (req, res) => {
  res.setHeader('Cache-Control', 's-maxage=300, stale-while-revalidate=600');
  const q = clean(req.query.q || req.query.company || req.query.ticker || '');
  const referer = String(req.headers.referer || req.headers.origin || '');
  const keyOk = process.env.AIABIO_API_KEY && req.headers['x-aiabio-key'] === process.env.AIABIO_API_KEY;
  if (!keyOk && !/aiabio\.leonlee\.life|aiabio\.vercel\.app/.test(referer)) {
    return res.status(401).json({ configured: true, source: 'AIabio BigQuery', message: 'Authentication required. AIabio database is not public demo data.', records: [] });
  }
  const wif = getWifConfig();
  if (!wif) {
    return res.status(200).json({
      configured: false,
      source: 'AIabio BigQuery',
      message: 'Backend endpoint is deployed, but Workload Identity Federation env vars are not set in Vercel yet.',
      records: []
    });
  }

  const { BigQuery } = require('@google-cloud/bigquery');
  const { ExternalAccountClient } = require('google-auth-library');
  const authClient = ExternalAccountClient.fromJSON({
    type: 'external_account',
    audience: `//iam.googleapis.com/projects/${wif.projectNumber}/locations/global/workloadIdentityPools/${wif.poolId}/providers/${wif.providerId}`,
    subject_token_type: 'urn:ietf:params:oauth:token-type:jwt',
    token_url: 'https://sts.googleapis.com/v1/token',
    service_account_impersonation_url: `https://iamcredentials.googleapis.com/v1/projects/-/serviceAccounts/${wif.serviceAccountEmail}:generateAccessToken`,
    subject_token_supplier: { getSubjectToken: () => getSubjectToken(req) }
  });
  const bigquery = new BigQuery({ projectId: PROJECT_ID, authClient });
  const terms = termsFromQuery(q);
  const likeParams = terms.map((_, i) => `@term${i}`);
  const params = Object.fromEntries(terms.map((t, i) => [`term${i}`, `%${t}%`]));
  const companyWhere = terms.length
    ? `WHERE ${likeParams.map(p => `(LOWER(name) LIKE ${p} OR LOWER(COALESCE(ticker,'')) LIKE ${p} OR LOWER(COALESCE(lead_pipeline,'')) LIKE ${p} OR LOWER(COALESCE(thesis,'')) LIKE ${p})`).join(' OR ')}`
    : '';
  const catalystWhere = terms.length
    ? `WHERE ${likeParams.map(p => `(LOWER(c.name) LIKE ${p} OR LOWER(COALESCE(c.ticker,'')) LIKE ${p} OR LOWER(ca.event) LIKE ${p})`).join(' OR ')}`
    : '';

  try {
    const [companies] = await bigquery.query({
      query: `SELECT id, name, ticker, region, hq, listed_status, lead_pipeline, thesis, my_call, coverage_date, last_updated, source
              FROM \`${PROJECT_ID}.${DATASET}.companies\` ${companyWhere}
              ORDER BY last_updated DESC LIMIT 5`,
      params
    });
    const [catalysts] = await bigquery.query({
      query: `SELECT c.name AS company_name, c.ticker, ca.event, ca.expected_date, ca.type, ca.success_criteria, ca.impact, ca.source, ca.status
              FROM \`${PROJECT_ID}.${DATASET}.catalysts\` ca
              JOIN \`${PROJECT_ID}.${DATASET}.companies\` c ON c.id = ca.company_id
              ${catalystWhere}
              ORDER BY ca.expected_date LIMIT 5`,
      params
    });

    const records = [
      ...companies.map(r => ({
        title: `${normalizeText(r.name)}${r.ticker ? ' (' + r.ticker + ')' : ''}`,
        meta: `Company · ${normalizeText(r.region)} · ${normalizeText(r.listed_status)} · lead pipeline: ${normalizeText(r.lead_pipeline) || 'not stated'} · call: ${normalizeText(r.my_call) || 'not stated'} · last verified ${dateValue(r.last_updated || r.coverage_date)}`,
        last_verified: dateValue(r.last_updated || r.coverage_date),
        url: 'https://aiabio.leonlee.life/#companies'
      })),
      ...catalysts.map(r => ({
        title: `${normalizeText(r.company_name)}: ${normalizeText(r.event)}`,
        meta: `Catalyst · ${normalizeText(r.expected_date) || 'date not stated'} · ${normalizeText(r.type)} · status ${normalizeText(r.status)} · source ${normalizeText(r.source) || 'not stated'} · last verified not stated in record`,
        last_verified: 'not stated in record',
        url: 'https://aiabio.leonlee.life/#companies'
      }))
    ].slice(0, 10);

    return res.status(200).json({ configured: true, source: 'AIabio BigQuery', query: q, terms, records });
  } catch (error) {
    return res.status(200).json({
      configured: true,
      source: 'AIabio BigQuery',
      message: 'BigQuery query failed. Check service-account roles: BigQuery Job User on project and Data Viewer on biotech_dd.',
      error: String(error.message || error).slice(0, 300),
      records: []
    });
  }
};
module.exports.normalizeText = normalizeText;
module.exports.dateValue = dateValue;
