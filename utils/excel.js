import { sanitizeFileName } from './helpers.js';

/**
 * Exports an array of job listings to a CSV file.
 * @param {Array} jobs - List of job objects.
 * @param {string} fileName - Destination filename.
 */
export const exportToCSV = (jobs, fileName = 'linkedin_jobs') => {
  if (!jobs || jobs.length === 0) return { success: false, error: 'No jobs to export' };

  const headers = ['Title', 'Company', 'Company URL', 'Location', 'Link', 'Posted Date', 'Description', 'Salary', 'Experience', 'Source'];
  const rows = jobs.map(job => [
    `"${(job.title || '').replace(/"/g, '""')}"`,
    `"${(job.company || '').replace(/"/g, '""')}"`,
    `"${(job.companyUrl || '').replace(/"/g, '""')}"`,
    `"${(job.location || '').replace(/"/g, '""')}"`,
    `"${(job.link || '').replace(/"/g, '""')}"`,
    `"${(job.postedDate || '').replace(/"/g, '""')}"`,
    `"${(job.description || '').replace(/"/g, '""')}"`,
    `"${(job.salary || '').replace(/"/g, '""')}"`,
    `"${(job.experience || '').replace(/"/g, '""')}"`,
    `"${(job.source || 'LinkedIn')}"`
  ]);

  const csvContent = [headers.join(','), ...rows.map(r => r.join(','))].join('\n');
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);

  const cleanName = `${sanitizeFileName(fileName)}.csv`;

  chrome.downloads.download({
    url: url,
    filename: cleanName,
    saveAs: true
  });

  return { success: true };
};

/**
 * Exports job listings using standard spreadsheet XML formats compatible with Microsoft Excel.
 * @param {Array} jobs - List of job objects.
 * @param {string} fileName - Destination filename.
 */
export const exportToExcel = (jobs, fileName = 'linkedin_jobs') => {
  if (!jobs || jobs.length === 0) return { success: false, error: 'No jobs to export' };

  let xml = '<?xml version="1.0"?><?mso-application progid="Excel.Sheet"?>';
  xml += '<Workbook xmlns="urn:schemas-microsoft-com:office:spreadsheet" ';
  xml += 'xmlns:o="urn:schemas-microsoft-com:office:origin" ';
  xml += 'xmlns:x="urn:schemas-microsoft-com:office:excel" ';
  xml += 'xmlns:ss="urn:schemas-microsoft-com:office:spreadsheet">';
  xml += '<Worksheet ss:Name="Jobs"><Table>';
  
  // Headers
  xml += '<Row>';
  ['Title', 'Company', 'Company URL', 'Location', 'Link', 'Posted Date', 'Description', 'Salary', 'Experience'].forEach(h => {
    xml += `<Cell><Data ss:Type="String">${h}</Data></Cell>`;
  });
  xml += '</Row>';

  // Row mappings
  jobs.forEach(job => {
    xml += '<Row>';
    xml += `<Cell><Data ss:Type="String">${job.title || ''}</Data></Cell>`;
    xml += `<Cell><Data ss:Type="String">${job.company || ''}</Data></Cell>`;
    xml += `<Cell><Data ss:Type="String">${job.companyUrl || ''}</Data></Cell>`;
    xml += `<Cell><Data ss:Type="String">${job.location || ''}</Data></Cell>`;
    xml += `<Cell><Data ss:Type="String">${job.link || ''}</Data></Cell>`;
    xml += `<Cell><Data ss:Type="String">${job.postedDate || ''}</Data></Cell>`;
    xml += `<Cell><Data ss:Type="String">${job.description || ''}</Data></Cell>`;
    xml += `<Cell><Data ss:Type="String">${job.salary || ''}</Data></Cell>`;
    xml += `<Cell><Data ss:Type="String">${job.experience || ''}</Data></Cell>`;
    xml += '</Row>';
  });

  xml += '</Table></Worksheet></Workbook>';

  const blob = new Blob([xml], { type: 'application/vnd.ms-excel' });
  const url = URL.createObjectURL(blob);
  const cleanName = `${sanitizeFileName(fileName)}.xls`;

  chrome.downloads.download({
    url: url,
    filename: cleanName,
    saveAs: true
  });

  return { success: true };
};
