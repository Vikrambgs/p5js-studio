import type {
  P5ApiDatabase,
  P5ApiEntry,
  P5Signature,
} from '../types/apiMetadata';

let cachedDb: P5ApiDatabase | null = null;
let loadPromise: Promise<P5ApiDatabase> | null = null;

// Resolved per-class cache so repeated autocomplete lookups stay O(1)
const classMemberCache = new Map<string, P5ApiEntry[]>();
const globalLookupCache = new Map<string, P5ApiEntry>();

export async function loadP5ApiDatabase(): Promise<P5ApiDatabase> {
  if (cachedDb) return cachedDb;
  if (!loadPromise) {
    loadPromise = import('./p5-api.generated.json').then((mod) => {
      const db = (mod.default ?? mod) as P5ApiDatabase;
      cachedDb = db;
      globalLookupCache.clear();
      for (const entry of db.globals) {
        globalLookupCache.set(entry.name, entry);
      }
      classMemberCache.clear();
      return db;
    });
  }
  return loadPromise;
}

export function getCachedP5ApiDatabase(): P5ApiDatabase | null {
  return cachedDb;
}

export function setP5ApiDatabaseForTests(db: P5ApiDatabase): void {
  cachedDb = db;
  globalLookupCache.clear();
  for (const entry of db.globals) {
    globalLookupCache.set(entry.name, entry);
  }
  classMemberCache.clear();
}

export function lookupGlobalEntry(
  name: string,
  db: P5ApiDatabase,
): P5ApiEntry | undefined {
  if (db === cachedDb && globalLookupCache.size > 0) {
    return globalLookupCache.get(name);
  }
  return db.globals.find((g) => g.name === name);
}

export function getClassMembers(
  db: P5ApiDatabase,
  className: string,
): P5ApiEntry[] {
  const cacheKey = `${db.version}:${className}`;
  const hit = classMemberCache.get(cacheKey);
  if (hit) return hit;

  const seen = new Map<string, P5ApiEntry>();
  const visited = new Set<string>();

  const collect = (clsName: string | undefined) => {
    if (!clsName || visited.has(clsName)) return;
    visited.add(clsName);

    const cls = db.classes[clsName];
    if (!cls) return;

    for (const m of cls.methods) {
      if (!seen.has(m.name)) seen.set(m.name, m);
    }
    for (const p of cls.properties) {
      if (!seen.has(p.name)) seen.set(p.name, p);
    }

    if (cls.extends) {
      collect(cls.extends);
    }
  };

  collect(className);

  // p5.Graphics implements p5 drawing API (`type Graphics = __Graphics & p5`)
  if (className === 'p5.Graphics') {
    for (const g of db.globals) {
      if (g.kind === 'function' && !seen.has(g.name)) {
        seen.set(g.name, {
          ...g,
          kind: 'method',
          ownerClass: 'p5.Graphics',
        });
      }
    }
  }

  const result = Array.from(seen.values());
  classMemberCache.set(cacheKey, result);
  return result;
}

export function getInstanceModeMembers(db: P5ApiDatabase): P5ApiEntry[] {
  const cacheKey = `${db.version}:__p5_instance__`;
  const hit = classMemberCache.get(cacheKey);
  if (hit) return hit;

  const members = db.globals.map((entry) => ({
    ...entry,
    kind:
      entry.kind === 'function'
        ? ('method' as const)
        : entry.kind === 'variable'
          ? ('property' as const)
          : entry.kind,
    ownerClass: 'p5',
  }));
  classMemberCache.set(cacheKey, members);
  return members;
}

export function formatSignature(name: string, sig: P5Signature): string {
  const paramsText = sig.params
    .map((p) => {
      const rest = p.rest ? '...' : '';
      const opt = p.optional ? '?' : '';
      return `${rest}${p.name}${opt}: ${p.type}`;
    })
    .join(', ');
  return `${name}(${paramsText}) -> ${sig.returnType}`;
}

export function formatShortParamList(sig: P5Signature): string {
  const paramsText = sig.params
    .map((p) => `${p.rest ? '...' : ''}${p.name}${p.optional ? '?' : ''}`)
    .join(', ');
  return `(${paramsText})`;
}

/**
 * Infers the p5 class name of a variable or expression preceding `.`
 * using lightweight regex/lexical scanning of code before the cursor.
 */
