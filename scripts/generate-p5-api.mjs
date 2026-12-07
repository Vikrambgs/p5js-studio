import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');
const p5PkgPath = path.join(rootDir, 'node_modules/p5/package.json');
const p5DtsPath = path.join(rootDir, 'node_modules/p5/types/p5.d.ts');
const outPath = path.join(rootDir, 'src/p5/api-metadata/p5-api.generated.json');

const LIFECYCLE_HOOKS = new Set([
  'preload',
  'setup',
  'draw',
  'mouseMoved',
  'mouseDragged',
  'mousePressed',
  'mouseReleased',
  'mouseClicked',
  'doubleClicked',
  'mouseWheel',
  'keyPressed',
  'keyReleased',
  'keyTyped',
  'touchStarted',
  'touchMoved',
  'touchEnded',
  'windowResized',
  'deviceMoved',
  'deviceTurned',
  'deviceShaken',
]);

const KNOWN_CONSTANTS = new Set([
  'PI', 'TWO_PI', 'HALF_PI', 'QUARTER_PI', 'TAU',
  'DEGREES', 'RADIANS', 'CORNER', 'CORNERS', 'RADIUS', 'CENTER',
  'LEFT', 'RIGHT', 'TOP', 'BOTTOM', 'BASELINE',
  'RGB', 'HSB', 'HSL', 'HWB', 'LAB', 'LCH', 'OKLAB', 'OKLCH', 'RGBA', 'RGBP3',
  'P2D', 'P2DP3', 'WEBGL', 'WEBGL2', 'WEBGPU',
  'POINTS', 'LINES', 'LINE_STRIP', 'LINE_LOOP', 'TRIANGLES', 'TRIANGLE_FAN', 'TRIANGLE_STRIP',
  'QUADS', 'QUAD_STRIP', 'TESS', 'CLOSE', 'OPEN', 'CHORD', 'PIE',
  'PROJECT', 'SQUARE', 'ROUND', 'BEVEL', 'MITER',
  'ARROW', 'CROSS', 'HAND', 'MOVE', 'TEXT', 'WAIT',
  'BLEND', 'DARKEST', 'LIGHTEST', 'DIFFERENCE', 'MULTIPLY', 'EXCLUSION',
  'SCREEN', 'REPLACE', 'OVERLAY', 'HARD_LIGHT', 'SOFT_LIGHT', 'DODGE', 'BURN', 'ADD', 'SUBTRACT', 'REMOVE',
  'THRESHOLD', 'GRAY', 'OPAQUE', 'INVERT', 'POSTERIZE', 'DILATE', 'ERODE', 'BLUR',
  'NORMAL', 'ITALIC', 'BOLD', 'BOLDITALIC', 'CHAR', 'WORD',
  'CLAMP', 'REPEAT', 'MIRROR', 'NEAREST', 'LINEAR',
  'LANDSCAPE', 'PORTRAIT', 'GRID', 'AXES', 'LABEL', 'FALLBACK',
  'AUDIO', 'VIDEO', 'VERSION', 'MAX_GIF_PIXELS',
  'BACKSPACE', 'DELETE', 'ENTER', 'RETURN', 'TAB', 'ESCAPE', 'SHIFT', 'CONTROL', 'OPTION', 'ALT',
  'UP_ARROW', 'DOWN_ARROW', 'LEFT_ARROW', 'RIGHT_ARROW',
  'UNSIGNED_BYTE', 'UNSIGNED_INT', 'FLOAT', 'HALF_FLOAT',
  'SIMPLE', 'FULL', 'CONTAIN', 'COVER', 'NONE',
]);

