import { logger } from './helpers.js';

const WEB_APP_URL = 'https://script.google.com/macros/s/AKfycbxbqpdZzGjOiWiaC4y__M2ub1h05074qoJv-m0StlWm6M2S0z7uL-lBtLSBk73uBrsZ/exec';

/**
 * Uploads scraped jobs to the Google Sheets Web App.
 * @param {Array} jobs - List of unique job objects.
 * @returns {Promise<Object>} Response object indicating success or failure.
 */
export async function uploadJobsToGoogleSheets(jobs) {
  console.log(`Jobs Uploaded: ${jobs.length}`);
  
  // Map job fields to the required API schema
  const payload = jobs.map(job => ({
    title: job.title || '',
    company: job.company || '',
    location: job.location || '',
    postedTime: job.postedDate || '',
    experience: job.experience || '',
    salary: job.salary || '',
    jobUrl: job.link || '',
    companyUrl: job.companyUrl || '',
    description: job.description || ''
  }));

  console.log(`Rows Uploaded: ${payload.length}`);

  try {
    console.log('POST request: sending JSON payload');
    const response = await fetch(WEB_APP_URL, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json'
      },
      body: JSON.stringify(payload),
      redirect: 'follow'
    });

    console.log(`Response: ${response.status}`);

    if (!response.ok) {
      throw new Error(`HTTP Error: ${response.status} ${response.statusText}`);
    }

    // Google Apps Script usually returns HTML redirection or text/JSON response
    const text = await response.text();
    console.log(`Google Sheets Response: ${text}`);

    let data;
    try {
      data = JSON.parse(text);
    } catch (e) {
      // If response is not JSON (e.g. redirect HTML page or plain success text)
      data = { message: text };
    }

    console.log('Success message: upload completed successfully.');
    return { success: true, data };
  } catch (error) {
    console.error(`Upload failed: ${error.message}`);
    return { success: false, error: error.message };
  }
}
