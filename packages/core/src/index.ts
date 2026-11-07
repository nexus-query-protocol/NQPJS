export type NqpPrimitive = string | number | boolean | null;
export type NqpFieldValue = NqpPrimitive | NqpPrimitive[];
export type NqpVersion = "1.0" | (string & {});
export type NqpExpression =
  | {eq:[string,NqpFieldValue]} | {neq:[string,NqpFieldValue]} | {gt:[string,NqpFieldValue]}
  | {gte:[string,NqpFieldValue]} | {lt:[string,NqpFieldValue]} | {lte:[string,NqpFieldValue]}
  | {isNull:[string]} | {isNotNull:[string]}
  | {contains:[string,NqpFieldValue]} | {startsWith:[string,NqpFieldValue]} | {endsWith:[string,NqpFieldValue]}
  | {lower:[string]} | {upper:[string]}
  | {in:[string,NqpFieldValue[]]} | {notIn:[string,NqpFieldValue[]]}
  | {and:NqpExpression[]} | {or:NqpExpression[]} | {not:NqpExpression};
export interface NqpSort {field:string;direction?:"asc"|"desc"}
export interface NqpPage {limit:number;offset?:number;after?:string;before?:string}
export type NqpAggregateFunction="count"|"countDistinct"|"sum"|"min"|"max"|"avg";
export interface NqpAggregate {field:string;function:NqpAggregateFunction;alias?:string}
export interface NqpGroupBy {fields:string[]}
export interface NqpQuery {version?:NqpVersion;select?:string[];filter?:NqpExpression;sort?:NqpSort[];page?:NqpPage;count?:boolean;distinct?:string[];aggregate?:NqpAggregate[];groupBy?:NqpGroupBy[]}
export interface NqpPageInfo {limit:number;offset:number;totalCount:number;nextCursor?:string;previousCursor?:string}
export interface NqpResponse<T=unknown>{version:NqpVersion;data:T[];page?:NqpPageInfo;meta?:Record<string,unknown>}
export interface NqpError {version:NqpVersion;error:{code:string;message:string;details?:unknown}}
export interface NqpFieldMetadata{name:string;type:string;nullable:boolean;selectable?:boolean;filterable?:boolean;sortable?:boolean}
export interface NqpResourceMetadata{name:string;fields:NqpFieldMetadata[]}
export interface NqpCapabilities {version:NqpVersion;operators:{comparison:string[];logical:string[];nullChecks:string[];functions:string[]};limits:{maxPageSize:number;maxSortFields:number};features?:Record<string,boolean>}
export interface NqpProviderCapabilities {comparisonOperators:string[];logicalOperators:string[];functions:string[];aggregateFunctions:string[];supportsCount:boolean;supportsDistinct:boolean;supportsGroupBy:boolean;supportsCursorPagination?:boolean;supportsBatch?:boolean;supportsSubscriptions?:boolean;supportsFederation?:boolean}
export interface NqpQueryPlan {steps:{operation:string;description:string;estimatedCost:number}[];estimatedCost:number}