function stripHtmlAndNormalize(raw) {
  return raw
    .replace(/<a[^>]*href="([^"]*)"[^>]*>([\s\S]*?)<\/a>/gi, '$2')
    .replace(/<code[^>]*>([\s\S]*?)<\/code>/gi, '`$1`')
    .replace(/<[^>]+>/g, '')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/\r/g, '')
    .replace(/[ \t]+/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

function parseJsDoc(commentBlock) {
  if (!commentBlock) {
    return { description: '', params: {}, returns: '' };
  }

  const lines = commentBlock
    .trim()
    .replace(/^\/\*\*?/, '')
    .replace(/\*\/$/, '')
    .split('\n')
    .map((line) => line.replace(/^\s*\*\s?/, ''));

  const descLines = [];
  const params = {};
  let returnsDesc = '';
  let currentTag = null;
  let currentParam = null;

  for (const line of lines) {
    const paramMatch = line.match(/^@param\s+(?:\{[^}]+\}\s+)?(\[?[\w.$]+\]?)\s*(.*)$/);
    const returnsMatch = line.match(/^@returns?\s+(?:\{[^}]+\}\s+)?(.*)$/);
    const otherTagMatch = line.match(/^@(\w+)\b(.*)$/);

    if (paramMatch) {
      currentTag = 'param';
      currentParam = paramMatch[1].replace(/^\[|\]$/g, '').split('=')[0];
      params[currentParam] = paramMatch[2].trim();
    } else if (returnsMatch) {
      currentTag = 'returns';
      currentParam = null;
      returnsDesc = returnsMatch[1].trim();
    } else if (otherTagMatch) {
      currentTag = otherTagMatch[1];
      currentParam = null;
    } else if (currentTag === 'param' && currentParam) {
      params[currentParam] = `${params[currentParam]} ${line.trim()}`.trim();
    } else if (currentTag === 'returns') {
      returnsDesc = `${returnsDesc} ${line.trim()}`.trim();
    } else if (!currentTag) {
      descLines.push(line);
    }
  }

  const fullDesc = stripHtmlAndNormalize(descLines.join('\n'));
  // Keep concise first 1-2 paragraphs so metadata stays lightweight and readable in tooltips
  const paragraphs = fullDesc.split('\n\n').filter(Boolean);
  const compactDesc = paragraphs.slice(0, 2).join('\n\n');

  const cleanedParams = {};
  for (const [k, v] of Object.entries(params)) {
    cleanedParams[k] = stripHtmlAndNormalize(v);
  }

  return {
    description: compactDesc,
    params: cleanedParams,
    returns: stripHtmlAndNormalize(returnsDesc),
  };
}

function splitTopLevelParams(paramListStr) {
  const params = [];
  let current = '';
  let angleDepth = 0;
  let parenDepth = 0;
  let braceDepth = 0;
  let bracketDepth = 0;
  let quote = null;

  for (let i = 0; i < paramListStr.length; i++) {
    const ch = paramListStr[i];
    if (quote) {
      current += ch;
      if (ch === quote && paramListStr[i - 1] !== '\\') {
        quote = null;
      }
      continue;
    }
    if (ch === "'" || ch === '"' || ch === '`') {
      quote = ch;
      current += ch;
      continue;
    }
    if (ch === '<') angleDepth++;
    else if (ch === '>') angleDepth = Math.max(0, angleDepth - 1);
    else if (ch === '(') parenDepth++;
    else if (ch === ')') parenDepth = Math.max(0, parenDepth - 1);
    else if (ch === '{') braceDepth++;
    else if (ch === '}') braceDepth = Math.max(0, braceDepth - 1);
    else if (ch === '[') bracketDepth++;
    else if (ch === ']') bracketDepth = Math.max(0, bracketDepth - 1);
    else if (
      ch === ',' &&
      angleDepth === 0 &&
      parenDepth === 0 &&
      braceDepth === 0 &&
      bracketDepth === 0
    ) {
      if (current.trim()) params.push(current.trim());
      current = '';
      continue;
    }
    current += ch;
  }
  if (current.trim()) params.push(current.trim());
  return params;
}