export function inferReceiverType(
  codeBeforeCursor: string,
  receiverExpr: string,
  db: P5ApiDatabase,
): { kind: 'instance' | 'static' | 'p5-instance'; className?: string } | null {
  const expr = receiverExpr.trim();
  if (!expr) return null;

  // Direct `p5` namespace: `p5.`
  if (expr === 'p5') {
    return { kind: 'static', className: 'p5' };
  }

  // Static class access: `p5.Vector.`
  if (expr.startsWith('p5.')) {
    const shortName = expr.slice(3);
    const fullName = `p5.${shortName}`;
    if (db.classes[fullName]) {
      return { kind: 'static', className: fullName };
    }
  }

  // Inline factory call: `createVector(1, 2).` or `p.createVector(1, 2).`
  const callMatch = expr.match(/^(?:[A-Za-z_$][\w$]*\.)?([A-Za-z_$][\w$]*)\s*\([^()]*\)$/);
  if (callMatch) {
    const fnName = callMatch[1];
    const mappedClass = db.factoryReturnTypes[fnName];
    if (mappedClass) {
      return { kind: 'instance', className: mappedClass };
    }
  }

  // Inline `new p5.Vector(...)`
  const newExprMatch = expr.match(/^new\s+(p5\.[A-Za-z_$][\w$]*)\s*\([^()]*\)$/);
  if (newExprMatch && db.classes[newExprMatch[1]]) {
    return { kind: 'instance', className: newExprMatch[1] };
  }

  // Identifier lookup: check instance mode parameter e.g. `new p5((p) => {` or `function sketch(p) {`
  if (/^[A-Za-z_$][\w$]*$/.test(expr)) {
    const instanceParamRegex = new RegExp(
      `new\\s+p5\\s*\\(\\s*(?:function\\s*\\(\\s*${expr}\\b|\\(\\s*${expr}\\s*\\)\\s*=>|\\b${expr}\\s*=>)`,
    );
    if (instanceParamRegex.test(codeBeforeCursor)) {
      return { kind: 'p5-instance' };
    }

    // JSDoc @type {p5.Vector}
    const jsdocTypeRegex = new RegExp(
      `@type\\s*\\{\\s*(p5\\.[A-Za-z_$][\\w$]*)\\s*\\}[\\s\\S]{0,120}\\b${expr}\\b`,
      'g',
    );
    let lastJsdocMatch: RegExpExecArray | null = null;
    let m: RegExpExecArray | null;
    while ((m = jsdocTypeRegex.exec(codeBeforeCursor)) !== null) {
      lastJsdocMatch = m;
    }
    if (lastJsdocMatch && db.classes[lastJsdocMatch[1]]) {
      return { kind: 'instance', className: lastJsdocMatch[1] };
    }

    // Assignment via factory function: `let v = createVector(...)` or `img = await loadImage(...)` or `v = p.createVector(...)`
    const assignFactoryRegex = new RegExp(
      `(?:\\b(?:let|const|var)\\s+)?\\b${expr}\\s*=\\s*(?:await\\s+)?(?:[A-Za-z_$][\\w$]*\\.)?([A-Za-z_$][\\w$]*)\\s*\\(`,
      'g',
    );
    let lastFactoryMatch: RegExpExecArray | null = null;
    while ((m = assignFactoryRegex.exec(codeBeforeCursor)) !== null) {
      lastFactoryMatch = m;
    }
    if (lastFactoryMatch) {
      const fnName = lastFactoryMatch[1];
      const mappedClass = db.factoryReturnTypes[fnName];
      if (mappedClass) {
        return { kind: 'instance', className: mappedClass };
      }
      // Static factory like `p5.Vector.random2D()` or `p5.Vector.add(...)`
      const staticVecRegex = new RegExp(
        `(?:\\b(?:let|const|var)\\s+)?\\b${expr}\\s*=\\s*(p5\\.[A-Za-z_$][\\w$]*)\\.[A-Za-z_$][\\w$]*\\s*\\(`,
        'g',
      );
      let lastStaticMatch: RegExpExecArray | null = null;
      while ((m = staticVecRegex.exec(codeBeforeCursor)) !== null) {
        lastStaticMatch = m;
      }
      if (lastStaticMatch && db.classes[lastStaticMatch[1]]) {
        return { kind: 'instance', className: lastStaticMatch[1] };
      }
    }

    // Assignment via `new p5.Class(...)`
    const assignNewRegex = new RegExp(
      `(?:\\b(?:let|const|var)\\s+)?\\b${expr}\\s*=\\s*new\\s+(p5\\.[A-Za-z_$][\\w$]*)\\s*\\(`,
      'g',
    );
    let lastNewMatch: RegExpExecArray | null = null;
    while ((m = assignNewRegex.exec(codeBeforeCursor)) !== null) {
      lastNewMatch = m;
    }
    if (lastNewMatch && db.classes[lastNewMatch[1]]) {
      return { kind: 'instance', className: lastNewMatch[1] };
    }

    // Chained property/method assignment like `let fb = pg.createFramebuffer(...)`
    const assignMemberCallRegex = new RegExp(
      `(?:\\b(?:let|const|var)\\s+)?\\b${expr}\\s*=\\s*(?:await\\s+)?[A-Za-z_$][\\w$]*\\.([A-Za-z_$][\\w$]*)\\s*\\(`,
      'g',
    );
    let lastMemberCall: RegExpExecArray | null = null;
    while ((m = assignMemberCallRegex.exec(codeBeforeCursor)) !== null) {
      lastMemberCall = m;
    }
    if (lastMemberCall) {
      const mapped = db.factoryReturnTypes[lastMemberCall[1]];
      if (mapped) {
        return { kind: 'instance', className: mapped };
      }
    }
  }

  return null;
}