export const field = (name:string) => new NqpField(name);
export class NqpField {
 constructor(public readonly name:string){}
 eq(v:NqpFieldValue):NqpExpression{return {eq:[this.name,v]}} neq(v:NqpFieldValue):NqpExpression{return {neq:[this.name,v]}}
 gt(v:NqpFieldValue):NqpExpression{return {gt:[this.name,v]}} gte(v:NqpFieldValue):NqpExpression{return {gte:[this.name,v]}}
 lt(v:NqpFieldValue):NqpExpression{return {lt:[this.name,v]}} lte(v:NqpFieldValue):NqpExpression{return {lte:[this.name,v]}}
 isNull():NqpExpression{return {isNull:[this.name]}} isNotNull():NqpExpression{return {isNotNull:[this.name]}}
 contains(v:NqpFieldValue):NqpExpression{return {contains:[this.name,v]}} startsWith(v:NqpFieldValue):NqpExpression{return {startsWith:[this.name,v]}}
 endsWith(v:NqpFieldValue):NqpExpression{return {endsWith:[this.name,v]}} lower():NqpExpression{return {lower:[this.name]}} upper():NqpExpression{return {upper:[this.name]}}
 in(v:NqpFieldValue[]):NqpExpression{return {in:[this.name,v]}} notIn(v:NqpFieldValue[]):NqpExpression{return {notIn:[this.name,v]}}
}
export const and=(...e:NqpExpression[]):NqpExpression=>({and:e}); export const or=(...e:NqpExpression[]):NqpExpression=>({or:e}); export const not=(e:NqpExpression):NqpExpression=>({not:e});
export class NqpQueryBuilder<T extends object=Record<string,unknown>>{
 private document:NqpQuery={version:"1.0"};
 select(...f:(keyof T&string)[]):this{this.document.select=[...f];return this}
 where(e:NqpExpression):this{this.document.filter=e;return this}
 orderBy(f:keyof T&string,direction:"asc"|"desc"="asc"):this{(this.document.sort??=[]).push({field:f,direction});return this}
 page(limit:number,offset=0):this{this.document.page={limit,offset};return this}
 after(cursor:string,limit=20):this{this.document.page={limit,after:cursor};return this}
 before(cursor:string,limit=20):this{this.document.page={limit,before:cursor};return this}
 take(limit:number):this{return this.page(limit,this.document.page?.offset??0)} skip(offset:number):this{return this.page(this.document.page?.limit??20,offset)}
 count(v=true):this{this.document.count=v;return this} distinct(...f:(keyof T&string)[]):this{this.document.distinct=[...f];return this}
 aggregate(f:keyof T&string,fn:NqpAggregateFunction,alias?:string):this{(this.document.aggregate??=[]).push({field:f,function:fn,...alias?{alias}:{}});return this}
 groupBy(...f:(keyof T&string)[]):this{(this.document.groupBy??=[]).push({fields:[...f]});return this}
 build():NqpQuery{return structuredClone(this.document)}
}
export const query=<T extends object=Record<string,unknown>>():NqpQueryBuilder<T>=>new NqpQueryBuilder<T>();

