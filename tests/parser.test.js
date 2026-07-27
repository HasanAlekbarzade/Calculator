const test = require('node:test');
const assert = require('node:assert');
const {
  factorial,
  formatResult,
  tokenize,
  insertImplicitMultiplication,
  evaluateExpression
} = require('../script.js');

test('Factorial validation', () => {
  assert.strictEqual(factorial(0), 1);
  assert.strictEqual(factorial(1), 1);
  assert.strictEqual(factorial(5), 120);
  assert.throws(() => factorial(-1));
  assert.throws(() => factorial(5.5));
});

test('Format result precision and representation edge cases', () => {
  assert.strictEqual(formatResult(10), '10');
  assert.strictEqual(formatResult(0.1 + 0.2), '0.3');
  assert.strictEqual(formatResult(NaN), 'Error');
  assert.strictEqual(formatResult(Infinity), 'Error');
});

test('Tokenize and implicit multiplication helper tests', () => {
  const tokens = tokenize('2(3+5)');
  const processed = insertImplicitMultiplication(tokens);

  // Checking that explicit MULTIPLY token gets inserted
  const multiplyCount = processed.filter(t => t.type === 'MULTIPLY').length;
  assert.strictEqual(multiplyCount, 1);
});

test('Basic math operator tests', () => {
  assert.strictEqual(evaluateExpression('2+3*4'), '14');
  assert.strictEqual(evaluateExpression('(2+3)*4'), '20');
  assert.strictEqual(evaluateExpression('10-5-2'), '3');
  assert.strictEqual(evaluateExpression('2^3^2'), '512'); // Right-associative power (2^(3^2))
});

test('Trigonometric evaluations (Degrees & Radians)', () => {
  // Degrees (isRadians = false)
  assert.strictEqual(evaluateExpression('sin(90)', false), '1');
  assert.strictEqual(evaluateExpression('cos(0)', false), '1');
  assert.strictEqual(evaluateExpression('tan(45)', false), '1');

  // Radians (isRadians = true)
  assert.strictEqual(evaluateExpression('sin(π/2)', true), '1');
  assert.strictEqual(evaluateExpression('cos(0)', true), '1');
});

test('Logarithms and Roots', () => {
  assert.strictEqual(evaluateExpression('log(100)'), '2');
  assert.strictEqual(evaluateExpression('ln(e)'), '1');
  assert.strictEqual(evaluateExpression('√((16))'), '4');
});

test('Constants integration and implicit multipliers', () => {
  assert.strictEqual(evaluateExpression('2π', true), formatResult(2 * Math.PI));
  assert.strictEqual(evaluateExpression('3e', true), formatResult(3 * Math.E));
});

test('Error handling in expressions', () => {
  assert.strictEqual(evaluateExpression('1/0'), 'Error');
  assert.strictEqual(evaluateExpression('log(-5)'), 'Error');
  assert.strictEqual(evaluateExpression('√(-4)'), 'Error');
  assert.strictEqual(evaluateExpression('(2+3'), 'Error'); // Unbalanced
});