function parseMethodSignature(paramStr, returnTypeStr, paramDocs) {
  const rawParams = splitTopLevelParams(paramStr);
  const params = rawParams.map((raw) => {
    const rest = raw.startsWith('...');
    const cleaned = rest ? raw.slice(3) : raw;
    const colonIdx = findTopLevelColon(cleaned);
    let namePart = colonIdx === -1 ? cleaned : cleaned.slice(0, colonIdx);
    const typePart = colonIdx === -1 ? 'any' : cleaned.slice(colonIdx + 1).trim();
    const optional = namePart.endsWith('?');
    const name = namePart.replace(/\?$/, '').trim();
    const entry = {
      name,
      type: simplifyType(typePart),
    };
    if (optional) entry.optional = true;
    if (rest) entry.rest = true;
    if (paramDocs[name]) entry.description = paramDocs[name];
    return entry;
  });

  return {
    params,
    returnType: simplifyType(returnTypeStr),
  };
}

function findTopLevelColon(str) {
  let depth = 0;
  for (let i = 0; i < str.length; i++) {
    const ch = str[i];
    if (ch === '<' || ch === '(' || ch === '{' || ch === '[') depth++;
    else if (ch === '>' || ch === ')' || ch === '}' || ch === ']') depth = Math.max(0, depth - 1);
    else if (ch === ':' && depth === 0) return i;
  }
  return -1;
}

function simplifyType(rawType) {
  const cleaned = rawType
    .replace(/\btypeof p5\./g, '')
    .replace(/\s+/g, ' ')
    .trim();
  if (cleaned.length > 90) {
    return cleaned.slice(0, 87) + '...';
  }
  return cleaned || 'void';
}

function inferCategory(name, description, isConstant) {
  if (LIFECYCLE_HOOKS.has(name)) return 'Events & Lifecycle';
  if (isConstant) return 'Constants';
  if (/^(mouse|pmouse|winMouse|pwinMouse|moved|touches|key|code|acceleration|pAcceleration|rotation|pRotation|turnAxis|deviceOrientation|focused)/.test(name)) {
    return 'Input & Events';
  }
  if (/^(width|height|windowWidth|windowHeight|displayWidth|displayHeight|frameCount|deltaTime|frameRate|pixelDensity|displayDensity|fullscreen|cursor|noCursor|webglVersion|rendererType|drawingContext|pixels)/.test(name)) {
    return 'Environment';
  }
  if (/^(rect|ellipse|circle|line|point|triangle|quad|arc|square|bezier|curve|beginShape|endShape|vertex|bezierVertex|curveVertex|quadraticVertex|beginContour|endContour|strokeWeight|strokeCap|strokeJoin|smooth|noSmooth|rectMode|ellipseMode|shape)/.test(name)) {
    return 'Shape';
  }
  if (/^(background|clear|color|fill|noFill|stroke|noStroke|colorMode|lerpColor|red|green|blue|alpha|hue|saturation|brightness|lightness|erase|noErase|clip|beginClip|endClip)/.test(name)) {
    return 'Color';
  }
  if (/^(translate|rotate|rotateX|rotateY|rotateZ|scale|shearX|shearY|push|pop|applyMatrix|resetMatrix)/.test(name)) {
    return 'Transform';
  }
  if (/^(createVector|random|randomGaussian|randomSeed|noise|noiseDetail|noiseSeed|map|constrain|lerp|dist|mag|norm|abs|ceil|floor|round|min|max|pow|sqrt|sq|exp|log|sin|cos|tan|asin|acos|atan|atan2|radians|degrees|angleMode|fract)/.test(name)) {
    return 'Math';
  }
  if (/^(text|textSize|textAlign|textFont|textLeading|textStyle|textWidth|textAscent|textDescent|textWrap|loadFont)/.test(name)) {
    return 'Typography';
  }
  if (/^(image|loadImage|createImage|imageMode|tint|noTint|blend|copy|filter|get|set|loadPixels|updatePixels|saveCanvas|saveFrames)/.test(name)) {
    return 'Image';
  }
  if (/^(createCanvas|resizeCanvas|noCanvas|createGraphics|createFramebuffer|blendMode|loop|noLoop|redraw|isLooping)/.test(name)) {
    return 'Rendering';
  }
  if (/^(create|select|selectAll|removeElements|httpGet|httpPost|httpDo|loadJSON|loadStrings|loadTable|loadXML|loadBytes|save|saveJSON|saveStrings|saveTable)/.test(name)) {
    return 'DOM & IO';
  }
  if (/^(box|sphere|cylinder|cone|ellipsoid|torus|plane|orbitControl|camera|perspective|ortho|frustum|ambientLight|directionalLight|pointLight|spotLight|lights|noLights|shader|loadShader|createShader|ambientMaterial|specularMaterial|emissiveMaterial|normalMaterial|shininess|texture|model|loadModel|beginGeometry|endGeometry|buildGeometry)/.test(name)) {
    return '3D & WebGL';
  }
  if (/vector/i.test(description)) return 'Math';
  return 'Core';
}