export interface ValidationResult{valid:boolean;errors:string[]}
export function validateQuery(q:NqpQuery,opts:{maxPageSize?:number;maxSortFields?:number;maxDepth?:number;supportedVersions?:readonly string[]}={}):ValidationResult{
 const errors:string[]=[]; const maxPage=opts.maxPageSize??100; const maxSort=opts.maxSortFields??10;
 if(q.version!==undefined&&!(opts.supportedVersions??["0.1","1.0"]).includes(q.version)) errors.push(`unsupported protocol version: ${q.version}`);
 if(q.page && (!Number.isInteger(q.page.limit)||q.page.limit<1||q.page.limit>maxPage)) errors.push("page.limit is outside the allowed range");
 if(q.page && q.page.offset!==undefined && (!Number.isInteger(q.page.offset)||q.page.offset<0)) errors.push("page.offset must be a non-negative integer");
 if(q.sort && q.sort.length>maxSort) errors.push("sort exceeds the configured maximum");
 if(q.select?.some(x=>!x||typeof x!=="string")) errors.push("select contains an invalid field");
 if(q.groupBy?.some(g=>!g.fields.length)) errors.push("groupBy requires fields");
 const comparisonOperators=new Set(["eq","neq","gt","gte","lt","lte","contains","startsWith","endsWith"]);
 const membershipOperators=new Set(["in","notIn"]); const unaryOperators=new Set(["isNull","isNotNull","lower","upper"]);
 const expression=(value:unknown,d=0):void=>{if(d>(opts.maxDepth??20)){errors.push("expression depth exceeded");return}if(!value||typeof value!=="object"||Array.isArray(value)){errors.push("filter expression must be an object");return}const keys=Object.keys(value);if(keys.length!==1){errors.push("filter expression must contain exactly one operator");return}const operator=keys[0],operands=(value as any)[operator];if(operator==="and"||operator==="or"){if(!Array.isArray(operands)||operands.length===0){errors.push(`${operator} requires at least one expression`);return}for(const item of operands)expression(item,d+1);return}if(operator==="not"){expression(operands,d+1);return}if(comparisonOperators.has(operator)){if(!Array.isArray(operands)||operands.length!==2||typeof operands[0]!=="string"||!operands[0])errors.push(`${operator} requires a field and value`);return}if(membershipOperators.has(operator)){if(!Array.isArray(operands)||operands.length!==2||typeof operands[0]!=="string"||!operands[0]||!Array.isArray(operands[1]))errors.push(`${operator} requires a field and value array`);return}if(unaryOperators.has(operator)){if(!Array.isArray(operands)||operands.length!==1||typeof operands[0]!=="string"||!operands[0])errors.push(`${operator} requires one field`);return}errors.push(`unknown filter operator: ${operator}`)};
 if(q.filter) expression(q.filter); return {valid:errors.length===0,errors};
}
export function canonicalJson(value:unknown):string{const norm=(v:any):any=>Array.isArray(v)?v.map(norm):v&&typeof v==='object'&&!(v instanceof Date)?Object.fromEntries(Object.keys(v).sort().map(k=>[k,norm(v[k])])):v;return JSON.stringify(norm(value))}
export function estimateQueryCost(q:NqpQuery,estimatedRows:number):{score:number;estimatedRows:number;reasons:string[];requiresDistributedExecution:boolean}{let score=Math.max(1,estimatedRows/10000),reasons:string[]=[];if(q.filter){score+=2;reasons.push("filter")}if(q.sort?.length){score+=q.sort.length*5;reasons.push("sort")}if(q.groupBy?.length){score+=q.groupBy.length*15;reasons.push("groupBy")}if(q.aggregate?.length){score+=q.aggregate.length*8;reasons.push("aggregate")}const distributed=estimatedRows>=1_000_000||(q.groupBy?.length??0)>1;if(distributed)reasons.push("distributed execution may be beneficial");return{score,estimatedRows:Math.min(estimatedRows,q.page?.limit??estimatedRows),reasons,requiresDistributedExecution:distributed}}
export interface NqpAiQueryConstraints{maxComplexityScore?:number;maxResultItems?:number;allowedFields?:string[];allowedOperators?:string[];requireFilter?:boolean;allowAggregation?:boolean;allowFederation?:boolean}
export function validateAiConstraints(q:NqpQuery,c:NqpAiQueryConstraints):string[]{const e:string[]=[];if(c.requireFilter&&!q.filter)e.push("security.ai.filterRequired");if(c.allowAggregation===false&&(q.aggregate?.length??0)>0)e.push("security.ai.aggregationDenied");if(c.maxResultItems!==undefined&&(q.page?.limit??0)>c.maxResultItems)e.push("security.ai.resultLimit");if(c.allowedFields){const fields=[...(q.select??[]),...(q.sort?.map(x=>x.field)??[]),...(q.distinct??[]),...(q.aggregate?.map(x=>x.field)??[]),...(q.groupBy?.flatMap(x=>x.fields)??[])];for(const f of fields)if(!c.allowedFields.includes(f))e.push(`security.ai.fieldDenied:${f}`)}return e}
export interface NqpBatchRequest{queries:NqpQuery[];atomic?:boolean} export interface NqpBatchResponse{results:Array<{index:number;success:boolean;data?:unknown;error?:{code:string;message:string}}>} 
export interface NqpFederatedSource{name:string;resource:string;endpoint:string;priority?:number} export type NqpFederationMerge="concatenate"|"union"|"sortAndMerge"|"aggregate";
export interface NqpFederatedQuery{sources:NqpFederatedSource[];query:NqpQuery;merge:NqpFederationMerge}
export interface NqpSubscriptionOptions{pollIntervalMs?:number;sendInitialResult?:boolean;includeDeletes?:boolean} export interface NqpSubscriptionRequest{query:NqpQuery;options?:NqpSubscriptionOptions}
export interface NqpExecutionFragment{id:string;target:string;query:NqpQuery;dependencies?:string[]} export interface NqpDistributedPlan{fragments:NqpExecutionFragment[];estimate:ReturnType<typeof estimateQueryCost>}

