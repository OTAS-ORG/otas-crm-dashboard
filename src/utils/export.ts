export const downloadAsImage = async (elementId: string, filename: string) => {
  const element = document.getElementById(elementId);
  if (!element) return;

  try {
    const { default: html2canvas } = await import('html2canvas-pro');
    const canvas = await html2canvas(element, {
      scale: 2,
      useCORS: true,
      logging: false,
      backgroundColor: '#ffffff',
    });
    const link = document.createElement('a');
    link.download = `${filename}.png`;
    link.href = canvas.toDataURL('image/png');
    link.click();
  } catch (error) {
    console.error('Error downloading as image:', error);
  }
};

export const downloadAsPDF = async (elementId: string, filename: string) => {
  const element = document.getElementById(elementId);
  if (!element) return;

  try {
    const { default: html2canvas } = await import('html2canvas-pro');
    const canvas = await html2canvas(element, {
      scale: 2,
      useCORS: true,
      logging: false,
      backgroundColor: '#ffffff',
    });
    const { default: jsPDF } = await import('jspdf');
    const pdf = new jsPDF({ format: 'a4', unit: 'mm', compress: true });
    const width = pdf.internal.pageSize.getWidth();
    const pagePixels = Math.floor(canvas.width * pdf.internal.pageSize.getHeight() / width);
    const bounds = element.getBoundingClientRect();
    const scale = canvas.width / bounds.width;
    // Cut before a product, totals block or footer that would straddle two pages.
    const blocks = Array.from(element.querySelectorAll('tr, [data-pdf-block]'), node => {
      const rect = node.getBoundingClientRect();
      return {
        top: Math.floor((rect.top - bounds.top) * scale),
        bottom: Math.ceil((rect.bottom - bounds.top) * scale),
      };
    });
    const slice = document.createElement('canvas');
    slice.width = canvas.width;
    const ctx = slice.getContext('2d');
    if (!ctx) throw new Error('Unable to prepare PDF canvas');
    for (let y = 0; y < canvas.height;) {
      const margin = y ? Math.round(24 * scale) : 0;
      const limit = Math.min(y + pagePixels - margin, canvas.height);
      const crossing = limit < canvas.height
        ? blocks.find(b => b.top > y && b.top < limit && b.bottom > limit)
        : undefined;
      const end = crossing?.top ?? limit;
      slice.height = end - y;
      ctx.drawImage(canvas, 0, y, canvas.width, slice.height, 0, 0, slice.width, slice.height);
      if (y) pdf.addPage();
      pdf.addImage(slice, 'PNG', 0, margin * width / canvas.width, width, slice.height * width / canvas.width);
      y = end;
    }
    pdf.save(`${filename}.pdf`);
  } catch (error) {
    console.error('Error downloading as PDF:', error);
  }
};
