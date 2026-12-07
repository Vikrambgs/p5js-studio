import type { FileLanguage } from '../../types/project';

export async function formatCodeByLanguage(
  code: string,
  language: FileLanguage,
  tabSize = 4,
): Promise<string> {
  if (language === 'json') {
    try {
      const parsed: unknown = JSON.parse(code);
      return `${JSON.stringify(parsed, null, tabSize)}\n`;
    } catch {
      return code;
    }
  }

  if (language === 'text') {
    return code;
  }

  const beautify = await import('js-beautify');
  const commonOptions = {
    indent_size: tabSize,
    indent_char: ' ',
    max_preserve_newlines: 2,
    preserve_newlines: true,
    end_with_newline: true,
  };

  if (language === 'html') {
    return beautify.html_beautify(code, {
      ...commonOptions,
      wrap_line_length: 0,
      indent_inner_html: true,
    });
  }

  if (language === 'css') {
    return beautify.css_beautify(code, commonOptions);
  }

  return beautify.js_beautify(code, {
    ...commonOptions,
    keep_array_indentation: false,
    break_chained_methods: false,
    space_before_conditional: true,
    unescape_strings: false,
    jslint_happy: false,
    comma_first: false,
    e4x: false,
    indent_empty_lines: false,
  });
}

export async function formatJavaScriptCode(
  code: string,
  tabSize = 4,
): Promise<string> {
  return formatCodeByLanguage(code, 'javascript', tabSize);
}
