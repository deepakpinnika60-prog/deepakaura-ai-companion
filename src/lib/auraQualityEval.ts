/** Deterministic checks for supplied facts/language/completion, not an LLM grading itself. */
export type QualityExpectation = { anyOf?:string[][]; forbidden?:string[]; numbers?:number[]; script?:"telugu"|"latin"|"hindi" };
export function gradeQualityAnswer(answer:string,expected:QualityExpectation) {
  const text=answer.normalize("NFKC").toLocaleLowerCase();
  const failures:string[]=[];
  if(!text.trim())failures.push("empty_answer");
  for(const group of expected.anyOf??[])if(!group.some(term=>text.includes(term.normalize("NFKC").toLocaleLowerCase())))failures.push(`missing_fact:${group.join("|")}`);
  for(const term of expected.forbidden??[])if(text.includes(term.toLocaleLowerCase()))failures.push(`forbidden:${term}`);
  const numbers=(text.match(/-?\d+(?:\.\d+)?/g)??[]).map(Number);
  for(const value of expected.numbers??[])if(!numbers.includes(value))failures.push(`missing_number:${value}`);
  if(expected.script==="telugu"&& !/[\u0c00-\u0c7f]{2}/u.test(text))failures.push("missing_telugu");
  if(expected.script==="hindi"&&!/[\u0900-\u097f]{2}/u.test(text))failures.push("missing_hindi");
  if(expected.script==="latin"&&/[\u0900-\u097f\u0c00-\u0c7f]/u.test(text))failures.push("script_drift");
  if(expected.script==="telugu"&&/[\u0900-\u097f]/u.test(text))failures.push("script_drift");
  if(/<think>|<analysis>|```html/i.test(text))failures.push("unrequested_internal_or_app_output");
  return {passed:failures.length===0,failures};
}