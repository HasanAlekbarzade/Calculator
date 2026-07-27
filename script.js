/**
 * Scientific Calculator
 * Robust Recursive Descent Parser & UI Controller
 */

// --- MATHS & UTILITY FUNCTIONS ---

/**
 * Calculates factorial of an integer.
 * Supports values up to 170.
 */
function factorial(n) {
  if (n < 0 || !Number.isInteger(n)) {
    throw new Error('Factorial of non-integer or negative');
  }
  if (n > 170) {
    throw new Error('Factorial overflow');
  }
  let result = 1;
  for (let i = 2; i <= n; i++) {
    result *= i;
  }
  return result;
}

/**
 * Formats a numeric result nicely for the dual-line display,
 * limiting precision to prevent float representation errors.
 */
function formatResult(value) {
  if (typeof value !== 'number' || isNaN(value)) {
    return 'Error';
  }
  if (!isFinite(value)) {
    return 'Error';
  }
  if (Number.isInteger(value)) {
    return value.toString();
  }
  if (Math.abs(value) < 1e-14) {
    return '0';
  }
  let strVal = value.toString();
  if (strVal.includes('e')) {
    return value.toPrecision(10).replace(/\.?0+e/, 'e');
  }
  // Avoid representation artifacts (e.g. 0.30000000000000004)
  let fixed = parseFloat(value.toFixed(12));
  return fixed.toString();
}

// --- TOKENIZER ---

/**
 * Splits the raw expression string into parsed tokens.
 */
function tokenize(str) {
  const tokens = [];
  let i = 0;
  while (i < str.length) {
    let char = str[i];

    if (/\s/.test(char)) {
      i++;
      continue;
    }

    // Numbers
    if (/[0-9]/.test(char) || (char === '.' && /[0-9]/.test(str[i + 1] || ''))) {
      let numStr = '';
      if (char === '.') {
        numStr += '.';
        i++;
      }
      while (i < str.length && /[0-9.]/.test(str[i])) {
        if (str[i] === '.' && numStr.includes('.')) {
          break;
        }
        numStr += str[i];
        i++;
      }
      tokens.push({ type: 'NUMBER', value: parseFloat(numStr) });
      continue;
    }

    // Constants
    if (char === 'π') {
      tokens.push({ type: 'PI', value: Math.PI });
      i++;
      continue;
    }
    if (char === 'p' && str[i+1] === 'i') {
      tokens.push({ type: 'PI', value: Math.PI });
      i += 2;
      continue;
    }

    if (char === 'e') {
      let prevChar = str[i - 1] || '';
      let nextChar = str[i + 1] || '';
      let isPrevLetter = /[a-zA-Z]/.test(prevChar);
      let isNextLetter = /[a-zA-Z]/.test(nextChar);

      // Check for scientific notation (e.g., 2e+3, 1e-5, 3e4)
      if (tokens.length > 0 && tokens[tokens.length - 1].type === 'NUMBER' &&
         (/[0-9]/.test(nextChar) || ((nextChar === '+' || nextChar === '-') && /[0-9]/.test(str[i+2] || '')))) {
        let expStr = '';
        i++; // skip 'e'
        if (str[i] === '+' || str[i] === '-') {
          expStr += str[i];
          i++;
        }
        while (i < str.length && /[0-9]/.test(str[i])) {
          expStr += str[i];
          i++;
        }
        let baseNum = tokens[tokens.length - 1].value;
        let exponent = parseInt(expStr || '0', 10);
        tokens[tokens.length - 1].value = baseNum * Math.pow(10, exponent);
        continue;
      }

      if (!isPrevLetter && !isNextLetter) {
        tokens.push({ type: 'E', value: Math.E });
        i++;
        continue;
      }
    }

    // Multi-character scientific functions
    if (str.startsWith('sin', i)) {
      tokens.push({ type: 'SIN' });
      i += 3;
      continue;
    }
    if (str.startsWith('cos', i)) {
      tokens.push({ type: 'COS' });
      i += 3;
      continue;
    }
    if (str.startsWith('tan', i)) {
      tokens.push({ type: 'TAN' });
      i += 3;
      continue;
    }
    if (str.startsWith('log', i)) {
      tokens.push({ type: 'LOG' });
      i += 3;
      continue;
    }
    if (str.startsWith('ln', i)) {
      tokens.push({ type: 'LN' });
      i += 2;
      continue;
    }

    // Operators & Brackets
    if (char === '+') {
      tokens.push({ type: 'PLUS' });
      i++;
      continue;
    }
    if (char === '-') {
      tokens.push({ type: 'MINUS' });
      i++;
      continue;
    }
    if (char === '*' || char === '×') {
      tokens.push({ type: 'MULTIPLY' });
      i++;
      continue;
    }
    if (char === '/' || char === '÷') {
      tokens.push({ type: 'DIVIDE' });
      i++;
      continue;
    }
    if (char === '^') {
      tokens.push({ type: 'POWER' });
      i++;
      continue;
    }
    if (char === '√') {
      tokens.push({ type: 'SQRT' });
      i++;
      continue;
    }
    if (char === '!') {
      tokens.push({ type: 'FACTORIAL' });
      i++;
      continue;
    }
    if (char === '(') {
      tokens.push({ type: 'LPAREN' });
      i++;
      continue;
    }
    if (char === ')') {
      tokens.push({ type: 'RPAREN' });
      i++;
      continue;
    }

    throw new Error(`Unknown token: ${char}`);
  }

  tokens.push({ type: 'EOF' });
  return tokens;
}

