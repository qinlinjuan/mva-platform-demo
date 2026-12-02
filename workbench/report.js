/*
 * 报告模板与 Word 文档生成 (浏览器本地)
 * - 内置模板：按分析结果直接生成 .docx
 * - 上传模板：替换 {{占位符}}，并追加实验方案/结果表
 * 不上传任何数据到服务器。
 */
(function (global) {
  'use strict';

  const TEMPLATES = [
    { id: 'general', name: '通用方法学验证报告', framework: '通用', analysis: 'all' },
    { id: 'precision_nmpa', name: '精密度验证报告（NMPA）', framework: 'NMPA', analysis: 'precision' },
    { id: 'linearity_ivdr', name: '线性验证报告（IVDR/EP06）', framework: 'IVDR', analysis: 'linearity' },
    { id: 'comparison', name: '方法学比对报告（EP09）', framework: '通用', analysis: 'method_comparison' },
  ];

  const encoder = new TextEncoder();
  const dec = new TextDecoder('utf-8');
  function enc(s) { return encoder.encode(String(s == null ? '' : s)); }

  function esc(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;')
      .replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }
  function escRe(s) { return String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); }

  function para(text, style) {
    const pPr = style ? '<w:pPr><w:pStyle w:val="' + style + '"/></w:pPr>' : '';
    return '<w:p>' + pPr + '<w:r><w:t xml:space="preserve">' + esc(text) + '</w:t></w:r></w:p>';
  }
  function cell(text, width) {
    const w = width || 2600;
    return '<w:tc><w:tcPr><w:tcW w:w="' + w + '" w:type="dxa"/></w:tcPr>' +
      '<w:p><w:r><w:t xml:space="preserve">' + esc(text) + '</w:t></w:r></w:p></w:tc>';
  }
  function tableXml(headers, rows) {
    const hs = headers || [];
    const rs = rows || [];
    if (!hs.length) return '';
    const width = Math.max(1200, Math.floor(9000 / hs.length));
    let xml = '<w:tbl><w:tblPr><w:tblW w:w="9000" w:type="dxa"/>' +
      '<w:tblBorders><w:top w:val="single" w:sz="4"/><w:left w:val="single" w:sz="4"/>' +
      '<w:bottom w:val="single" w:sz="4"/><w:right w:val="single" w:sz="4"/>' +
      '<w:insideH w:val="single" w:sz="4"/><w:insideV w:val="single" w:sz="4"/></w:tblBorders>' +
      '</w:tblPr><w:tr>' + hs.map(h => cell(h, width)).join('') + '</w:tr>';
    rs.forEach(r => { xml += '<w:tr>' + hs.map((_, i) => cell(r[i], width)).join('') + '</w:tr>'; });
    return xml + '</w:tbl>';
  }

  function documentXml(bodyInner) {
    return '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">' +
      '<w:body>' + bodyInner +
      '<w:sectPr><w:pgSz w:w="11906" w:h="16838"/>' +
      '<w:pgMar w:top="1440" w:right="1440" w:bottom="1440" w:left="1440" w:header="720" w:footer="720" w:gutter="0"/>' +
      '</w:sectPr></w:body></w:document>';
  }
  const CONTENT_TYPES = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
    '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">' +
    '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>' +
    '<Default Extension="xml" ContentType="application/xml"/>' +
    '<Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>' +
    '<Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/>' +
    '</Types>';
  const ROOT_RELS = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
    '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
    '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>' +
    '</Relationships>';
  const DOC_RELS = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
    '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
    '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>' +
    '</Relationships>';
  const STYLES = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
    '<w:styles xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">' +
    '<w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/></w:style>' +
    '<w:style w:type="paragraph" w:styleId="Heading1"><w:name w:val="heading 1"/><w:rPr><w:b/><w:sz w:val="32"/></w:rPr></w:style>' +
    '<w:style w:type="paragraph" w:styleId="Heading2"><w:name w:val="heading 2"/><w:rPr><w:b/><w:sz w:val="26"/></w:rPr></w:style>' +
    '</w:styles>';

  function numeric(v) {
    if (v == null || v === '') return '—';
    return String(v);
  }

  function builtinBody(ctx) {
    const meta = [
      ['产品名称', ctx.product_name], ['产品型号', ctx.model],
      ['法规体系', ctx.framework], ['方法学', ctx.methodology],
      ['批号', ctx.lot], ['报告编号', ctx.report_no],
      ['编制人', ctx.prepared_by], ['审核人', ctx.reviewed_by],
      ['报告日期', ctx.date],
    ];
    let body = '';
    body += para(ctx.title || '方法学验证报告', 'Heading1');
    body += tableXml(['报告信息', '内容'], meta);
    body += para('一、验证目的', 'Heading2');
    body += para('按照 ' + (ctx.framework || '适用法规体系') + ' 及 CLSI 相关文件要求，对 ' +
      (ctx.product_name || '待分析产品') + ' 的 ' + (ctx.analysis_name || '方法学性能') +
      ' 进行验证，确认其是否满足 predefined 接受标准。');
    body += para('二、实验方案', 'Heading2');
    body += para(ctx.design_summary || '实验方案信息见下表。');
    if (ctx.designRows && ctx.designRows.length) body += tableXml(['方案参数', '设定值'], ctx.designRows);
    body += para('三、统计方法与分析结果', 'Heading2');
    body += para('统计方法：' + (ctx.analysis_method || '确定性统计计算') + '。' + (ctx.result_summary || ''));
    if (ctx.resultHeaders && ctx.resultHeaders.length && ctx.resultRows && ctx.resultRows.length) {
      body += tableXml(ctx.resultHeaders, ctx.resultRows);
    }
    body += para('四、符合性判定', 'Heading2');
    body += para('判定结论：' + numeric(ctx.verdict_status) + '。接受标准：' + numeric(ctx.verdict_standard) + '。');
    body += para('五、结论与建议', 'Heading2');
    body += para(ctx.verdict_status === '通过'
      ? '本次验证结果符合预设接受标准，可进入后续注册资料整理与审核流程。'
      : '本次验证结果未完全符合预设接受标准，建议复核原始数据与实验过程，必要时重新试验或调整方法。');
    body += para('六、说明与局限', 'Heading2');
    body += para(ctx.disclaimer || '本报告为研发与申报准备参考，不构成注册申报的正式结论。');
    return body;
  }

  function packageDocx(bodyXml) {
    return global.fflate.zipSync({
      '[Content_Types].xml': enc(CONTENT_TYPES),
      '_rels/.rels': enc(ROOT_RELS),
      'word/document.xml': enc(documentXml(bodyXml)),
      'word/_rels/document.xml.rels': enc(DOC_RELS),
      'word/styles.xml': enc(STYLES),
    }, { level: 6 });
  }

  function buildBuiltinDocx(templateId, ctx) {
    const tpl = TEMPLATES.find(t => t.id === templateId) || TEMPLATES[0];
    const merged = Object.assign({}, ctx, { template: tpl.name });
    return packageDocx(builtinBody(merged));
  }

  function replacePlaceholders(xml, ctx) {
    const special = {
      results_table: (ctx.resultHeaders && ctx.resultRows && ctx.resultRows.length)
        ? tableXml(ctx.resultHeaders, ctx.resultRows) : '',
      design_table: (ctx.designRows && ctx.designRows.length)
        ? tableXml(['方案参数', '设定值'], ctx.designRows) : '',
    };
    // 表格占位符必须替换整个段落，避免把 w:tbl 嵌套进 w:p 导致文档损坏
    Object.keys(special).forEach(key => {
      const paraRe = new RegExp('<w:p\\b[^>]*>(?:(?!<\\/w:p>)[\\s\\S])*?\\{\\{\\s*' + key + '\\s*\\}\\}(?:(?!<\\/w:p>)[\\s\\S])*?<\\/w:p>', 'g');
      xml = xml.replace(paraRe, special[key]);
      const re = new RegExp('\\{\\{\\s*' + key + '\\s*\\}\\}', 'g');
      xml = xml.replace(re, '');
    });
    Object.keys(ctx || {}).forEach(key => {
      if (key === 'results_table' || key === 'design_table') return;
      const val = typeof ctx[key] === 'object' ? JSON.stringify(ctx[key]) : String(ctx[key] == null ? '' : ctx[key]);
      const re = new RegExp('\\{\\{\\s*' + escRe(key) + '\\s*\\}\\}', 'g');
      xml = xml.replace(re, esc(val));
    });
    return xml;
  }

  function appendTables(xml, ctx) {
    if (!ctx.appendTables) return xml;
    let extra = '';
    if (ctx.designRows && ctx.designRows.length) {
      extra += para('附：实验方案参数', 'Heading2') + tableXml(['方案参数', '设定值'], ctx.designRows);
    }
    if (ctx.resultHeaders && ctx.resultHeaders.length && ctx.resultRows && ctx.resultRows.length) {
      extra += para('附：统计分析结果', 'Heading2') + tableXml(ctx.resultHeaders, ctx.resultRows);
    }
    if (!extra) return xml;
    const sect = xml.match(/<w:sectPr\b[\s\S]*?<\/w:sectPr>/);
    if (sect) return xml.replace(sect[0], extra + sect[0]);
    return xml.replace('</w:body>', extra + '</w:body>');
  }

  function fillDocxTemplate(templateBytes, ctx) {
    const files = global.fflate.unzipSync(templateBytes);
    const re = /^word\/(document|header\d*|footer\d*|footnotes|endnotes)\.xml$/;
    Object.keys(files).forEach(name => {
      if (!re.test(name)) return;
      let xml = dec.decode(files[name]);
      xml = replacePlaceholders(xml, ctx);
      if (name === 'word/document.xml') xml = appendTables(xml, ctx);
      files[name] = enc(xml);
    });
    return global.fflate.zipSync(files, { level: 6 });
  }

  global.Report = {
    TEMPLATES,
    buildBuiltinDocx,
    fillDocxTemplate,
    tableXml,
    escapeXml: esc,
  };
})(window);