function splitStatementHeaderAndReturn(stmt) {
  // Find matching ')' for the first '('
  const openIdx = stmt.indexOf('(');
  if (openIdx === -1) return null;
  let depth = 0;
  let closeIdx = -1;
  for (let i = openIdx; i < stmt.length; i++) {
    const ch = stmt[i];
    if (ch === '(') depth++;
    else if (ch === ')') {
      depth--;
      if (depth === 0) {
        closeIdx = i;
        break;
      }
    }
  }
  if (closeIdx === -1) return null;
  const before = stmt.slice(0, openIdx).trim();
  const paramsStr = stmt.slice(openIdx + 1, closeIdx);
  const after = stmt.slice(closeIdx + 1).trim();
  const returnType = after.startsWith(':') ? after.slice(1).replace(/;$/, '').trim() : 'void';
  return { before, paramsStr, returnType };
}

function extractBlock(lines, startIdx) {
  let depth = 0;
  let started = false;
  const collected = [];
  let endIdx = startIdx;

  for (let i = startIdx; i < lines.length; i++) {
    const line = lines[i];
    collected.push(line);
    for (const ch of line) {
      if (ch === '{') {
        depth++;
        started = true;
      } else if (ch === '}') {
        depth--;
      }
    }
    if (started && depth === 0) {
      endIdx = i;
      break;
    }
  }
  return { blockLines: collected, endIdx };
}