/**
 * Inserts implicit multiplication tokens where needed.
 * E.g., "2π" -> "2 * π", "2(3)" -> "2 * (3)", "5sin(30)" -> "5 * sin(30)".
 */
function insertImplicitMultiplication(tokens) {
  const result = [];
  for (let i = 0; i < tokens.length; i++) {
    const current = tokens[i];
    result.push(current);

    if (i < tokens.length - 1) {
      const next = tokens[i + 1];

      const isCurrentValueOrClosing = (
        current.type === 'NUMBER' ||
        current.type === 'PI' ||
        current.type === 'E' ||
        current.type === 'RPAREN' ||
        current.type === 'FACTORIAL'
      );

      const isNextValueOrOpeningOrFunction = (
        next.type === 'NUMBER' ||
        next.type === 'PI' ||
        next.type === 'E' ||
        next.type === 'LPAREN' ||
        next.type === 'SIN' ||
        next.type === 'COS' ||
        next.type === 'TAN' ||
        next.type === 'LOG' ||
        next.type === 'LN' ||
        next.type === 'SQRT'
      );

      if (isCurrentValueOrClosing && isNextValueOrOpeningOrFunction) {
        if (next.type !== 'FACTORIAL') {
          result.push({ type: 'MULTIPLY' });
        }
      }
    }
  }
  return result;
}

// --- PARSER ---

class Parser {
  constructor(tokens, options = {}) {
    this.tokens = tokens;
    this.index = 0;
    this.isRadians = options.isRadians !== false;
  }

  peek() {
    return this.tokens[this.index];
  }

  consume(expectedType) {
    const token = this.peek();
    if (token.type !== expectedType) {
      throw new Error(`Expected token ${expectedType} but found ${token.type}`);
    }
    this.index++;
    return token;
  }

  parse() {
    const result = this.expression();
    if (this.peek().type !== 'EOF') {
      throw new Error(`Unexpected token at end of expression: ${this.peek().type}`);
    }
    return result;
  }

  expression() {
    let node = this.term();
    while (this.peek().type === 'PLUS' || this.peek().type === 'MINUS') {
      const token = this.peek();
      this.index++;
      const right = this.term();
      node = {
        type: 'BINARY',
        operator: token.type,
        left: node,
        right: right
      };
    }
    return node;
  }