export type NqpConformanceCategory="valid"|"invalid"|"planning-valid"|"planning-invalid";
export interface NqpConformanceCase{category:NqpConformanceCategory;description?:string;query:NqpQuery;capabilities?:Partial<NqpProviderCapabilities>}
export interface NqpConformanceResult{category:NqpConformanceCategory;passed:boolean;errors:string[]}
export const nqpCoreProviderCapabilities:NqpProviderCapabilities={comparisonOperators:["eq","neq","gt","gte","lt","lte"],logicalOperators:["and","or","not"],functions:["contains","startsWith","endsWith","lower","upper"],aggregateFunctions:["count","countDistinct","sum","min","max","avg"],supportsCount:true,supportsDistinct:true,supportsGroupBy:true,supportsCursorPagination:false,supportsBatch:false,supportsSubscriptions:false,supportsFederation:false};
export function evaluateConformanceCase(testCase:NqpConformanceCase,providerCapabilities:NqpProviderCapabilities=nqpCoreProviderCapabilities):NqpConformanceResult{const validation=validateQuery(testCase.query);if(testCase.category==="invalid")return{category:testCase.category,passed:!validation.valid,errors:validation.valid?["query was expected to fail protocol validation"]:[]};if(!validation.valid)return{category:testCase.category,passed:false,errors:validation.errors};if(testCase.category==="valid")return{category:testCase.category,passed:true,errors:[]};const capabilities={...providerCapabilities,...testCase.capabilities};const unsupported=unsupportedQueryCapabilities(testCase.query,capabilities);const expectsSupport=testCase.category==="planning-valid";return{category:testCase.category,passed:expectsSupport?unsupported.length===0:unsupported.length>0,errors:expectsSupport?unsupported:unsupported.length?[]:["query was expected to be rejected by provider capabilities"]}}
function unsupportedQueryCapabilities(query:NqpQuery,capabilities:NqpProviderCapabilities):string[]{const unsupported:string[]=[];if(query.count&&!capabilities.supportsCount)unsupported.push("provider does not support count");if(query.distinct?.length&&!capabilities.supportsDistinct)unsupported.push("provider does not support distinct");if(query.groupBy?.length&&!capabilities.supportsGroupBy)unsupported.push("provider does not support groupBy");if((query.page?.after!==undefined||query.page?.before!==undefined)&&!capabilities.supportsCursorPagination)unsupported.push("provider does not support cursor pagination");for(const aggregate of query.aggregate??[])if(!capabilities.aggregateFunctions.includes(aggregate.function))unsupported.push(`provider does not support aggregate ${aggregate.function}`);if(query.filter)collectUnsupportedOperators(query.filter,capabilities,unsupported);return[...new Set(unsupported)]}
function collectUnsupportedOperators(expression:NqpExpression,capabilities:NqpProviderCapabilities,unsupported:string[]):void{const operator=Object.keys(expression)[0],operands=(expression as any)[operator];if(operator==="and"||operator==="or"){if(!capabilities.logicalOperators.includes(operator))unsupported.push(`provider does not support operator ${operator}`);for(const item of operands)collectUnsupportedOperators(item,capabilities,unsupported);return}if(operator==="not"){if(!capabilities.logicalOperators.includes(operator))unsupported.push(`provider does not support operator ${operator}`);collectUnsupportedOperators(operands,capabilities,unsupported);return}if(["contains","startsWith","endsWith","lower","upper"].includes(operator)){if(!capabilities.functions.includes(operator))unsupported.push(`provider does not support function ${operator}`);return}if(!["isNull","isNotNull","in","notIn"].includes(operator)&&!capabilities.comparisonOperators.includes(operator))unsupported.push(`provider does not support operator ${operator}`)}