function parseMemberList(blockLines, ownerClass = undefined) {
  const entriesMap = new Map();
  const constructors = [];
  let pendingComment = '';
  let inComment = false;
  let commentBuffer = [];
  let pendingStmt = '';

  const flushStatement = (stmt, docComment) => {
    const trimmed = stmt.trim();
    if (!trimmed) return;
    const jsdoc = parseJsDoc(docComment);

    if (trimmed.startsWith('constructor(')) {
      const parsed = splitStatementHeaderAndReturn(trimmed);
      if (parsed) {
        constructors.push(parseMethodSignature(parsed.paramsStr, ownerClass || 'object', jsdoc.params));
      }
      return;
    }

    const isStatic = trimmed.startsWith('static ');
    const body = isStatic ? trimmed.slice('static '.length).trim() : trimmed;

    // Method declaration: name(...) : ret;
    const methodHeadMatch = body.match(/^([A-Za-z_$][\w$]*)\s*(?:<[^>]+>)?\s*\(/);
    if (methodHeadMatch) {
      const name = methodHeadMatch[1];
      if (name === 'p5' || name.startsWith('_')) return;
      const parsed = splitStatementHeaderAndReturn(body);
      if (!parsed) return;
      const sig = parseMethodSignature(parsed.paramsStr, parsed.returnType, jsdoc.params);

      const mapKey = `${isStatic ? 'static:' : ''}${name}`;
      const existing = entriesMap.get(mapKey);
      if (existing) {
        const sigKey = JSON.stringify(sig.params.map((p) => `${p.name}:${p.type}:${!!p.optional}`)) + '->' + sig.returnType;
        const alreadyHas = (existing.signatures || []).some(
          (s) =>
            JSON.stringify(s.params.map((p) => `${p.name}:${p.type}:${!!p.optional}`)) +
              '->' +
              s.returnType ===
            sigKey,
        );
        if (!alreadyHas) {
          existing.signatures.push(sig);
        }
        if (!existing.description && jsdoc.description) {
          existing.description = jsdoc.description;
        }
      } else {
        const kind = LIFECYCLE_HOOKS.has(name)
          ? 'lifecycle'
          : ownerClass
            ? 'method'
            : 'function';
        entriesMap.set(mapKey, {
          name,
          kind,
          category: ownerClass || inferCategory(name, jsdoc.description, false),
          description: jsdoc.description || `${name}()`,
          signatures: [sig],
          ...(ownerClass ? { ownerClass: isStatic ? `${ownerClass} (static)` : ownerClass } : {}),
          _isStatic: isStatic,
        });
      }
      return;
    }

    // Property declaration: name: type;
    const propMatch = body.match(/^([A-Za-z_$][\w$]*)\s*\??:\s*([\s\S]+);$/);
    if (propMatch) {
      const [, name, rawType] = propMatch;
      if (name.startsWith('_')) return;
      const mapKey = `${isStatic ? 'static:' : ''}prop:${name}`;
      if (!entriesMap.has(mapKey)) {
        const isConst = KNOWN_CONSTANTS.has(name) || /^[A-Z0-9_]+$/.test(name);
        entriesMap.set(mapKey, {
          name,
          kind: isConst ? 'constant' : 'property',
          category: ownerClass || inferCategory(name, jsdoc.description, isConst),
          description: jsdoc.description || `${name}: ${simplifyType(rawType)}`,
          valueType: simplifyType(rawType),
          ...(ownerClass ? { ownerClass } : {}),
          _isStatic: isStatic,
        });
      }
    }
  };

  // Skip first line (`class ... {`) and last line (`}`)
  for (let i = 1; i < blockLines.length - 1; i++) {
    const line = blockLines[i];
    const trimmed = line.trim();

    if (inComment) {
      commentBuffer.push(line);
      if (trimmed.endsWith('*/') || trimmed.includes('*/')) {
        inComment = false;
        pendingComment = commentBuffer.join('\n');
        commentBuffer = [];
      }
      continue;
    }

    if (trimmed.startsWith('/**')) {
      if (trimmed.endsWith('*/') && trimmed.length > 4) {
        pendingComment = trimmed;
      } else {
        inComment = true;
        commentBuffer = [line];
      }
      continue;
    }

    if (trimmed.startsWith('//') || trimmed === '') {
      continue;
    }

    pendingStmt += (pendingStmt ? ' ' : '') + trimmed;
    if (trimmed.endsWith(';')) {
      const commentForStmt = pendingComment;
      // Keep pendingComment if next line might be an overload without a new JSDoc? Actually flush clears if next line has JSDoc, or keep description fallback.
      flushStatement(pendingStmt, commentForStmt);
      pendingStmt = '';
      // Do not clear pendingComment until a non-overload or new JSDoc arrives? No, if next line is an overload of same method, flushStatement already preserves description!
      pendingComment = '';
    }
  }

  return {
    entries: Array.from(entriesMap.values()),
    constructors,
  };
}

function generate() {
  const pkg = JSON.parse(fs.readFileSync(p5PkgPath, 'utf8'));
  const dts = fs.readFileSync(p5DtsPath, 'utf8');
  const lines = dts.split(/\r?\n/);

  const globalsMap = new Map();
  const classes = {};

  // 1. Parse top-level `declare const NAME: TYPE;` before `declare class p5`
  let pendingComment = '';
  let inComment = false;
  let commentBuffer = [];
  let classStartIdx = -1;
  let namespaceStartIdx = -1;

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const trimmed = line.trim();

    if (trimmed.startsWith('declare class p5')) {
      classStartIdx = i;
      break;
    }

    if (inComment) {
      commentBuffer.push(line);
      if (trimmed.includes('*/')) {
        inComment = false;
        pendingComment = commentBuffer.join('\n');
        commentBuffer = [];
      }
      continue;
    }

    if (trimmed.startsWith('/**')) {
      if (trimmed.endsWith('*/') && trimmed.length > 4) {
        pendingComment = trimmed;
      } else {
        inComment = true;
        commentBuffer = [line];
      }
      continue;
    }

    const constMatch = trimmed.match(/^declare const ([A-Za-z_$][\w$]*)\s*:\s*(.+);$/);
    if (constMatch) {
      const [, name, rawType] = constMatch;
      if (name.startsWith('__')) {
        pendingComment = '';
        continue;
      }
      const jsdoc = parseJsDoc(pendingComment);
      const isConstant =
        KNOWN_CONSTANTS.has(name) ||
        /^[A-Z0-9_]+$/.test(name) ||
        /^'[^']*'$/.test(rawType.trim());
      globalsMap.set(name, {
        name,
        kind: isConstant ? 'constant' : 'variable',
        category: inferCategory(name, jsdoc.description, isConstant),
        description: jsdoc.description || `${name} (${simplifyType(rawType)})`,
        valueType: simplifyType(rawType),
      });
      pendingComment = '';
    }
  }

  // 2. Parse `declare class p5`
  if (classStartIdx !== -1) {
    const { blockLines, endIdx } = extractBlock(lines, classStartIdx);
    const { entries } = parseMemberList(blockLines);
    for (const entry of entries) {
      if (entry._isStatic) continue; // static p5 methods handled on p5 namespace/class
      const clean = { ...entry };
      delete clean._isStatic;
      if (!globalsMap.has(clean.name)) {
        globalsMap.set(clean.name, clean);
      }
    }

    for (let i = endIdx + 1; i < lines.length; i++) {
      if (lines[i].trim().startsWith('declare namespace p5')) {
        namespaceStartIdx = i;
        break;
      }
    }
  }

  // 3. Parse `declare namespace p5` classes
  if (namespaceStartIdx !== -1) {
    const { blockLines: nsLines } = extractBlock(lines, namespaceStartIdx);
    let nsComment = '';
    let nsInComment = false;
    let nsCommentBuf = [];

    for (let i = 1; i < nsLines.length - 1; i++) {
      const line = nsLines[i];
      const trimmed = line.trim();

      if (nsInComment) {
        nsCommentBuf.push(line);
        if (trimmed.includes('*/')) {
          nsInComment = false;
          nsComment = nsCommentBuf.join('\n');
          nsCommentBuf = [];
        }
        continue;
      }

      if (trimmed.startsWith('/**')) {
        if (trimmed.endsWith('*/') && trimmed.length > 4) {
          nsComment = trimmed;
        } else {
          nsInComment = true;
          nsCommentBuf = [line];
        }
        continue;
      }

      const classMatch = trimmed.match(
        /^class\s+([A-Za-z_$][\w$]*)(?:<[^>]+>)?(?:\s+extends\s+([A-Za-z0-9_$.]+))?\s*\{/,
      );
      if (classMatch) {
        const rawClassName = classMatch[1];
        const shortName = rawClassName === '__Graphics' ? 'Graphics' : rawClassName;
        const fullName = `p5.${shortName}`;
        const extendsName = classMatch[2]
          ? classMatch[2].startsWith('p5.')
            ? classMatch[2]
            : `p5.${classMatch[2]}`
          : shortName === 'Graphics'
            ? 'p5.Element'
            : undefined;
        const classJsdoc = parseJsDoc(nsComment);
        nsComment = '';

        const { blockLines: classBlock, endIdx } = extractBlock(nsLines, i);
        const { entries, constructors } = parseMemberList(classBlock, fullName);
        i = endIdx;

        const methods = [];
        const properties = [];
        const staticMethods = [];

        for (const item of entries) {
          const isStatic = Boolean(item._isStatic);
          const clean = { ...item };
          delete clean._isStatic;
          if (isStatic) {
            staticMethods.push(clean);
          } else if (clean.kind === 'property' || clean.kind === 'constant') {
            properties.push(clean);
          } else {
            methods.push(clean);
          }
        }

        classes[fullName] = {
          name: fullName,
          shortName,
          description: classJsdoc.description || `${fullName} class`,
          ...(extendsName ? { extends: extendsName } : {}),
          ...(constructors.length > 0 ? { constructors } : {}),
          methods,
          properties,
          staticMethods,
        };
      }
    }
  }

  // 4. Build factoryReturnTypes from globals whose returnType maps to a known p5.* class
  const factoryReturnTypes = {};
  const shortClassNames = new Set(
    Object.values(classes).map((c) => c.shortName),
  );

  for (const entry of globalsMap.values()) {
    if (!entry.signatures) continue;
    for (const sig of entry.signatures) {
      const rt = sig.returnType.replace(/^Promise<(.+)>$/, '$1').trim();
      const normalized = rt.startsWith('p5.') ? rt : shortClassNames.has(rt) ? `p5.${rt}` : null;
      if (normalized && classes[normalized]) {
        factoryReturnTypes[entry.name] = normalized;
        break;
      }
    }
  }

  // Ensure common p5 factory functions are accurately mapped
  const explicitFactories = {
    createVector: 'p5.Vector',
    color: 'p5.Color',
    lerpColor: 'p5.Color',
    createGraphics: 'p5.Graphics',
    createFramebuffer: 'p5.Framebuffer',
    createImage: 'p5.Image',
    loadImage: 'p5.Image',
    createShader: 'p5.Shader',
    loadShader: 'p5.Shader',
    createFilterShader: 'p5.Shader',
    buildFilterShader: 'p5.Shader',
    loadFont: 'p5.Font',
    createCamera: 'p5.Camera',
    loadTable: 'p5.Table',
    loadXML: 'p5.XML',
    createWriter: 'p5.PrintWriter',
    createDiv: 'p5.Element',
    createP: 'p5.Element',
    createSpan: 'p5.Element',
    createButton: 'p5.Element',
    createCheckbox: 'p5.Element',
    createSelect: 'p5.Element',
    createRadio: 'p5.Element',
    createSlider: 'p5.Element',
    createInput: 'p5.Element',
    createColorPicker: 'p5.Element',
    createFileInput: 'p5.Element',
    createImg: 'p5.Element',
    createA: 'p5.Element',
    createCanvas: 'p5.Renderer',
    select: 'p5.Element',
    createAudio: 'p5.MediaElement',
    createVideo: 'p5.MediaElement',
    createCapture: 'p5.Element',
    buildGeometry: 'p5.Geometry',
    endGeometry: 'p5.Geometry',
    loadModel: 'p5.Geometry',
  };
  for (const [fnName, clsName] of Object.entries(explicitFactories)) {
    if (classes[clsName]) {
      factoryReturnTypes[fnName] = clsName;
    }
  }

  const globals = Array.from(globalsMap.values()).sort((a, b) =>
    a.name.localeCompare(b.name),
  );

  const db = {
    version: pkg.version,
    generatedAt: new Date().toISOString(),
    globals,
    classes,
    factoryReturnTypes,
  };

  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  fs.writeFileSync(outPath, JSON.stringify(db));

  const stats = {
    version: db.version,
    totalGlobals: globals.length,
    functions: globals.filter((g) => g.kind === 'function' || g.kind === 'lifecycle').length,
    constants: globals.filter((g) => g.kind === 'constant').length,
    variables: globals.filter((g) => g.kind === 'variable' || g.kind === 'property').length,
    classesCount: Object.keys(classes).length,
    totalClassMembers: Object.values(classes).reduce(
      (acc, c) => acc + c.methods.length + c.properties.length + c.staticMethods.length,
      0,
    ),
    factoryMappings: Object.keys(factoryReturnTypes).length,
    fileSizeKB: Math.round((fs.statSync(outPath).size / 1024) * 10) / 10,
  };

  console.log('Generated p5.js API metadata:', JSON.stringify(stats, null, 2));
}

generate();
