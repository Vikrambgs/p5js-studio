export type P5SymbolKind =
  | 'function'
  | 'constant'
  | 'variable'
  | 'property'
  | 'method'
  | 'class'
  | 'lifecycle';

export interface P5Param {
  name: string;
  type: string;
  optional?: boolean;
  rest?: boolean;
  description?: string;
}

export interface P5Signature {
  params: P5Param[];
  returnType: string;
}

export interface P5ApiEntry {
  name: string;
  kind: P5SymbolKind;
  category: string;
  description: string;
  signatures?: P5Signature[];
  valueType?: string;
  ownerClass?: string;
}

export interface P5ClassMetadata {
  name: string;
  shortName: string;
  description: string;
  extends?: string;
  constructors?: P5Signature[];
  methods: P5ApiEntry[];
  properties: P5ApiEntry[];
  staticMethods: P5ApiEntry[];
}

export interface P5ApiDatabase {
  version: string;
  generatedAt: string;
  globals: P5ApiEntry[];
  classes: Record<string, P5ClassMetadata>;
  factoryReturnTypes: Record<string, string>;
}
