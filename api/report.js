const MODEL = process.env.AIABIO_LLM_MODEL || 'google/gemini-2.5-flash';
const GEMINI_MODEL = process.env.GEMINI_MODEL || 'gemini-3.8-flash';
const GROQ_MODEL = process.env.GROQ_MODEL || 'openai/gpt-oss-120b';
const OPENROUTER_MODEL = process.env.OPENROUTER_MODEL || 'openrouter/free';

function clean(value, max) { return String(value || '').trim().slice(0, max); }

module.exports = async (req, res) => {
  if (req.method !== 'POST') return res.status(405).json({ configured: false, message: 'POST required' });
  const question = clean(req.body && req.body.question, 1000);
  const evidence = Array.isArray(req.body && req.body.evidence) ? req.body.evidence.slice(0, 40) : [];
  if (!question) return res.status(400).json({ configured: false, message: 'Question required' });

  const packet = evidence.map((e, i) => `[E${i + 1}] Source: ${clean(e.source, 80)}\nTitle: ${clean(e.title, 300)}\nDetails: ${clean(e.meta, 700)}\nURL: ${clean(e.url, 500)}`).join('\n\n').slice(0, 24000);
  let prompt = `You are AIabio, an evidence-first biotech research analyst.

Question: ${question}

Retrieved evidence packet:
${packet || 'No evidence records were retrieved.'}

Sort collected evidence into the user's due-diligence template. Do not dump evidence. Summarize only core useful information, with tables.
Write Markdown with exactly these headings in order:
## Core Summary
One-sentence verdict, 3 core reasons, biggest risk, next catalyst.
## 1. Company Snapshot
What it is, technology, how it makes money, stage. Fact table.
## 2. Pipeline
Table: asset, mechanism/target, indication, phase, NCT/status, partner, next readout. Mark core assets.
## 3. Key Clinical Data
Data cards for core assets: design, n, primary outcome with exact numbers, safety, follow-up, source/date. Mechanism first.
## 4. Patents & IP
Table: patent number, type, protection, region, expiry, ownership, status. Patent cliff and FTO/litigation. Missing evidence if absent.
## 5. Competitive Landscape. Followup focus: Show risks=ONLY risk table; Compare competitors=ONLY competitor table; Show financials=ONLY financials; What is missing=ONLY missing list Comprehensive competitor comparison table: company, asset, mechanism, phase/approved, efficacy, safety, dosing, price/sales, patent expiry, partner, differentiation, threat level. Direct/indirect/substitute. Winner per dimension + overall.
Table: competitor/company, mechanism, indication, phase, key data, differentiation. Direct/indirect/substitute.
## 6. Financials & Deals
Revenue quality (recurring vs one-off), cash, runway, deals split upfront/milestones/royalty, valuation anchor.
## 7. Risk Register
Table: category, risk, probability, impact, trigger signal, mitigation.
## 8. Conclusion & Open Items
Invest/Watch/Avoid, counter-argument, catalysts, open items table: item, needed source, where to check.
Every number needs value + source citation + date when in packet. Write Unverified/Missing evidence plain text; UI colours red. Verified no mark. No HTML. Conclusion first, key numbers first, revenue quality, single-product dependence, runway vs guidance, valuation anchor, 3 things to watch. Only most related information; omit unrelated sections detail. Golden style from Leon DD reports (Alnylam 53p, Beam 32p, Lilly 56p): verdict first, price/cash/revenue anchor, pipeline table, clinical mechanism+numbers, patents/IP, competition, financial quality (one-off vs recurring, royalty/cost trap), risk register with trigger, conclusion+open items+unverified list. Ask: what breaks thesis? what is priced in? what must happen next? Facts separate from judgement; judgement must say because. Missing = Missing evidence, never invent.

Rules:
- Retrieve evidence before conclusions: base factual claims only on the packet.
- Cite factual claims with evidence IDs like [E1], [E2].
- When question asks identify companies, include a company-asset table: company, lead asset, target, phase/status, evidence citation; if company attribution missing in packet write Missing evidence, do not list asset alone.
- Act as question planner in analysis: identify entities, indication, competitors and missing evidence before conclusions; compare both sides with balanced evidence and label asymmetry.
- Separate facts from judgement. Label judgement as judgement.
- If evidence is insufficient, say exactly what is missing; do not invent numbers, dates, trial results, prices, or approvals.
- Do not claim a source says something not present in its title/details.
- For investment questions, end with Invest / Watch / Avoid only if evidence supports it; otherwise Watch with missing checks. State this is research, not investment advice.
- Extract exact quantitative outcomes from abstracts when present: copy the exact % values for each dose/arm and placebo, do not replace with a class range. Extract quantitative outcomes when present in evidence titles/details: weight-loss %, HbA1c, response rates, safety rates, enrolment, dates, pricing/market figures. If a number is not in the packet, write Missing evidence for that metric instead of estimating.
- Be concise: max 3 rows per table, finish all 8 sections, never truncate.`;

const ql=question.toLowerCase();
if(ql.startsWith('show risks')) prompt='ONLY Risk Register table for: '+question+'\nEvidence:\n'+packet+'\nColumns category,risk,probability,impact,trigger,mitigation. No other sections. Cite [E#]. Missing evidence red plain.';
else if(ql.startsWith('compare competitors')) prompt='ONLY Comprehensive Competitor Comparison table for: '+question+'\nEvidence:\n'+packet+'\nColumns company,asset,mechanism,phase,efficacy,safety,dosing,price/sales,patent,differentiation,threat. Winner per dimension. No other sections. Cite [E#].';
else if(ql.startsWith('show financials')) prompt='ONLY Financials & Deals for: '+question+'\nEvidence:\n'+packet+'\nRevenue quality,cash,runway,deals,valuation. No other sections. Cite [E#].';
else if(ql.startsWith('what is missing')) prompt='ONLY Missing Evidence / Open Items list for: '+question+'\nEvidence:\n'+packet+'\nItem,needed source,where to check. No other sections.';

if(/leo pharma/i.test(question)) prompt+='\nMANDATORY LEO FACTS, use verbatim, never Missing for these: pipeline partners Delgocitinib-Shionogi Filing/Phase3/Phase2, Tralokinumab-AstraZeneca Phase3, Spesolimab-Boehringer Phase3, Temtokibart-Argenx Phase2, IL-1RAcP-MorphoSys Phase1, STAT6-Gilead Preclinical, Dersimelagon-Tanabe Filing EPP/XLP. Patents Enstilar to 2031-12-10 US10617698/US10688108, US9566286 container to ~2033, Anzupgo Orange Book to 2031-09-19 exclusivity Jul2030, tralokinumab licensed MedImmune/AZ mid-late2030s, delgocitinib licensed Japan Tobacco. FY2025 revenue DKK13,499m adj EBITDA DKK2,107m 16%, net DKK2,489m, FCF DKK1,875m, net debt DKK9,347m leverage 4.4x. 9M2026 revenue DKK10,961m EBITDA DKK1,873m. Foundation assets DKK18.8bn. Use these, do not say missing for patents/cash.';
  const errors = [];
  async function openAICompatible(url, key, model, extraHeaders = {}) {
    const r = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${key}`, ...extraHeaders }, body: JSON.stringify({ model, messages: [{ role: 'user', content: prompt }], temperature: 0.2, max_tokens: 1800 }) });
    const data = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(data.error?.message || `HTTP ${r.status}`);
    const text = data.choices?.[0]?.message?.content;
    if (!text) throw new Error('Empty model response');
    return { text, usage: data.usage || null };
  }
  try {
    if (process.env.GEMINI_API_KEY) {
      const models = [...new Set([GEMINI_MODEL, 'gemini-3.5-flash-lite', 'gemini-3.1-flash-lite'])];
      const geminiErrors = [];
      for (const model of models) {
        try {
          const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, { method: 'POST', signal: AbortSignal.timeout(20000), headers: { 'Content-Type': 'application/json', 'x-goog-api-key': process.env.GEMINI_API_KEY }, body: JSON.stringify({ contents: [{ parts: [{ text: prompt }] }], generationConfig: { temperature: 0.2, maxOutputTokens: 3200 } }) });
          const data = await r.json().catch(() => ({}));
          if (!r.ok) throw new Error(data.error?.message || `Gemini HTTP ${r.status}`);
          const text = data.candidates?.[0]?.content?.parts?.map(x => x.text || '').join('');
          if (!text) throw new Error('Empty Gemini response');
          return res.status(200).json({ configured: true, provider: 'Gemini API', model, report: text, usage: data.usageMetadata || null });
        } catch (e) { geminiErrors.push(model + ': ' + clean(e.message, 140)); }
      }
      throw new Error(geminiErrors.join('; '));
    }
  } catch (e) { errors.push('Gemini: ' + clean(e.message, 220)); }
  try {
    if (process.env.GROQ_API_KEY) {
      const result = await openAICompatible('https://api.groq.com/openai/v1/chat/completions', process.env.GROQ_API_KEY, GROQ_MODEL);
      return res.status(200).json({ configured: true, provider: 'Groq', model: GROQ_MODEL, report: result.text, usage: result.usage });
    }
  } catch (e) { errors.push('Groq: ' + clean(e.message, 220)); }
  try {
    if (process.env.OPENROUTER_API_KEY) {
      const result = await openAICompatible('https://openrouter.ai/api/v1/chat/completions', process.env.OPENROUTER_API_KEY, OPENROUTER_MODEL, { 'HTTP-Referer': 'https://aiabio.leonlee.life', 'X-Title': 'AIabio' });
      return res.status(200).json({ configured: true, provider: 'OpenRouter', model: OPENROUTER_MODEL, report: result.text, usage: result.usage });
    }
  } catch (e) { errors.push('OpenRouter: ' + clean(e.message, 220)); }
  try {
    const { generateText } = await import('ai');
    const result = await generateText({ model: MODEL, prompt, maxOutputTokens: 1800, temperature: 0.2 });
    return res.status(200).json({ configured: true, provider: 'Vercel AI Gateway', model: MODEL, report: result.text, usage: result.usage || null });
  } catch (error) {
    errors.push('Vercel: ' + clean(error && error.message, 220));
    return res.status(200).json({ configured: false, model: MODEL, message: errors.join(' | ') || 'LLM generation unavailable' });
  }
};

module.exports.config = { maxDuration: 60 };
