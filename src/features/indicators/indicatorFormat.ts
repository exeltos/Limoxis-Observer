// The numerator / denominator of an indicator as the reader's language writes numbers (owner, 09/12/2026):
// «13.920 / 45.497,6» in Greek, «13,920 / 45,497.6» in English, at most one decimal. The calculation keeps the
// plain numbers («13920 / 45497.62»); only what is shown is formatted, so stored data stays numeric.
export function formatIndicatorNumber(value: unknown,language: string){
 if(value==null||value==='')return '—'
 const n=Number(value)
 return Number.isFinite(n)?new Intl.NumberFormat(language==='en'?'en-GB':'el-GR',{maximumFractionDigits:1}).format(n):String(value)
}

export function formatIndicatorEvidence(evidence: string|null|undefined,language: string){
 if(!evidence||evidence==='manual')return evidence||''
 return String(evidence).replace(/-?\d+(?:\.\d+)?/g,match=>formatIndicatorNumber(match,language))
}