  term() {
    let node = this.factor();
    while (this.peek().type === 'MULTIPLY' || this.peek().type === 'DIVIDE') {
      const token = this.peek();
      this.index++;
      const right = this.factor();
      node = {
        type: 'BINARY',
        operator: token.type,
        left: node,
        right: right
      };
    }
    return node;
  }

  factor() {
    let node = this.primary();
    while (this.peek().type === 'POWER') {
      const token = this.peek();
      this.index++;
      const right = this.factor(); // Right associativity
      node = {
        type: 'BINARY',
        operator: 'POWER',
        left: node,
        right: right
      };
    }
    return node;
  }

  primary() {
    let node = this.unit();
    while (this.peek().type === 'FACTORIAL') {
      this.consume('FACTORIAL');
      node = {
        type: 'UNARY_POSTFIX',
        operator: 'FACTORIAL',
        operand: node
      };
    }
    return node;
  }

  unit() {
    const token = this.peek();

    if (token.type === 'PLUS' || token.type === 'MINUS') {
      this.index++;
      const operand = this.unit();
      return {
        type: 'UNARY_PREFIX',
        operator: token.type,
        operand: operand
      };
    }

    if (['SIN', 'COS', 'TAN', 'LOG', 'LN', 'SQRT'].includes(token.type)) {
      this.index++;
      if (this.peek().type !== 'LPAREN') {
        // Support function without parentheses, e.g., "sin 30"
        const operand = this.primary();
        return {
          type: 'FUNCTION',
          name: token.type,
          operand: operand
        };
      } else {
        this.consume('LPAREN');
        const operand = this.expression();
        this.consume('RPAREN');
        return {
          type: 'FUNCTION',
          name: token.type,
          operand: operand
        };
      }
    }

    if (token.type === 'PI' || token.type === 'E') {
      this.index++;
      return {
        type: 'CONSTANT',
        name: token.type,
        value: token.value
      };
    }

    if (token.type === 'NUMBER') {
      this.index++;
      return {
        type: 'NUMBER',
        value: token.value
      };
    }

    if (token.type === 'LPAREN') {
      this.index++;
      const node = this.expression();
      this.consume('RPAREN');
      return node;
    }

    throw new Error(`Unexpected token: ${token.type}`);
  }
}

// --- EVALUATOR ---

function evaluateAST(node, isRadians = true) {
  if (node.type === 'NUMBER' || node.type === 'CONSTANT') {
    return node.value;
  }

  if (node.type === 'UNARY_PREFIX') {
    const val = evaluateAST(node.operand, isRadians);
    if (node.operator === 'PLUS') return val;
    if (node.operator === 'MINUS') return -val;
  }

  if (node.type === 'UNARY_POSTFIX') {
    const val = evaluateAST(node.operand, isRadians);
    if (node.operator === 'FACTORIAL') {
      return factorial(val);
    }
  }

  if (node.type === 'BINARY') {
    const leftVal = evaluateAST(node.left, isRadians);
    const rightVal = evaluateAST(node.right, isRadians);

    switch (node.operator) {
      case 'PLUS': return leftVal + rightVal;
      case 'MINUS': return leftVal - rightVal;
      case 'MULTIPLY': return leftVal * rightVal;
      case 'DIVIDE':
        if (rightVal === 0) {
          throw new Error('Division by zero');
        }
        return leftVal / rightVal;
      case 'POWER': return Math.pow(leftVal, rightVal);
      default:
        throw new Error(`Unknown operator: ${node.operator}`);
    }
  }

  if (node.type === 'FUNCTION') {
    let val = evaluateAST(node.operand, isRadians);

    switch (node.name) {
      case 'SIN':
        if (!isRadians) val = val * (Math.PI / 180);
        return Math.sin(val);
      case 'COS':
        if (!isRadians) val = val * (Math.PI / 180);
        return Math.cos(val);
      case 'TAN':
        if (!isRadians) val = val * (Math.PI / 180);
        const cosVal = Math.cos(val);
        if (Math.abs(cosVal) < 1e-14) {
          throw new Error('Tangent undefined');
        }
        return Math.tan(val);
      case 'LOG':
        if (val <= 0) throw new Error('Log of non-positive');
        return Math.log10(val);
      case 'LN':
        if (val <= 0) throw new Error('Ln of non-positive');
        return Math.log(val);
      case 'SQRT':
        if (val < 0) throw new Error('Sqrt of negative');
        return Math.sqrt(val);
      default:
        throw new Error(`Unknown function: ${node.name}`);
    }
  }

  throw new Error('Invalid AST Node');
}

