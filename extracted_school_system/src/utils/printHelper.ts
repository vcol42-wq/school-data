export interface PrintOptions {
  title?: string;
  orientation?: 'portrait' | 'landscape';
}

export const printElement = (
  elementIdOrElement: string | HTMLElement,
  options?: PrintOptions
) => {
  const elem = typeof elementIdOrElement === 'string' 
    ? document.getElementById(elementIdOrElement) 
    : elementIdOrElement;

  const title = options?.title || 'مستند مدرسي رسمي';
  const orientation = options?.orientation || 'portrait';

  if (!elem) {
    console.warn('Print target element not found, falling back to window.print()');
    window.print();
    return;
  }

  // Create an invisible iframe for isolated printing
  const existingIframe = document.getElementById('secret-print-iframe');
  if (existingIframe && existingIframe.parentNode) {
    existingIframe.parentNode.removeChild(existingIframe);
  }

  const iframe = document.createElement('iframe');
  iframe.id = 'secret-print-iframe';
  iframe.style.position = 'fixed';
  iframe.style.left = '-9999px';
  iframe.style.top = '-9999px';
  iframe.style.width = '0px';
  iframe.style.height = '0px';
  iframe.style.border = 'none';

  document.body.appendChild(iframe);

  const doc = iframe.contentWindow?.document;
  if (!doc) {
    window.print();
    return;
  }

  // Clone content and remove zoom/transform styles + sanitize any stray "لا يوجد" in header lines
  const clone = elem.cloneNode(true) as HTMLElement;
  clone.querySelectorAll('p, span, div').forEach((node) => {
    if (node.children.length === 0 && (node.textContent || '').trim() === 'لا يوجد') {
      const parent = node.parentElement;
      if (parent && parent.closest('header, .border-b-2, .print-header, #printing-center-document-canvas')) {
        node.remove();
      }
    }
  });
  clone.style.transform = 'none';
  clone.style.boxShadow = 'none';
  clone.style.border = '1.5px solid #1e293b';
  clone.style.padding = '12mm 14mm';
  clone.style.margin = '0 auto';
  clone.style.width = orientation === 'landscape' ? '297mm' : '210mm';
  clone.style.minHeight = orientation === 'landscape' ? '210mm' : '297mm';
  clone.style.maxWidth = orientation === 'landscape' ? '297mm' : '210mm';
  clone.style.display = 'flex';
  clone.style.flexDirection = 'column';
  clone.style.justifyContent = 'space-between';
  clone.style.boxSizing = 'border-box';
  clone.style.backgroundColor = '#ffffff';

  // Collect parent style tags & linked CSS stylesheets
  const styleTags = Array.from(document.querySelectorAll('link[rel="stylesheet"], style'))
    .map(node => node.outerHTML)
    .join('\n');

  doc.open();
  doc.write(`
    <!DOCTYPE html>
    <html dir="rtl" lang="ar">
    <head>
      <meta charset="utf-8">
      <title>${title}</title>
      <link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Amiri:ital,wght@0,400;0,700;1,400;1,700&family=Tajawal:wght@400;500;700;800;900&display=swap">
      ${styleTags}
      <style>
        @page {
          size: A4 ${orientation};
          margin: 0;
        }
        @media print {
          html, body {
            background: #ffffff !important;
            color: #0f172a !important;
            -webkit-print-color-adjust: exact !important;
            print-color-adjust: exact !important;
            width: 100% !important;
            margin: 0 !important;
            padding: 0 !important;
          }
          .no-print, .no-print-modal {
            display: none !important;
          }
          #printable-area-frame, .print-page, .print-page-a4 {
            width: ${orientation === 'landscape' ? '297mm' : '210mm'} !important;
            max-width: ${orientation === 'landscape' ? '297mm' : '210mm'} !important;
            min-height: ${orientation === 'landscape' ? '210mm' : '297mm'} !important;
            margin: 0 auto !important;
            border-radius: 0 !important;
            box-shadow: none !important;
          }
        }
        body {
          font-family: 'Tajawal', 'Amiri', 'Segoe UI', Tahoma, sans-serif;
          direction: rtl;
          margin: 0;
          padding: 0;
          background: #ffffff !important;
          color: #0f172a !important;
          line-height: 1.65;
          box-sizing: border-box;
          -webkit-print-color-adjust: exact !important;
          print-color-adjust: exact !important;
        }
        * {
          box-sizing: border-box;
        }
        h1, h2, h3, .font-amiri {
          font-family: 'Amiri', 'Tajawal', serif;
        }
        img {
          max-width: 100%;
          height: auto;
          object-fit: contain;
        }
        img[alt*="وزارة التربية"], .ministry-logo, .ministry-emblem {
          width: 96px !important;
          height: 96px !important;
          max-width: 96px !important;
          max-height: 96px !important;
          object-fit: contain !important;
        }
        img[alt*="الختم"], .official-seal, .official-stamp {
          width: 78px !important;
          height: 78px !important;
          max-width: 78px !important;
          max-height: 78px !important;
        }
        table {
          width: 100% !important;
          border-collapse: collapse !important;
          page-break-inside: auto;
          font-size: 11.5px;
        }
        table.grade-tile-table {
          border-collapse: separate !important;
          border-spacing: 3px !important;
        }
        thead {
          display: table-header-group;
        }
        tr {
          page-break-inside: avoid;
          page-break-after: auto;
        }
        th {
          background-color: #f1f5f9 !important;
          border: 1.2px solid #334155 !important;
          color: #0f172a !important;
          font-weight: 800 !important;
          padding: 7px 8px !important;
        }
        td {
          border: 1px solid #94a3b8 !important;
          color: #0f172a !important;
          padding: 6px 8px !important;
        }
        table.grade-tile-table th {
          border-radius: 7px !important;
          border: 1.3px solid #334155 !important;
          padding: 6px 5px !important;
        }
        table.grade-tile-table td {
          border-radius: 7px !important;
          border: 1.2px solid #94a3b8 !important;
          background-color: #ffffff !important;
          padding: 5px 5px !important;
        }
        tbody tr:nth-child(even) td {
          background-color: #f8fafc !important;
        }
      </style>
    </head>
    <body>
      ${clone.outerHTML}
    </body>
    </html>
  `);
  doc.close();

  setTimeout(() => {
    try {
      iframe.contentWindow?.focus();
      iframe.contentWindow?.print();
    } catch (err) {
      console.error('Print iframe error:', err);
      window.print();
    }
    setTimeout(() => {
      if (document.body.contains(iframe)) {
        document.body.removeChild(iframe);
      }
    }, 2500);
  }, 500);
};
