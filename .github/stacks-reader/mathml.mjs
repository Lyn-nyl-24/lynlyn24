// Unicode's Mathematical Alphanumeric Symbols encode the legacy MathML variants
// that MathML Core browsers do not apply as presentation attributes.
const alphabets = {
  bold: [0x1d400, 0x1d41a, 0x1d7ce, 0x1d6a8, 0x1d6c2],
  italic: [0x1d434, 0x1d44e, null, 0x1d6e2, 0x1d6fc],
  'bold-italic': [0x1d468, 0x1d482, null, 0x1d71c, 0x1d736],
  script: [0x1d49c, 0x1d4b6],
  'bold-script': [0x1d4d0, 0x1d4ea],
  fraktur: [0x1d504, 0x1d51e],
  'double-struck': [0x1d538, 0x1d552, 0x1d7d8],
  'bold-fraktur': [0x1d56c, 0x1d586],
  'sans-serif': [0x1d5a0, 0x1d5ba, 0x1d7e2],
  'bold-sans-serif': [0x1d5d4, 0x1d5ee, 0x1d7ec, 0x1d756, 0x1d770],
  'sans-serif-italic': [0x1d608, 0x1d622],
  'sans-serif-bold-italic': [0x1d63c, 0x1d656, null, 0x1d790, 0x1d7aa],
  monospace: [0x1d670, 0x1d68a, 0x1d7f6],
};

const letterlike = {
  italic: { h: 'ℎ' },
  script: { B: 'ℬ', E: 'ℰ', F: 'ℱ', H: 'ℋ', I: 'ℐ', L: 'ℒ', M: 'ℳ', R: 'ℛ', e: 'ℯ', g: 'ℊ', o: 'ℴ' },
  fraktur: { C: 'ℭ', H: 'ℌ', I: 'ℑ', R: 'ℜ', Z: 'ℨ' },
  'double-struck': { C: 'ℂ', H: 'ℍ', N: 'ℕ', P: 'ℙ', Q: 'ℚ', R: 'ℝ', Z: 'ℤ', Γ: 'ℾ', γ: 'ℽ', Π: 'ℿ', π: 'ℼ' },
};

function styled(character, variant, bases) {
  const special = letterlike[variant]?.[character];
  if (special) return special;
  const point = character.codePointAt(0);
  const [upper, lower, digit, greekUpper, greekLower] = bases;
  if (point >= 65 && point <= 90) return String.fromCodePoint(upper + point - 65);
  if (point >= 97 && point <= 122) return String.fromCodePoint(lower + point - 97);
  if (digit && point >= 48 && point <= 57) return String.fromCodePoint(digit + point - 48);
  if (greekUpper && point >= 0x391 && point <= 0x3a9 && point !== 0x3a2) return String.fromCodePoint(greekUpper + point - 0x391);
  if (greekLower && point >= 0x3b1 && point <= 0x3c9) return String.fromCodePoint(greekLower + point - 0x3b1);
  if (greekUpper && character === 'ϴ') return String.fromCodePoint(greekUpper + 17);
  if (greekUpper && character === '∇') return String.fromCodePoint(greekUpper + 25);
  const symbol = '∂ϵϑϰϕϱϖ'.indexOf(character);
  if (greekLower && symbol !== -1) return String.fromCodePoint(greekLower + 25 + symbol);
  return character;
}

export function normalizeMathVariants(mathml) {
  return mathml.replace(/<(mi|mn) mathvariant="([a-z-]+)">([^<>&]+)<\/\1>/gu, (tag, element, variant, text) => {
    if (!Object.hasOwn(alphabets, variant)) return tag;
    const unicode = Array.from(text, character => styled(character, variant, alphabets[variant])).join('');
    if (unicode === text) return tag;
    const style = variant === 'script' && /[A-Z]/u.test(text) ? ' class="math-euler-script"' : '';
    return '<' + element + style + ' mathvariant="normal">' + unicode + '</' + element + '>';
  });
}

export function restoreKernelOperatorSpacing(mathml) {
  // KaTeX emits ApplyFunction with zero spacing in native MathML. Restore
  // TeX's thin math skip (3mu) before an ordinary kernel/cokernel argument.
  // An explicit space, a delimiter, or the end of the expression needs no skip.
  const application = /(<mi(?: mathvariant="normal")?>(?:ker|coker)<\/mi><mo>⁡<\/mo>)(?=(?:<msub(?:sup)?>|<msup>)?<m[in][ >])/gu;
  return mathml.replace(application, '$1<mspace width="0.166667em"/>');
}