/**
 * Top-level function to evaluate complex mathematical expressions safely.
 */
function evaluateExpression(expr, isRadians = true) {
  try {
    const cleanExpr = expr
      .replace(/×/g, '*')
      .replace(/÷/g, '/');

    const rawTokens = tokenize(cleanExpr);
    const tokens = insertImplicitMultiplication(rawTokens);
    const parser = new Parser(tokens, { isRadians });
    const ast = parser.parse();
    const numericResult = evaluateAST(ast, isRadians);
    return formatResult(numericResult);
  } catch (err) {
    return 'Error';
  }
}

// --- DOM & INTERACTION CONTROLLERS (BROWSER ONLY) ---

if (typeof window !== 'undefined') {
  // Application State
  let currentInput = '0';
  let historyInput = '';
  let isRadians = false; // Default: Degrees mode (as standard)

  // Cache DOM Elements
  const currentEl = document.getElementById('display-current');
  const historyEl = document.getElementById('display-history');
  const degInd = document.getElementById('deg-indicator');
  const radInd = document.getElementById('rad-indicator');
  const degRadBtn = document.getElementById('deg-rad-btn');
  const sciToggleBtn = document.getElementById('scientific-toggle-btn');
  const sciPanel = document.getElementById('scientific-panel');

  function updateDisplay() {
    if (currentEl) currentEl.textContent = currentInput;
    if (historyEl) historyEl.textContent = historyInput;

    if (isRadians) {
      if (degInd) degInd.classList.add('inactive');
      if (radInd) radInd.classList.remove('inactive');
      if (degRadBtn) degRadBtn.classList.add('rad-mode');
    } else {
      if (degInd) degInd.classList.remove('inactive');
      if (radInd) radInd.classList.add('inactive');
      if (degRadBtn) degRadBtn.classList.remove('rad-mode');
    }
  }

  function handleInput(val) {
    if (currentInput === 'Error' || currentInput === 'NaN' || currentInput === 'Infinity') {
      currentInput = '0';
    }

    if (val === '0' && currentInput === '0') {
      return;
    }

    if (currentInput === '0' && /^[1-9(πe]/.test(val)) {
      currentInput = val;
    } else if (currentInput === '0' && /^(sin\(|cos\(|tan\(|log\(|ln\(|√\()/.test(val)) {
      currentInput = val;
    } else {
      currentInput += val;
    }
    updateDisplay();
  }

  function handleBackspace() {
    if (currentInput === 'Error' || currentInput === 'NaN' || currentInput === 'Infinity') {
      currentInput = '0';
    } else if (currentInput.length > 1) {
      const fnPatterns = [/sin\($/, /cos\($/, /tan\($/, /log\($/, /ln\($/, /√\($/];
      let matched = false;
      for (const pattern of fnPatterns) {
        if (pattern.test(currentInput)) {
          currentInput = currentInput.replace(pattern, '');
          matched = true;
          break;
        }
      }
      if (!matched) {
        currentInput = currentInput.slice(0, -1);
      }
      if (currentInput === '') {
        currentInput = '0';
      }
    } else {
      currentInput = '0';
    }
    updateDisplay();
  }

  function handleClear() {
    currentInput = '0';
    historyInput = '';
    updateDisplay();
  }

  function calculate() {
    if (currentInput === 'Error') return;
    const result = evaluateExpression(currentInput, isRadians);
    historyInput = currentInput + ' =';
    currentInput = result;
    updateDisplay();
  }

  // Set up Scientific Panel Mobile Toggle
  if (sciToggleBtn && sciPanel) {
    sciToggleBtn.addEventListener('click', () => {
      sciPanel.classList.toggle('show');
      sciToggleBtn.classList.toggle('active');
    });
  }

  // Event Delegation for keypad buttons
  document.querySelectorAll('.btn').forEach(button => {
    button.addEventListener('click', () => {
      const action = button.getAttribute('data-action');
      const val = button.getAttribute('data-val');

      switch (action) {
        case 'num':
          if (val === '.') {
            const lastNumberMatch = currentInput.match(/[0-9.]*$/);
            if (lastNumberMatch && lastNumberMatch[0].includes('.')) {
              return; // Avoid multiple decimals in same number
            }
          }
          handleInput(val);
          break;
        case 'operator':
          handleInput(val);
          break;
        case 'clear':
          handleClear();
          break;
        case 'delete':
          handleBackspace();
          break;
        case 'equals':
          calculate();
          break;
        case 'toggle-mode':
          isRadians = !isRadians;
          updateDisplay();
          break;
        case 'sin': handleInput('sin('); break;
        case 'cos': handleInput('cos('); break;
        case 'tan': handleInput('tan('); break;
        case 'log': handleInput('log('); break;
        case 'ln': handleInput('ln('); break;
        case 'power2': handleInput('^2'); break;
        case 'power3': handleInput('^3'); break;
        case 'powerY': handleInput('^'); break;
        case 'sqrt': handleInput('√('); break;
        case 'factorial': handleInput('!'); break;
        case 'const-pi': handleInput('π'); break;
        case 'const-e': handleInput('e'); break;
        case 'left-paren': handleInput('('); break;
        case 'right-paren': handleInput(')'); break;
      }
    });
  });

  // Keyboard Support
  document.addEventListener('keydown', (event) => {
    const key = event.key;

    if (key === 'Enter' || key === 'Escape') {
      event.preventDefault();
    }

    if (/[0-9]/.test(key)) {
      handleInput(key);
    } else if (key === '.') {
      const lastNumberMatch = currentInput.match(/[0-9.]*$/);
      if (!lastNumberMatch || !lastNumberMatch[0].includes('.')) {
        handleInput('.');
      }
    } else if (key === '+' || key === '-' || key === '*' || key === '/') {
      handleInput(key);
    } else if (key === '^') {
      handleInput('^');
    } else if (key === '!') {
      handleInput('!');
    } else if (key === '(' || key === ')') {
      handleInput(key);
    } else if (key === 'Enter' || key === '=') {
      calculate();
    } else if (key === 'Escape') {
      handleClear();
    } else if (key === 'Backspace') {
      handleBackspace();
    } else {
      // Optional helpful science shortcuts
      const lowerKey = key.toLowerCase();
      if (lowerKey === 's') handleInput('sin(');
      else if (lowerKey === 'c') handleInput('cos(');
      else if (lowerKey === 't') handleInput('tan(');
      else if (lowerKey === 'l') handleInput('log(');
      else if (lowerKey === 'n') handleInput('ln(');
      else if (lowerKey === 'p') handleInput('π');
      else if (lowerKey === 'e') handleInput('e');
      else if (lowerKey === 'q') handleInput('√(');
    }
  });

  // Initialize UI Display
  updateDisplay();
}

// --- NODE.JS EXPORTS ---
if (typeof module !== 'undefined' && module.exports) {
  module.exports = {
    factorial,
    formatResult,
    tokenize,
    insertImplicitMultiplication,
    Parser,
    evaluateAST,
    evaluateExpression
  };
}
