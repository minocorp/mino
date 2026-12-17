import type { Methods } from "./generated";

export type MethodName = keyof Methods;
export type Params<M extends MethodName> = Methods[M]["params"] extends null ? [] : [params: Methods[M]["params"]];
export type Output<M extends MethodName> = Methods[M]["output"];
